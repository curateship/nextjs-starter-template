import { execFile } from "node:child_process"
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { promisify } from "node:util"
import { and, desc, eq, inArray, sql } from "drizzle-orm"

import { PROJECT_CONFLICT_MESSAGE, requireCanonicalTimeline } from "@/lib/video/timeline-schema"
import {
  alignToKeyframes,
  keptMs,
  NOTHING_TO_TRIM,
  placeParts,
  remapTimeline,
  TRIM_MIN_SAVING,
  trimBytesText,
  TRIMMING_ALREADY,
  usedRanges,
} from "@/lib/video/trim-to-used"
import { now, uuid } from "@/server/auth/security"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { deleteMediaAsAdmin } from "@/server/media/library"
import { deleteFromR2, uploadFileToR2 } from "@/server/media/storage"
import { publishNotificationCreated } from "@/server/notifications/events"
import { customShellMedia, customShellNotifications } from "@/server/schema"
import { fileCache } from "@/server/video/file-cache"
import { requestOwnedSteadyCopy } from "@/server/video/steady-copies"
import { copyKindsFor, steadySpan } from "@/lib/video/steady-span"
import { refuseArchivedVideo } from "@/server/video/archived-guard"
import { getOwnedVideo, writeVideoTimeline } from "@/server/video/project-videos"
import { videoMediaProxies, videoMediaTrims, videoProjectMedia, videoProjectVideos, type TrimPlanFile } from "@/server/video/schema"

/**
 * Trim originals to what's used (`workspace/docs/trim-to-used.md`; Features
 * task Part 7). Tyler, 4 Dec 2026: "A button, by hand", in the video's ⋮,
 * saying how much storage it frees and asking before cutting.
 *
 * Each video file on the video's timeline is cut down to the parts the
 * video uses, with `TRIM_PAD_MS` either side. The file is cut without being
 * made again, so nothing is lost in quality and an hour cuts in seconds; a
 * part can only start on a keyframe, so each part starts at the keyframe at
 * or before it. The kept parts become a new library file, the video's clips
 * read the same footage from it, and the old file is deleted with its smooth
 * copy. A file used anywhere else is left whole, and so is one the video
 * loops or uses nearly all of.
 */

const run = promisify(execFile)
const LEASE_MS = 30 * 60_000
/** A cut that comes out more than this away from the sum of its parts is refused, not trusted. */
const LENGTH_SLACK_MS = 1_000

export type TrimPlan = {
  files: TrimPlanFile[]
  /** About how much the whole trim frees. */
  freedBytes: number
  /** A trim of this video is waiting or under way. */
  running: boolean
}

/**
 * Whether anything but this video, or this video's own saved versions, uses the file.
 *
 * Archived asks it its own way (archived-videos.md): an AI clip goes, so the shot or lip sync that made it is no
 * use elsewhere, and neither is another Archived video, or two sharing their footage would keep it for ever. Nor is
 * one being archived in the same press (`together`). Once the day is up ("archive-delete"), another Archived video
 * still inside its own day does count, as its Undo needs the file; whichever goes last takes it.
 */
export async function usedElsewhere(
  mediaId: string,
  videoId: string,
  projectId: string,
  db: CustomShellDb,
  asking: "in use" | "archive-plan" | "archive-delete" = "in use",
  together: string[] = []
): Promise<boolean> {
  const quoted = `%"${mediaId}"%`
  const archiving = asking !== "in use"
  const playsIt = !archiving
    ? sql`true`
    : asking === "archive-plan"
      ? sql`(v.marked_archived_at is null${together.length ? sql` and v.id not in (${sql.join(together.map((id) => sql`${id}`), sql`, `)})` : sql``})`
      : sql`(v.marked_archived_at is null or exists (select 1 from video_space_frees f where f.video_id = v.id and f.kind = 'archive' and f.status = 'waiting' and f.delete_after > ${now()}))`
  const result = await db.execute(sql`
    select (
      exists (select 1 from video_project_videos v where v.id <> ${videoId} and ${playsIt} and v.timeline::text like ${quoted})
      or exists (select 1 from video_project_videos v where v.id <> ${videoId} and (v.intro_media_id = ${mediaId} or v.outro_media_id = ${mediaId}))
      or exists (select 1 from video_project_versions pv join video_project_videos v on v.id = pv.video_id where pv.video_id <> ${videoId} and ${playsIt} and pv.timeline::text like ${quoted})
      or exists (select 1 from video_project_videos v where v.id = ${videoId} and (v.intro_media_id = ${mediaId} or v.outro_media_id = ${mediaId}))
      or exists (select 1 from video_projects p where p.intro_media_id = ${mediaId} or p.outro_media_id = ${mediaId})
      or exists (select 1 from video_project_media pm where pm.media_id = ${mediaId} and pm.project_id <> ${projectId})
      or exists (select 1 from video_carousels c where c.slides::text like ${quoted})
      or exists (select 1 from video_carousel_project_media where media_id = ${mediaId})
      or exists (select 1 from video_carousel_media where media_id = ${mediaId})
      or exists (select 1 from video_music_tracks where media_id = ${mediaId})
      or exists (select 1 from video_sound_effects where media_id = ${mediaId})
      or exists (select 1 from video_voiceovers where media_id = ${mediaId})
      or exists (select 1 from video_thumbnails where media_id = ${mediaId})
      or exists (select 1 from video_lip_syncs l ${archiving ? sql`join video_project_videos v on v.id = l.video_id` : sql``} where l.media_id = ${mediaId} and ${archiving ? sql`l.video_id <> ${videoId} and ${playsIt}` : sql`true`})
      or exists (select 1 from video_actor_sheet_pictures where media_id = ${mediaId})
      or exists (select 1 from video_actors where image_media_id = ${mediaId} or reference_media_id = ${mediaId})
      or exists (select 1 from video_extras where image_media_id = ${mediaId})
      or exists (select 1 from video_first_frames where image_media_id = ${mediaId} or reference_media_id = ${mediaId})
      or exists (select 1 from video_ai_generations where first_frame_media_id = ${mediaId})
      or exists (select 1 from promo_archive_items where media_id = ${mediaId})
      or exists (select 1 from viral_vault_items where media_id = ${mediaId})
      or exists (select 1 from video_viral_videos where media_id = ${mediaId})
      or exists (select 1 from viral_videos where media_id = ${mediaId})
      or ${archiving ? sql`false` : sql`exists (select 1 from video_ai_generations where output_media_id = ${mediaId})`}
      or exists (select 1 from video_media_collection_items where media_id = ${mediaId})
      or exists (select 1 from video_projects where style_media_id = ${mediaId})
    ) as used
  `)
  return Boolean((result.rows[0] as { used?: boolean } | undefined)?.used)
}

async function ownedVideo(userId: string, videoId: string, db: CustomShellDb) {
  const [video] = await db
    .select({ id: videoProjectVideos.id, projectId: videoProjectVideos.projectId, timeline: videoProjectVideos.timeline, version: videoProjectVideos.version })
    .from(videoProjectVideos)
    .where(and(eq(videoProjectVideos.id, videoId), eq(videoProjectVideos.userId, userId)))
    .limit(1)
  if (!video) throw new Error("Video not found")
  return { ...video, timeline: requireCanonicalTimeline(video.timeline) }
}

/** What a trim would do, file by file, for the window that asks first. */
export async function trimPlan(userId: string, videoId: string, db: CustomShellDb = defaultDb): Promise<TrimPlan> {
  const video = await ownedVideo(userId, videoId, db)
  const mediaIds = [
    ...new Set(
      video.timeline.tracks.flatMap((track) => track.clips.flatMap((clip) => ((clip.kind === "video" || clip.kind === "audio") && clip.mediaId ? [clip.mediaId] : [])))
    ),
  ]
  const [running] = await db
    .select({ id: videoMediaTrims.id })
    .from(videoMediaTrims)
    .where(and(eq(videoMediaTrims.videoId, videoId), inArray(videoMediaTrims.status, ["queued", "working"])))
    .limit(1)
  if (!mediaIds.length) return { files: [], freedBytes: 0, running: Boolean(running) }

  const rows = await db
    .select({ media: customShellMedia, durationMs: videoMediaProxies.durationMs, removedAt: videoMediaProxies.originalRemovedAt })
    .from(customShellMedia)
    .leftJoin(videoMediaProxies, eq(videoMediaProxies.mediaId, customShellMedia.id))
    .where(and(eq(customShellMedia.userId, userId), eq(customShellMedia.fileType, "video"), inArray(customShellMedia.id, mediaIds)))

  const files: TrimPlanFile[] = []
  for (const { media, durationMs, removedAt } of rows) {
    const clipLength = Math.max(
      0,
      ...video.timeline.tracks.flatMap((track) => track.clips.filter((clip) => clip.mediaId === media.id).map((clip) => clip.sourceDurationMs ?? 0))
    )
    const totalMs = durationMs ?? clipLength
    const base = { mediaId: media.id, name: media.originalName, sizeBytes: media.fileSize, totalMs, ranges: [], freedBytes: 0 }
    // Free up space deleted it already: only its 720p copy is left, and that is not cut (free-up-space.md).
    if (removedAt) {
      files.push({ ...base, skipped: "Its original was deleted to free up space, so there is nothing to cut." })
      continue
    }
    if (!totalMs) {
      files.push({ ...base, skipped: "Its length is not read yet. Try again once it is ready to edit." })
      continue
    }
    if (await usedElsewhere(media.id, videoId, video.projectId, db)) {
      files.push({ ...base, skipped: "It is used somewhere else too, so it stays whole." })
      continue
    }
    const ranges = usedRanges(video.timeline, media.id, totalMs)
    if (!ranges) {
      files.push({ ...base, skipped: "A clip of it loops, so the whole file is used." })
      continue
    }
    const saving = 1 - keptMs(ranges) / totalMs
    if (saving < TRIM_MIN_SAVING) {
      files.push({ ...base, ranges, skipped: "Nearly all of it is used." })
      continue
    }
    files.push({ ...base, ranges, freedBytes: Math.round(media.fileSize * saving), skipped: null })
  }
  files.sort((a, b) => b.freedBytes - a.freedBytes)
  return { files, freedBytes: files.reduce((sum, file) => sum + file.freedBytes, 0), running: Boolean(running) }
}

/** The press: the plan is kept and the worker cuts. Refused when there is nothing to cut or a trim is under way. */
export async function startTrim(userId: string, videoId: string, db: CustomShellDb = defaultDb): Promise<TrimPlan> {
  refuseArchivedVideo(await getOwnedVideo(userId, videoId, db))
  const plan = await trimPlan(userId, videoId, db)
  if (plan.running) throw new Error(TRIMMING_ALREADY)
  if (!plan.files.some((file) => !file.skipped)) throw new Error(NOTHING_TO_TRIM)
  const at = now()
  await db.insert(videoMediaTrims).values({ id: uuid(), userId, videoId, status: "queued", plan: plan.files, createdAt: at, updatedAt: at })
  return { ...plan, running: true }
}

/** How often a running trim pushes its lease on, so a long cut is never claimed a second time. */
const LEASE_RENEW_MS = 5 * 60_000

const trimState = globalThis as typeof globalThis & { __contentTrimRunning?: boolean }

/**
 * The worker's pass: starts the next waiting trim without waiting for it, so
 * a long cut never holds up the other background work, and only one at a
 * time on this server.
 */
export function startTrimTick(): void {
  if (trimState.__contentTrimRunning) return
  trimState.__contentTrimRunning = true
  void trimTick()
    .catch((error: unknown) => console.error("Trim pass failed", error))
    .finally(() => {
      trimState.__contentTrimRunning = false
    })
}

/** Claims the next waiting trim and runs it to the end. */
export async function trimTick(db: CustomShellDb = defaultDb) {
  const lease = uuid()
  const at = now()
  const claimed = await db
    .update(videoMediaTrims)
    .set({ status: "working", leaseToken: lease, leaseExpiresAt: new Date(at.getTime() + LEASE_MS), updatedAt: at })
    .where(
      eq(
        videoMediaTrims.id,
        sql`(select id from video_media_trims where status = 'queued' or (status = 'working' and lease_expires_at < ${at}) order by created_at limit 1 for update skip locked)`
      )
    )
    .returning()
  const job = claimed[0]
  if (!job) return
  const renew = setInterval(() => {
    void db
      .update(videoMediaTrims)
      .set({ leaseExpiresAt: new Date(Date.now() + LEASE_MS), updatedAt: now() })
      .where(and(eq(videoMediaTrims.id, job.id), eq(videoMediaTrims.leaseToken, lease)))
      .catch(() => undefined)
  }, LEASE_RENEW_MS)
  try {
    const { freed, cut, problems } = await runTrim(job.userId, job.videoId, job.plan, db)
    if (!cut && problems.length) throw new Error(problems.join(" "))
    await db
      .update(videoMediaTrims)
      .set({ status: "done", freedBytes: freed, error: problems.length ? problems.join(" ") : null, leaseToken: null, leaseExpiresAt: null, finishedAt: now(), updatedAt: now() })
      .where(and(eq(videoMediaTrims.id, job.id), eq(videoMediaTrims.leaseToken, lease)))
    await notice(
      job.userId,
      cut ? `Trimmed to what's used: about ${trimBytesText(freed)} freed` : "Nothing was trimmed",
      cut
        ? ["The cut-away footage is gone; the video plays and exports as before.", ...problems].join(" ")
        : "Every file was left whole: since the click the video stopped using it, loops it, or it is used somewhere else.",
      db
    )
  } catch (error) {
    const message = error instanceof Error ? error.message : "The trim failed."
    await db
      .update(videoMediaTrims)
      .set({ status: "failed", error: message, leaseToken: null, leaseExpiresAt: null, finishedAt: now(), updatedAt: now() })
      .where(and(eq(videoMediaTrims.id, job.id), eq(videoMediaTrims.leaseToken, lease)))
    await notice(job.userId, "Trim to what's used stopped", message, db)
  } finally {
    clearInterval(renew)
  }
}

/**
 * Cuts each planned file and moves the video onto the cut. Each file is its
 * own step: one that cannot be cut is left whole and named in `problems`,
 * and the files after it are still cut. Answers the bytes freed and how many
 * files were cut.
 */
export async function runTrim(
  userId: string,
  videoId: string,
  plan: TrimPlanFile[],
  db: CustomShellDb = defaultDb
): Promise<{ freed: number; cut: number; problems: string[] }> {
  let freed = 0
  let cut = 0
  const problems: string[] = []
  for (const file of plan.filter((each) => !each.skipped)) {
    try {
      const freedHere = await trimOneFile(userId, videoId, file, db)
      if (freedHere !== null) {
        freed += freedHere
        cut += 1
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      console.error(`[content] trim of ${file.mediaId} stopped`, message)
      problems.push(error instanceof TrimRefusal ? message : `${file.name} could not be cut, so it was left whole.`)
    }
  }
  return { freed, cut, problems }
}

/** A reason a file was left whole, said to the person as it is. */
class TrimRefusal extends Error {}

/** One file cut and the video moved onto it. Answers the bytes freed, or null when it was left alone. */
async function trimOneFile(userId: string, videoId: string, file: TrimPlanFile, db: CustomShellDb): Promise<number | null> {
  const [media] = await db
    .select()
    .from(customShellMedia)
    .where(and(eq(customShellMedia.id, file.mediaId), eq(customShellMedia.userId, userId)))
    .limit(1)
  // Deleted since the press: nothing to cut.
  if (!media) return null
  const video = await ownedVideo(userId, videoId, db)
  // The video as it is now decides what is kept, so an edit since the press is never cut away.
  const ranges = usedRanges(video.timeline, media.id, file.totalMs)
  // Looped, no longer used by the video at all, or used somewhere else since: left whole.
  if (!ranges || !ranges.length || (await usedElsewhere(media.id, videoId, video.projectId, db))) return null

  const workDir = await mkdtemp(join(tmpdir(), "video-trim-"))
  const source = await fileCache().open(media.storagePath, media.fileSize)
  try {
    const keyframes = await keyframesMs(source.path)
    const parts = placeParts(alignToKeyframes(ranges, keyframes))
    const output = join(workDir, "kept.mp4")
    await cutParts(source.path, parts, output, workDir)
    const nextTotalMs = await fileLengthMs(output)
    const expected = parts.reduce((sum, part) => sum + (part.toMs - part.fromMs), 0)
    if (Math.abs(nextTotalMs - expected) > LENGTH_SLACK_MS) {
      throw new TrimRefusal(`${media.originalName} came out ${Math.round(nextTotalMs / 1000)} s long where ${Math.round(expected / 1000)} s was kept, so it was left whole.`)
    }
    // The kept file is a library file of its own, in the same project's Media panel.
    const nextId = uuid()
    const moved = remapTimeline(video.timeline, media.id, nextId, parts, nextTotalMs)
    if (!moved) throw new TrimRefusal("The video changed while it was being trimmed. Click Trim to what's used again.")
    const storagePath = `${userId}/${nextId}_${media.filename.replace(/^[0-9a-f-]{36}_/, "")}`.replace(/\.[^./]+$/, ".mp4")
    const size = (await stat(output)).size
    await uploadFileToR2(storagePath, output, "video/mp4")
    const at = now()
    await db.insert(customShellMedia).values({
      id: nextId,
      workspaceId: media.workspaceId,
      userId,
      filename: storagePath.split("/").pop()!,
      originalName: media.originalName,
      altText: media.altText,
      fileSize: size,
      mimeType: "video/mp4",
      fileType: "video",
      storagePath,
      createdAt: at,
      updatedAt: at,
    })
    await db.insert(videoProjectMedia).values({ projectId: video.projectId, mediaId: nextId, createdAt: at }).onConflictDoNothing()
    try {
      await writeVideoTimeline(userId, videoId, moved, video.version, db)
    } catch (error) {
      // Somebody saved the video meanwhile: the new file goes, and the original stays.
      await deleteMediaAsAdmin([nextId], db).catch(() => undefined)
      throw error instanceof Error && error.message === PROJECT_CONFLICT_MESSAGE
        ? new TrimRefusal("The video was saved while it was being trimmed. Click Trim to what's used again.")
        : error
    }
    // A steadied clip, and one with its grain cleaned up, plays a copy of its part, which the kept file does not have yet.
    for (const clip of moved.tracks.flatMap((track) => track.clips)) {
      if (clip.mediaId !== nextId || clip.kind !== "video") continue
      for (const kind of copyKindsFor(clip)) {
        await requestOwnedSteadyCopy(userId, nextId, steadySpan(clip), { kind }, db).catch((error: unknown) =>
          console.error("[content] trim could not ask for a clip's copy", error)
        )
      }
    }

    // The original goes, with its smooth and rough copies.
    const [copies] = await db
      .select({ storagePath: videoMediaProxies.storagePath, roughPath: videoMediaProxies.roughPath })
      .from(videoMediaProxies)
      .where(eq(videoMediaProxies.mediaId, media.id))
    // The video already plays from the kept file; an original that cannot go (kept for an email, or a
    // failed delete) only stays in the library, with its copies.
    const gone = await deleteMediaAsAdmin([media.id], db).catch((error: unknown) => {
      console.error(`[content] trim kept ${media.id} after moving its video`, error)
      return null
    })
    if (!gone || gone.deletedCount !== 1) return 0
    for (const path of [copies?.storagePath, copies?.roughPath]) if (path) await deleteFromR2(path).catch(() => undefined)
    return Math.max(0, media.fileSize - size)
  } finally {
    await source.release()
    await rm(workDir, { recursive: true, force: true }).catch(() => undefined)
  }
}

/** Every keyframe's time in the file's first video stream, in order. */
async function keyframesMs(path: string): Promise<number[]> {
  const { stdout } = await run(
    "ffprobe",
    ["-v", "error", "-select_streams", "v:0", "-skip_frame", "nokey", "-show_entries", "frame=pts_time", "-of", "csv=p=0", path],
    { maxBuffer: 64 * 1024 * 1024, timeout: 10 * 60_000 }
  )
  return stdout
    .split("\n")
    .map((line) => Math.round(Number(line.trim().replace(/,$/, "")) * 1000))
    .filter((value) => Number.isFinite(value))
    .sort((a, b) => a - b)
}

async function fileLengthMs(path: string): Promise<number> {
  const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path], { timeout: 60_000 })
  return Math.round(Number(stdout.trim()) * 1000)
}

/** The kept parts one after another, copied as they are: no picture or sound is made again. */
async function cutParts(source: string, parts: { fromMs: number; toMs: number }[], output: string, workDir: string) {
  const list = join(workDir, "parts.txt")
  const quoted = source.replace(/'/g, "'\\''")
  await writeFile(list, parts.map((part) => `file '${quoted}'\ninpoint ${(part.fromMs / 1000).toFixed(3)}\noutpoint ${(part.toMs / 1000).toFixed(3)}\n`).join(""))
  await run(
    "ffmpeg",
    ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", list, "-map", "0:v:0", "-map", "0:a?", "-c", "copy", "-avoid_negative_ts", "make_zero", "-movflags", "+faststart", output],
    { timeout: 60 * 60_000, maxBuffer: 16 * 1024 * 1024 }
  )
}

async function notice(userId: string, message: string, detail: string, db: CustomShellDb) {
  try {
    await db.insert(customShellNotifications).values({ id: uuid(), recipientUserId: userId, type: "app_activity", message, detail, createdAt: now() })
    await publishNotificationCreated(userId)
  } catch (error) {
    console.error("Trim notice failed", error)
  }
}

/** The newest trim of a video, for the ⋮ to say "Trimming" while one runs. */
export async function latestTrim(userId: string, videoId: string, db: CustomShellDb = defaultDb) {
  const [row] = await db
    .select({ status: videoMediaTrims.status, error: videoMediaTrims.error, freedBytes: videoMediaTrims.freedBytes })
    .from(videoMediaTrims)
    .where(and(eq(videoMediaTrims.userId, userId), eq(videoMediaTrims.videoId, videoId)))
    .orderBy(desc(videoMediaTrims.createdAt))
    .limit(1)
  return row ?? null
}
