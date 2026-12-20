import { and, desc, eq, inArray } from "drizzle-orm"

import type { ArchivedFiles } from "@/lib/video/archived-videos"
import { requireCanonicalTimeline, type ProjectTimeline } from "@/lib/video/timeline-schema"
import { now, uuid } from "@/server/auth/security"
import type { CustomShellDb } from "@/server/db"
import { publishNotificationCreated } from "@/server/notifications/events"
import { customShellNotifications } from "@/server/schema"
import { videoAiGenerations, videoLipSyncs, videoProjectVideos, videoSpaceFrees } from "@/server/video/schema"

/**
 * The presses of Archived, kept as rows of `video_space_frees` and told in
 * the bell. Apart from `archived-videos.ts`, which pulls in the render, so the
 * lists of videos can read how a press stands.
 */

export type SpacePressRow = typeof videoSpaceFrees.$inferSelect

/** The latest press of Archived for each video. Free up space's old rows are passed over. */
export async function latestPresses(videoIds: string[], db: CustomShellDb) {
  if (!videoIds.length) return new Map<string, SpacePressRow>()
  const rows = await db
    .selectDistinctOn([videoSpaceFrees.videoId])
    .from(videoSpaceFrees)
    .where(and(inArray(videoSpaceFrees.videoId, videoIds), eq(videoSpaceFrees.kind, "archive")))
    .orderBy(videoSpaceFrees.videoId, desc(videoSpaceFrees.createdAt))
  return new Map(rows.map((row) => [row.videoId, row]))
}

/** A press that ended with files left behind: storage refused one, or it stopped part way. */
export function pressUnfinished(press: SpacePressRow | undefined) {
  return press?.status === "failed" || (press?.status === "done" && press.problems.length > 0)
}

/** How each of these Archived videos' files stand, by video: waiting their day, or left unfinished. */
export async function archivedFilesOf(videoIds: string[], db: CustomShellDb): Promise<Map<string, ArchivedFiles>> {
  const presses = await latestPresses(videoIds, db)
  return new Map(
    [...presses].map(([id, press]) => [id, { goAt: press.status === "waiting" ? (press.deleteAfter?.toISOString() ?? null) : null, unfinished: pressUnfinished(press) }])
  )
}

/** The video a press is about, with its timeline as it is now. */
export async function videoOfPress(job: SpacePressRow, db: CustomShellDb) {
  const [video] = await db
    .select({ id: videoProjectVideos.id, projectId: videoProjectVideos.projectId, timeline: videoProjectVideos.timeline })
    .from(videoProjectVideos)
    .where(and(eq(videoProjectVideos.id, job.videoId), eq(videoProjectVideos.userId, job.userId)))
    .limit(1)
  if (!video) throw new Error("The video was deleted.")
  return { ...video, timeline: requireCanonicalTimeline(video.timeline) }
}

/** The video files on a timeline, once each. */
export function timelineVideoIds(timeline: ProjectTimeline) {
  return [...new Set(timeline.tracks.flatMap((track) => track.clips.flatMap((clip) => (clip.kind === "video" && clip.mediaId ? [clip.mediaId] : []))))]
}

/** Files made by AI, which cost money to make again. */
export async function aiMadeMedia(mediaIds: string[], db: CustomShellDb): Promise<Set<string>> {
  if (!mediaIds.length) return new Set()
  const [generated, lipSyncs] = await Promise.all([
    db.select({ id: videoAiGenerations.outputMediaId }).from(videoAiGenerations).where(inArray(videoAiGenerations.outputMediaId, mediaIds)),
    db.select({ id: videoLipSyncs.mediaId }).from(videoLipSyncs).where(inArray(videoLipSyncs.mediaId, mediaIds)),
  ])
  return new Set([...generated, ...lipSyncs].flatMap((row) => (row.id ? [row.id] : [])))
}

/** Everything kept, with why, each once, for the bell's receipt. */
export function keptLines(kept: { name: string; reason: string }[]) {
  return [...new Set(kept.map((item) => `${item.name}: ${item.reason}`))]
}

export async function pressNotice(userId: string, message: string, detail: string, db: CustomShellDb) {
  try {
    await db.insert(customShellNotifications).values({ id: uuid(), recipientUserId: userId, type: "app_activity", message, detail, createdAt: now() })
    await publishNotificationCreated(userId)
  } catch (error) {
    console.error("A notice about a video's files failed", error)
  }
}
