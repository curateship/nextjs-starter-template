import { and, desc, eq, inArray, isNull, ne } from "drizzle-orm"

import {
  CLAUDE_DESCRIPTION_CHANGED_MESSAGE,
  CLAUDE_DRAFT_OPEN_MESSAGE,
  CLAUDE_DRAFT_UNREADABLE_MESSAGE,
  CLAUDE_EDITOR_NAME,
  claudeFileNotYoursMessage,
  claudeNameChangedMessage,
  claudeVersionMessage,
} from "@/lib/content-app/claude-key"
import { VIDEO_ARCHIVED_MESSAGE } from "@/lib/video/archived-videos"
import { VIDEO_NOT_FOUND_MESSAGE, type VideoStatus } from "@/lib/video/project-videos"
import { parseTimelineForReset, type ProjectTimeline } from "@/lib/video/timeline-schema"
import { now } from "@/server/auth/security"
import { videoStatusSql } from "@/server/content-app/draft-status"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { findOwnedImageByUrl } from "@/server/media/library"
import { customShellMedia } from "@/server/schema"
import { isOpenForEditing } from "@/server/video/editor-windows"
import { keepVersionBeforeChange } from "@/server/video/project-versions"
import { cleanVideoName, renameVideo, resolveTimelineMediaUrls, writeVideoTimeline } from "@/server/video/project-videos"
import { videoProjects, videoProjectVideos, type VideoProjectVideoRow } from "@/server/video/schema"
import { saveVideoDescription } from "@/server/video/video-description"

/**
 * What Claude's key opens (`workspace/docs/claude-key.md`): the list of its
 * admin's drafts, one draft, and three saves. Nothing here exports, posts,
 * deletes or archives, and nothing here should ever be added that does
 * (Tyler, 25 Dec 2026: "Edit drafts only").
 */

/** A refusal with the words Claude is told and the status they are sent under. */
export class ClaudeRefusal extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** The newest this many are listed; the walks worked on are always among them. */
const LISTED = 300

/** A project's other videos, for picking a title that doesn't repeat the last one's shape. */
const OTHERS_LISTED = 50

export type ClaudeDraftRow = {
  id: string
  project_id: string
  project: string
  name: string
  status: VideoStatus
  version: number
  updated_at: string
}

/** Every video Claude could save to, last changed first. Archived ones and the Bin's are left out. */
export async function listClaudeDrafts(userId: string, db: CustomShellDb = defaultDb): Promise<ClaudeDraftRow[]> {
  const rows = await db
    .select({
      id: videoProjectVideos.id,
      projectId: videoProjectVideos.projectId,
      project: videoProjects.name,
      name: videoProjectVideos.name,
      status: videoStatusSql(),
      version: videoProjectVideos.version,
      updatedAt: videoProjectVideos.updatedAt,
    })
    .from(videoProjectVideos)
    .innerJoin(videoProjects, eq(videoProjects.id, videoProjectVideos.projectId))
    .where(
      and(
        eq(videoProjectVideos.userId, userId),
        isNull(videoProjectVideos.deletedAt),
        isNull(videoProjectVideos.markedArchivedAt)
      )
    )
    .orderBy(desc(videoProjectVideos.updatedAt))
    .limit(LISTED)
  return rows.map(({ projectId, updatedAt, ...row }) => ({ ...row, project_id: projectId, updated_at: updatedAt.toISOString() }))
}

export type ClaudeDraft = {
  id: string
  project_id: string
  project: string
  name: string
  description: string
  version: number
  /** A window has it open for editing, so a save would be refused. */
  open_in_editor: boolean
  timeline: ProjectTimeline
  other_videos: Array<{ name: string; finished: boolean }>
}

/** This admin's video, out of the Bin. Somebody else's is "not found", never "forbidden". */
const mine = (userId: string, videoId: string) =>
  and(eq(videoProjectVideos.id, videoId), eq(videoProjectVideos.userId, userId), isNull(videoProjectVideos.deletedAt))

/** One draft, with its clips pointed at today's 720p copies. */
export async function readClaudeDraft(userId: string, videoId: string, db: CustomShellDb = defaultDb): Promise<ClaudeDraft> {
  const [found] = await db
    .select({ video: videoProjectVideos, project: videoProjects.name })
    .from(videoProjectVideos)
    .innerJoin(videoProjects, eq(videoProjects.id, videoProjectVideos.projectId))
    .where(mine(userId, videoId))
    .limit(1)
  if (!found) throw new ClaudeRefusal(404, VIDEO_NOT_FOUND_MESSAGE)
  const { video } = found
  if (video.markedArchivedAt) throw new ClaudeRefusal(409, VIDEO_ARCHIVED_MESSAGE)
  const [timeline, open, others] = await Promise.all([
    resolveTimelineMediaUrls(userId, readableTimeline(video), db),
    isOpenForEditing(videoId, db),
    db
      .select({ name: videoProjectVideos.name, status: videoStatusSql() })
      .from(videoProjectVideos)
      .where(
        and(
          eq(videoProjectVideos.projectId, video.projectId),
          eq(videoProjectVideos.userId, userId),
          ne(videoProjectVideos.id, videoId),
          isNull(videoProjectVideos.deletedAt)
        )
      )
      .orderBy(desc(videoProjectVideos.createdAt))
      .limit(OTHERS_LISTED),
  ])
  return {
    id: video.id,
    project_id: video.projectId,
    project: found.project,
    name: video.name,
    description: video.description ?? "",
    version: video.version,
    open_in_editor: open,
    timeline,
    other_videos: others.map((other) => ({ name: other.name, finished: other.status !== "draft" })),
  }
}

/** The stored timeline. One that no longer parses reads as empty, and an empty one saved back would lose the draft. */
function readableTimeline(video: Pick<VideoProjectVideoRow, "timeline">): ProjectTimeline {
  const { timeline, error } = parseTimelineForReset(video.timeline)
  if (error) throw new ClaudeRefusal(409, CLAUDE_DRAFT_UNREADABLE_MESSAGE)
  return timeline
}

/**
 * The one way a save by Claude happens. The draft's row is locked, every
 * refusal is checked against what it holds at that moment, and the save runs
 * in the same transaction, so nothing can change between the check and the
 * save. A save that throws leaves the draft as it was.
 */
function saveToDraft<Result>(
  userId: string,
  videoId: string,
  db: CustomShellDb,
  save: (video: VideoProjectVideoRow, tx: CustomShellDb) => Promise<Result>
): Promise<Result> {
  return db.transaction(async (tx) => {
    const [video] = await tx.select().from(videoProjectVideos).where(mine(userId, videoId)).for("update")
    if (!video) throw new ClaudeRefusal(404, VIDEO_NOT_FOUND_MESSAGE)
    if (video.markedArchivedAt) throw new ClaudeRefusal(409, VIDEO_ARCHIVED_MESSAGE)
    if (await isOpenForEditing(videoId, tx)) throw new ClaudeRefusal(409, CLAUDE_DRAFT_OPEN_MESSAGE)
    return save(video, tx)
  })
}

/**
 * Saves the timeline, once the version it was built on is still the draft's.
 * What it replaces is kept in History first, whatever History's own hour or
 * break says, and a version that can't be kept stops the save.
 */
export function saveClaudeTimeline(
  userId: string,
  videoId: string,
  { version, timeline }: { version: number; timeline: ProjectTimeline },
  db: CustomShellDb = defaultDb
): Promise<{ version: number }> {
  return saveToDraft(userId, videoId, db, async (video, tx) => {
    if (video.version !== version) throw new ClaudeRefusal(409, claudeVersionMessage(video.version))
    await refuseOthersFiles(userId, timeline, readableTimeline(video), tx)
    await keepVersionBeforeChange(tx, video, "claude", now())
    const saved = await writeVideoTimeline(userId, videoId, timeline, version, tx, CLAUDE_EDITOR_NAME)
    return { version: saved.version }
  })
}

/** Saves the description, once it still reads as Claude read it. It sits outside the version. */
export function saveClaudeDescription(
  userId: string,
  videoId: string,
  { was, description }: { was: string; description: string },
  db: CustomShellDb = defaultDb
): Promise<{ description: string }> {
  return saveToDraft(userId, videoId, db, async (video, tx) => {
    if ((video.description ?? "") !== was) throw new ClaudeRefusal(409, CLAUDE_DESCRIPTION_CHANGED_MESSAGE)
    await saveVideoDescription(userId, videoId, description, tx)
    const [saved] = await tx
      .select({ description: videoProjectVideos.description })
      .from(videoProjectVideos)
      .where(eq(videoProjectVideos.id, videoId))
    return { description: saved.description ?? "" }
  })
}

/** Renames the video, once its name is still the one Claude read. */
export function saveClaudeName(
  userId: string,
  videoId: string,
  { was, name }: { was: string; name: string },
  db: CustomShellDb = defaultDb
): Promise<{ name: string }> {
  return saveToDraft(userId, videoId, db, async (video, tx) => {
    if (video.name !== was) throw new ClaudeRefusal(409, claudeNameChangedMessage(video.name))
    const saved = await renameVideo(userId, videoId, cleanVideoName(name), tx)
    return { name: saved.name }
  })
}

const clipsOf = (timeline: ProjectTimeline) => timeline.tracks.flatMap((track) => track.clips)

/**
 * Refuses a save that brings in a file which isn't this admin's: a clip's
 * own, an address with no file behind it, or the round picture on a sticker.
 * What the draft already holds is left alone, even a file that is gone, as it
 * is in the editor.
 */
async function refuseOthersFiles(userId: string, next: ProjectTimeline, held: ProjectTimeline, tx: CustomShellDb) {
  const had = clipsOf(held)
  const heldFiles = new Set(had.map((clip) => clip.mediaId))
  const heldAddresses = new Set(had.filter((clip) => !clip.mediaId).map((clip) => clip.url))
  const heldPictures = new Set(had.map((clip) => clip.pictureUrl))

  const added = clipsOf(next).filter((clip) => clip.mediaId && !heldFiles.has(clip.mediaId))
  const ids = [...new Set(added.map((clip) => clip.mediaId!))]
  const owned = ids.length
    ? await tx
        .select({ id: customShellMedia.id })
        .from(customShellMedia)
        .where(and(eq(customShellMedia.userId, userId), inArray(customShellMedia.id, ids)))
    : []
  const ownedIds = new Set(owned.map((row) => row.id))
  const stranger = added.find((clip) => !ownedIds.has(clip.mediaId!))
  if (stranger) throw new ClaudeRefusal(403, claudeFileNotYoursMessage(stranger.name))

  // A starter sound is the app's own, so it needs no file.
  const loose = clipsOf(next).find((clip) => clip.url && !clip.mediaId && !clip.stockSound && !heldAddresses.has(clip.url))
  if (loose) throw new ClaudeRefusal(403, claudeFileNotYoursMessage(loose.name))

  for (const clip of clipsOf(next)) {
    if (!clip.pictureUrl || heldPictures.has(clip.pictureUrl)) continue
    if (!(await findOwnedImageByUrl(userId, clip.pictureUrl, tx))) {
      throw new ClaudeRefusal(403, claudeFileNotYoursMessage(clip.name))
    }
    heldPictures.add(clip.pictureUrl)
  }
}
