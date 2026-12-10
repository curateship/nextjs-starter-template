import { execFile } from "node:child_process"
import { mkdtemp, rm, stat } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { promisify } from "node:util"
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm"

import { plural } from "@/lib/format/plural"
import type { VideoStatus } from "@/lib/video/project-videos"
import type { RenderQuality } from "@/lib/video/render"
import { steadySpan } from "@/lib/video/steady-span"
import { requireCanonicalTimeline } from "@/lib/video/timeline-schema"
import {
  exportFates,
  FREE_UP_WAIT_MS,
  FREEING_ALREADY_MESSAGE,
  freeUpBytesText,
  freeUpWhenText,
  NOT_FINISHED_MESSAGE,
  NOTHING_TO_FREE_MESSAGE,
  NOTHING_TO_UNDO_MESSAGE,
  planFreesSomething,
  planRefusal,
  planSums,
  UNDO_TOO_LATE_MESSAGE,
  validTimeZone,
  type FreeUpExport,
  type FreeUpOriginal,
  type SpaceFreeCopy,
  type SpaceFreeKept,
  type VideoFreeUpPlan,
} from "@/lib/video/free-up-space"
import { videoStatusSql } from "@/server/content-app/draft-status"
import { archivePath } from "@/server/archive/paths"
import { promoArchiveItems } from "@/server/archive/schema"
import { now, uuid } from "@/server/auth/security"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { deleteFromR2, uploadFileToR2 } from "@/server/media/storage"
import { publishNotificationCreated } from "@/server/notifications/events"
import { customShellMedia, customShellNotifications } from "@/server/schema"
import { isLiveShare } from "@/server/video/export-shares"
import { deleteOwnedExports } from "@/server/video/exports"
import { fileCache } from "@/server/video/file-cache"
import { retryOwnedMediaPreparation } from "@/server/video/media-list"
import { kickVideoMediaWorker } from "@/server/video/media-workers"
import { renderSize } from "@/server/video/render"
import { requestOwnedSteadyCopy } from "@/server/video/steady-copies"
import { usedElsewhere } from "@/server/video/trim-to-used"
import {
  videoAiGenerations,
  videoExportShares,
  videoLipSyncs,
  videoMediaProxies,
  videoMediaSteadyCopies,
  videoProjectMedia,
  videoProjectVersions,
  videoProjectVideos,
  videoPromoSends,
  videoRenderJobs,
  videoSpaceFrees,
} from "@/server/video/schema"
import type { AspectRatio } from "@/lib/video/timeline-schema"

/**
 * Free up space (`workspace/docs/free-up-space.md`; task Features/11). One
 * press, per video: its originals and its Best and 4K exports go, and the
 * 720p copies stay.
 *
 * A press is a row of `video_space_frees` per video, which the worker takes
 * through three steps:
 *
 * 1. **Preparing.** Every original that goes needs a ready 720p smooth copy,
 *    made first when missing (Part 4) and given up on after a second round
 *    of tries (Part 5). Every steadied clip needs its steadied copy, which is
 *    made from the original (Part 14). Then each shape's finished Best or 4K
 *    export gets a 720p copy (Parts 10, 11).
 * 2. **Waiting** a day, with Undo on the video's ⋮ (Part 20). A press that
 *    finishes what storage refused last time skips the wait (Part 22).
 * 3. **Deleting.** Originals come out of storage and off this server's disk
 *    (Part 9); the library rows stay, because the smooth copies hang off
 *    them. Best, 4K and older exports go (Part 12), with every link to them
 *    moved onto the 720p copy, the Archive's own copies included (Part 16).
 *    The bell lists what went and what stayed (Part 21).
 *
 * Nothing runs on its own: Tyler's rule is "Button only" (storage.md) and "A
 * button, by hand" (trim-to-used.md).
 */

const run = promisify(execFile)
const LEASE_MS = 30 * 60_000
const LEASE_RENEW_MS = 5 * 60_000
/** How soon a press waiting for a 720p or steadied copy looks again. */
const WAIT_CHECK_MS = 30_000
/** The most videos one window covers, Settings' "every posted video" included. */
const MAX_VIDEOS = 200

const KEEP_REASONS = {
  ai: "Made with AI, which costs money to make again, so it stays.",
  elsewhere: "It is used somewhere else too, so it stays.",
  noCopy: "Its 720p copy could not be made, so the original stays.",
  steady: "A steadied clip's copy could not be made from it, so the original stays.",
  cameIntoUse: "It came into use somewhere else during the day, so it stays.",
  exportCopy: "Its 720p copy could not be made, so it stays full size.",
} as const

/** Which videos one window is about. */
export type FreeUpScope = { videoIds: string[] } | { projectId: string } | { posted: true }

// ---------------------------------------------------------------- the plan

/** Files made by AI, which cost money to make again (Part 7). */
async function aiMadeMedia(mediaIds: string[], db: CustomShellDb): Promise<Set<string>> {
  if (!mediaIds.length) return new Set()
  const [generated, lipSyncs] = await Promise.all([
    db.select({ id: videoAiGenerations.outputMediaId }).from(videoAiGenerations).where(inArray(videoAiGenerations.outputMediaId, mediaIds)),
    db.select({ id: videoLipSyncs.mediaId }).from(videoLipSyncs).where(inArray(videoLipSyncs.mediaId, mediaIds)),
  ])
  return new Set([...generated, ...lipSyncs].flatMap((row) => (row.id ? [row.id] : [])))
}

/** The video's finished exports, each marked shared or not, with its Archive copies. */
async function planExports(videoId: string, db: CustomShellDb): Promise<FreeUpExport[]> {
  const rows = await db
    .select({
      exportId: videoRenderJobs.id,
      quality: videoRenderJobs.quality,
      aspect: videoRenderJobs.aspect,
      sizeBytes: videoRenderJobs.fileSize,
      createdAt: videoRenderJobs.createdAt,
      shareId: videoExportShares.id,
    })
    .from(videoRenderJobs)
    // At most one unrevoked link per export, so the join never doubles a row.
    .leftJoin(videoExportShares, and(eq(videoExportShares.exportId, videoRenderJobs.id), isLiveShare(now())))
    .where(and(eq(videoRenderJobs.videoId, videoId), eq(videoRenderJobs.kind, "video"), eq(videoRenderJobs.status, "ready")))
  if (!rows.length) return []
  const archive = await db
    .select({ exportId: promoArchiveItems.videoExportId, copies: sql<number>`count(*)::int`, bytes: sql<number>`coalesce(sum(${promoArchiveItems.fileSize}), 0)::bigint` })
    .from(promoArchiveItems)
    .where(inArray(promoArchiveItems.videoExportId, rows.map((row) => row.exportId)))
    .groupBy(promoArchiveItems.videoExportId)
  const archiveOf = new Map(archive.map((row) => [row.exportId, row]))
  return rows.map((row) => ({
    exportId: row.exportId,
    quality: row.quality as RenderQuality,
    aspect: row.aspect,
    sizeBytes: row.sizeBytes ?? 0,
    createdAt: row.createdAt.toISOString(),
    shared: Boolean(row.shareId),
    archiveCopies: archiveOf.get(row.exportId)?.copies ?? 0,
    archiveBytes: Number(archiveOf.get(row.exportId)?.bytes ?? 0),
  }))
}

type OwnedVideo = { id: string; name: string; projectId: string; status: VideoStatus; timeline: ReturnType<typeof requireCanonicalTimeline> }

async function ownedVideos(userId: string, scope: FreeUpScope, db: CustomShellDb): Promise<OwnedVideo[]> {
  const status = videoStatusSql()
  const where =
    "videoIds" in scope
      ? and(eq(videoProjectVideos.userId, userId), inArray(videoProjectVideos.id, scope.videoIds.length ? scope.videoIds : ["-"]))
      : "projectId" in scope
        ? and(eq(videoProjectVideos.userId, userId), eq(videoProjectVideos.projectId, scope.projectId))
        : and(eq(videoProjectVideos.userId, userId), sql`${status} = 'posted'`)
  const rows = await db
    .select({ id: videoProjectVideos.id, name: videoProjectVideos.name, projectId: videoProjectVideos.projectId, status, timeline: videoProjectVideos.timeline })
    .from(videoProjectVideos)
    .where(where)
    .orderBy(desc(videoProjectVideos.updatedAt))
    .limit(MAX_VIDEOS)
  return rows.map((row) => ({ ...row, timeline: requireCanonicalTimeline(row.timeline) }))
}

/** The latest press of each video, for "being freed already" and "finishing". */
async function latestFrees(videoIds: string[], db: CustomShellDb) {
  if (!videoIds.length) return new Map<string, typeof videoSpaceFrees.$inferSelect>()
  const rows = await db
    .selectDistinctOn([videoSpaceFrees.videoId])
    .from(videoSpaceFrees)
    .where(inArray(videoSpaceFrees.videoId, videoIds))
    .orderBy(videoSpaceFrees.videoId, desc(videoSpaceFrees.createdAt))
  return new Map(rows.map((row) => [row.videoId, row]))
}

/** The video files on a timeline, once each. */
function timelineVideoIds(timeline: OwnedVideo["timeline"]) {
  return [...new Set(timeline.tracks.flatMap((track) => track.clips.flatMap((clip) => (clip.kind === "video" && clip.mediaId ? [clip.mediaId] : []))))]
}

async function planFor(userId: string, video: OwnedVideo, latest: typeof videoSpaceFrees.$inferSelect | undefined, db: CustomShellDb): Promise<VideoFreeUpPlan> {
  const running =
    latest && (latest.status === "preparing" || latest.status === "waiting" || latest.status === "deleting")
      ? { status: latest.status, deleteAfter: latest.deleteAfter?.toISOString() ?? null }
      : null
  const refused = running ? FREEING_ALREADY_MESSAGE : video.status === "draft" ? NOT_FINISHED_MESSAGE : null
  const base = { videoId: video.id, name: video.name, refused, running, finishing: latest?.status === "done" && latest.problems.length > 0 }
  if (refused) return { ...base, originals: [], exports: [], savedVersions: 0 }

  const mediaIds = timelineVideoIds(video.timeline)
  const files = mediaIds.length
    ? await db
        .select({
          id: customShellMedia.id,
          name: customShellMedia.originalName,
          size: customShellMedia.fileSize,
          proxyStatus: videoMediaProxies.status,
          removedAt: videoMediaProxies.originalRemovedAt,
        })
        .from(customShellMedia)
        .leftJoin(videoMediaProxies, eq(videoMediaProxies.mediaId, customShellMedia.id))
        .where(and(eq(customShellMedia.userId, userId), eq(customShellMedia.fileType, "video"), inArray(customShellMedia.id, mediaIds)))
    : []
  const ai = await aiMadeMedia(files.map((file) => file.id), db)
  const originals: FreeUpOriginal[] = []
  for (const file of files) {
    if (file.removedAt) continue
    const skipped = ai.has(file.id) ? KEEP_REASONS.ai : (await usedElsewhere(file.id, video.id, video.projectId, db)) ? KEEP_REASONS.elsewhere : null
    originals.push({ mediaId: file.id, name: file.name, sizeBytes: file.size, skipped, needsCopy: file.proxyStatus !== "ready" })
  }
  originals.sort((a, b) => b.sizeBytes - a.sizeBytes)
  const [versions] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(videoProjectVersions)
    .where(eq(videoProjectVersions.videoId, video.id))
  return { ...base, originals, exports: await planExports(video.id, db), savedVersions: versions?.count ?? 0 }
}

/** What a press would do, video by video, for the window that asks first and the ⋮'s row. */
export async function freeUpPlans(userId: string, scope: FreeUpScope, db: CustomShellDb = defaultDb): Promise<VideoFreeUpPlan[]> {
  const videos = await ownedVideos(userId, scope, db)
  if ("videoIds" in scope && scope.videoIds.length === 1 && !videos.length) throw new Error("Video not found")
  const latest = await latestFrees(videos.map((video) => video.id), db)
  const plans: VideoFreeUpPlan[] = []
  for (const video of videos) plans.push(await planFor(userId, video, latest.get(video.id), db))
  return plans
}

/**
 * About how much each video would free, for the Content list's Biggest first
 * sort (Part 27). The same sums the window shows, shared exports kept.
 */
export async function freeUpSizes(userId: string, videoIds: string[], db: CustomShellDb = defaultDb): Promise<Record<string, number>> {
  const plans = await freeUpPlans(userId, { videoIds: videoIds.slice(0, MAX_VIDEOS) }, db)
  return Object.fromEntries(plans.map((plan) => [plan.videoId, plan.refused ? 0 : planSums(plan, false).freedBytes]))
}

// ---------------------------------------------------------------- the press

/**
 * The press: one row per video with something to free. Refused when none has,
 * with the same words the window would have said.
 */
export async function startFreeUp(
  userId: string,
  scope: FreeUpScope,
  { includeShared, timeZone }: { includeShared: boolean; timeZone: string },
  db: CustomShellDb = defaultDb
): Promise<{ videos: number }> {
  const plans = await freeUpPlans(userId, scope, db)
  const going = plans.filter((plan) => !plan.refused && planFreesSomething(plan, includeShared))
  if (!going.length) throw new Error(planRefusal(plans, includeShared) ?? NOTHING_TO_FREE_MESSAGE)
  const at = now()
  const inserted = await db
    .insert(videoSpaceFrees)
    .values(
      going.map((plan) => ({
        id: uuid(),
        userId,
        videoId: plan.videoId,
        status: "preparing" as const,
        plan,
        includeShared,
        timeZone: validTimeZone(timeZone),
        nextCheckAt: at,
        createdAt: at,
        updatedAt: at,
      }))
    )
    // A second press of the same video at the same instant: the first one wins.
    .onConflictDoNothing()
    .returning({ id: videoSpaceFrees.id })
  if (!inserted.length) throw new Error(FREEING_ALREADY_MESSAGE)
  return { videos: inserted.length }
}

/**
 * Undo, from the video's ⋮ while the press prepares or waits its day. The
 * 720p copies made for it go again; nothing else was touched.
 */
export async function undoFreeUp(userId: string, videoId: string, db: CustomShellDb = defaultDb) {
  const [row] = await db
    .select()
    .from(videoSpaceFrees)
    .where(and(eq(videoSpaceFrees.userId, userId), eq(videoSpaceFrees.videoId, videoId), inArray(videoSpaceFrees.status, ["preparing", "waiting", "deleting"])))
    .orderBy(desc(videoSpaceFrees.createdAt))
    .limit(1)
  if (!row) throw new Error(NOTHING_TO_UNDO_MESSAGE)
  if (row.status === "deleting") throw new Error(UNDO_TOO_LATE_MESSAGE)
  const [undone] = await db
    .update(videoSpaceFrees)
    .set({ status: "undone", leaseToken: null, leaseExpiresAt: null, finishedAt: now(), updatedAt: now() })
    .where(and(eq(videoSpaceFrees.id, row.id), inArray(videoSpaceFrees.status, ["preparing", "waiting"])))
    .returning({ made: videoSpaceFrees.made })
  if (!undone) throw new Error(UNDO_TOO_LATE_MESSAGE)
  await deleteOwnedExports(userId, undone.made.map((copy) => copy.copyId), db)
}

// ---------------------------------------------------------------- the worker

const freeState = globalThis as typeof globalThis & { __contentFreeUpRunning?: boolean }

/** The worker's pass: one press at a time on this server, not waited for, so a long copy holds up nothing else. */
export function startFreeUpTick(): void {
  if (freeState.__contentFreeUpRunning) return
  freeState.__contentFreeUpRunning = true
  void freeUpTick()
    .catch((error: unknown) => console.error("Free up space pass failed", error))
    .finally(() => {
      freeState.__contentFreeUpRunning = false
    })
}

type FreeRow = typeof videoSpaceFrees.$inferSelect

/** Claims the next press with something to do: one to prepare, or one whose day is up. */
export async function freeUpTick(db: CustomShellDb = defaultDb) {
  const lease = uuid()
  const at = now()
  const [job] = await db
    .update(videoSpaceFrees)
    .set({
      status: sql`case when ${videoSpaceFrees.status} = 'waiting' then 'deleting' else ${videoSpaceFrees.status} end`,
      leaseToken: lease,
      leaseExpiresAt: new Date(at.getTime() + LEASE_MS),
      updatedAt: at,
    })
    .where(
      eq(
        videoSpaceFrees.id,
        sql`(select id from video_space_frees
          where ((status = 'preparing' and next_check_at <= ${at}) or (status = 'waiting' and delete_after <= ${at}) or status = 'deleting')
            and (lease_expires_at is null or lease_expires_at < ${at})
          order by next_check_at limit 1 for update skip locked)`
      )
    )
    .returning()
  if (!job) return
  const renew = setInterval(() => {
    void db
      .update(videoSpaceFrees)
      .set({ leaseExpiresAt: new Date(Date.now() + LEASE_MS), updatedAt: now() })
      .where(and(eq(videoSpaceFrees.id, job.id), eq(videoSpaceFrees.leaseToken, lease)))
      .catch(() => undefined)
  }, LEASE_RENEW_MS)
  try {
    if (job.status === "preparing") await prepare(job, lease, db)
    else await deleteFiles(job, lease, db)
  } catch (error) {
    const message = error instanceof Error ? error.message : "Freeing up space stopped."
    console.error("[content] free up space stopped", job.id, error)
    const [failed] = await db
      .update(videoSpaceFrees)
      .set({ status: "failed", problems: [...job.problems, message], leaseToken: null, leaseExpiresAt: null, finishedAt: now(), updatedAt: now() })
      // An Undo while it ran stays undone.
      .where(and(eq(videoSpaceFrees.id, job.id), eq(videoSpaceFrees.leaseToken, lease), inArray(videoSpaceFrees.status, ["preparing", "deleting"])))
      .returning({ made: videoSpaceFrees.made, status: videoSpaceFrees.status })
    // A press that stopped before deleting anything takes its copies back with it.
    if (!failed) return
    if (job.status === "preparing") await deleteOwnedExports(job.userId, failed.made.map((copy) => copy.copyId), db).catch(() => undefined)
    await notice(job.userId, `Freeing up space on ${job.plan.name} stopped`, `${message} Nothing more was deleted.`, db)
  } finally {
    clearInterval(renew)
  }
}

/** Gives the press back to the queue to look again in a moment. */
async function waitAgain(job: FreeRow, lease: string, plan: VideoFreeUpPlan, kept: SpaceFreeKept[], db: CustomShellDb) {
  await db
    .update(videoSpaceFrees)
    .set({ plan, kept, nextCheckAt: new Date(Date.now() + WAIT_CHECK_MS), leaseToken: null, leaseExpiresAt: null, updatedAt: now() })
    .where(and(eq(videoSpaceFrees.id, job.id), eq(videoSpaceFrees.leaseToken, lease)))
  kickVideoMediaWorker()
}

async function videoOf(job: FreeRow, db: CustomShellDb) {
  const [video] = await db
    .select({ id: videoProjectVideos.id, projectId: videoProjectVideos.projectId, timeline: videoProjectVideos.timeline })
    .from(videoProjectVideos)
    .where(and(eq(videoProjectVideos.id, job.videoId), eq(videoProjectVideos.userId, job.userId)))
    .limit(1)
  if (!video) throw new Error("The video was deleted.")
  return { ...video, timeline: requireCanonicalTimeline(video.timeline) }
}

/** Step 1: the 720p and steadied copies the press needs, then the 720p copy of each finished export. */
async function prepare(job: FreeRow, lease: string, db: CustomShellDb) {
  const video = await videoOf(job, db)
  const plan: VideoFreeUpPlan = structuredClone(job.plan)
  const kept = [...job.kept]
  let waiting = false
  for (const file of plan.originals) {
    if (file.skipped) continue
    const [proxy] = await db.select({ status: videoMediaProxies.status }).from(videoMediaProxies).where(eq(videoMediaProxies.mediaId, file.mediaId)).limit(1)
    if (proxy?.status === "error") {
      // One more round of tries, then the original stays (Parts 4 and 5).
      if (!file.retried) {
        file.retried = true
        await retryOwnedMediaPreparation(job.userId, file.mediaId, db).catch(() => undefined)
        waiting = true
      } else {
        file.skipped = KEEP_REASONS.noCopy
        kept.push({ name: file.name, reason: KEEP_REASONS.noCopy })
      }
      continue
    }
    if (proxy?.status !== "ready") {
      waiting = true
      continue
    }
    // A steadied clip's copy is made from the original, so it is made before the original goes (Part 14).
    for (const clip of video.timeline.tracks.flatMap((track) => track.clips)) {
      if (clip.kind !== "video" || clip.mediaId !== file.mediaId || !clip.steady || file.skipped) continue
      const state = await requestOwnedSteadyCopy(job.userId, file.mediaId, steadySpan(clip), {}, db).catch(() => ({ status: "failed" as const }))
      if (state.status === "preparing") waiting = true
      else if (state.status === "failed") {
        file.skipped = KEEP_REASONS.steady
        kept.push({ name: file.name, reason: KEEP_REASONS.steady })
      }
    }
  }
  if (waiting) return waitAgain(job, lease, plan, kept, db)

  // Each shape's finished Best or 4K export gets its 720p copy (Parts 10, 11).
  const made = [...job.made]
  const fates = exportFates(plan.exports, job.includeShared)
  for (const planned of plan.exports) {
    if (fates.get(planned.exportId) !== "copy" || made.some((copy) => copy.fromExportId === planned.exportId)) continue
    const [row] = await db
      .select()
      .from(videoRenderJobs)
      .where(and(eq(videoRenderJobs.id, planned.exportId), eq(videoRenderJobs.userId, job.userId), eq(videoRenderJobs.status, "ready")))
      .limit(1)
    if (!row) continue
    try {
      made.push(await makeCopy(row, db))
    } catch (error) {
      console.error("[content] a 720p copy of an export failed", row.id, error)
      planned.pinned = true
      kept.push({ name: `The ${planned.aspect} ${qualityWord(planned.quality)} export`, reason: KEEP_REASONS.exportCopy })
    }
  }

  const deleteAfter = new Date(Date.now() + (job.plan.finishing ? 0 : FREE_UP_WAIT_MS))
  const [ready] = await db
    .update(videoSpaceFrees)
    .set({ status: "waiting", plan, kept, made, deleteAfter, nextCheckAt: deleteAfter, leaseToken: null, leaseExpiresAt: null, updatedAt: now() })
    .where(and(eq(videoSpaceFrees.id, job.id), eq(videoSpaceFrees.leaseToken, lease), eq(videoSpaceFrees.status, "preparing")))
    .returning({ id: videoSpaceFrees.id })
  if (!ready) {
    // Undone while the copies were being made: the new ones go again.
    const fresh = made.filter((copy) => !job.made.some((was) => was.copyId === copy.copyId))
    await deleteOwnedExports(job.userId, fresh.map((copy) => copy.copyId), db)
    return
  }
  if (!job.plan.finishing) {
    const bytes = planSums(plan, job.includeShared).freedBytes
    await notice(
      job.userId,
      `${plan.name} frees about ${freeUpBytesText(bytes)} ${freeUpWhenText(deleteAfter, job.timeZone)}`,
      "Its 720p copies are made. Until then Undo is on the video's ⋮.",
      db
    )
  }
}

function qualityWord(quality: RenderQuality) {
  return quality === "4k" ? "4K" : quality === "high" ? "Best" : quality === "medium" ? "Good" : "Small"
}

/** A 720p copy of a finished export, as an export of its own beside it (Parts 10, 11). */
async function makeCopy(row: typeof videoRenderJobs.$inferSelect, db: CustomShellDb): Promise<SpaceFreeCopy> {
  if (!row.storagePath) throw new Error("The export has no file.")
  const size = renderSize(row.aspect as AspectRatio, "medium")
  const workDir = await mkdtemp(join(tmpdir(), "video-free-"))
  const source = await fileCache().open(row.storagePath, row.fileSize ?? 0)
  const id = uuid()
  const storagePath = `video/exports/${id}.mp4`
  const coverPath = row.thumbnailStoragePath ? `video/export-covers/${id}.jpg` : null
  try {
    const output = join(workDir, "720p.mp4")
    await run(
      "ffmpeg",
      [
        "-y", "-v", "error", "-i", source.path,
        "-map", "0:v:0", "-map", "0:a?",
        "-vf", `scale=${size.width}:${size.height}`,
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-pix_fmt", "yuv420p",
        "-c:a", "copy", "-movflags", "+faststart", output,
      ],
      { timeout: Math.max(30 * 60_000, (row.durationMs ?? 0) * 4), maxBuffer: 16 * 1024 * 1024 }
    )
    const fileSize = (await stat(output)).size
    await uploadFileToR2(storagePath, output, "video/mp4")
    if (coverPath && row.thumbnailStoragePath) {
      const cover = await fileCache().open(row.thumbnailStoragePath, 0)
      try {
        await uploadFileToR2(coverPath, cover.path, "image/jpeg")
      } finally {
        await cover.release()
      }
    }
    const at = now()
    await db.insert(videoRenderJobs).values({
      ...row,
      id,
      quality: "medium",
      storagePath,
      fileSize,
      thumbnailStoragePath: coverPath,
      width: size.width,
      height: size.height,
      attempts: 0,
      leaseToken: null,
      leaseExpiresAt: null,
      errorMessage: null,
      progressStage: null,
      progressMs: null,
      progressOfMs: null,
      createdAt: at,
      updatedAt: at,
      startedAt: at,
      finishedAt: at,
    })
    return { fromExportId: row.id, copyId: id, aspect: row.aspect, sizeBytes: fileSize }
  } catch (error) {
    await deleteFromR2(storagePath).catch(() => undefined)
    if (coverPath) await deleteFromR2(coverPath).catch(() => undefined)
    throw error
  } finally {
    await source.release()
    await rm(workDir, { recursive: true, force: true }).catch(() => undefined)
  }
}

/** Step 3: the day is up. Originals, then exports, each its own step, each refusal named and kept. */
async function deleteFiles(job: FreeRow, lease: string, db: CustomShellDb) {
  const video = await videoOf(job, db)
  const plan = job.plan
  const kept = [...job.kept]
  const problems: string[] = []
  let freed = 0
  const originalsGone: string[] = []

  for (const file of plan.originals) {
    if (file.skipped) continue
    const [media] = await db
      .select({ storagePath: customShellMedia.storagePath, size: customShellMedia.fileSize, proxyStatus: videoMediaProxies.status, removedAt: videoMediaProxies.originalRemovedAt })
      .from(customShellMedia)
      .innerJoin(videoMediaProxies, eq(videoMediaProxies.mediaId, customShellMedia.id))
      .where(and(eq(customShellMedia.id, file.mediaId), eq(customShellMedia.userId, job.userId)))
      .limit(1)
    // Deleted from the library meanwhile, gone already, or its copy is somehow not ready: nothing to do.
    if (!media || media.removedAt || media.proxyStatus !== "ready") continue
    if (await usedElsewhere(file.mediaId, video.id, video.projectId, db)) {
      kept.push({ name: file.name, reason: KEEP_REASONS.cameIntoUse })
      continue
    }
    await shrinkSteadyCopies(job.userId, file.mediaId, db)
    try {
      await deleteFromR2(media.storagePath)
    } catch (error) {
      console.error("[content] an original would not come out of storage", file.mediaId, error)
      problems.push(`${file.name} would not come out of storage. Press Free up space again to finish.`)
      continue
    }
    await db.update(videoMediaProxies).set({ originalRemovedAt: now(), updatedAt: now() }).where(eq(videoMediaProxies.mediaId, file.mediaId))
    await fileCache().drop(media.storagePath)
    freed += media.size
    originalsGone.push(file.name)
  }

  // The exports, with shares read again now: a link made during the day still protects its export (Part 8).
  const current = await planExports(video.id, db)
  const planned = new Map(plan.exports.map((row) => [row.exportId, row]))
  const rows = current
    .filter((row) => planned.has(row.exportId))
    .map((row) => ({ ...row, pinned: planned.get(row.exportId)?.pinned }))
  const fates = exportFates(rows, job.includeShared)
  const copyOf = (exportId: string) => job.made.find((copy) => copy.fromExportId === exportId)
  const going = rows.filter((row) => {
    const fate = fates.get(row.exportId)
    // An export whose copy was not made, or was deleted since, stays.
    return fate === "delete" || (fate === "copy" && copyOf(row.exportId) && current.some((each) => each.exportId === copyOf(row.exportId)!.copyId))
  })
  const goingIds = new Set(going.map((row) => row.exportId))
  for (const row of going) {
    const replacement =
      copyOf(row.exportId)?.copyId ??
      job.made.find((copy) => copy.aspect === row.aspect && current.some((each) => each.exportId === copy.copyId))?.copyId ??
      rows.find((each) => each.aspect === row.aspect && !goingIds.has(each.exportId))?.exportId ??
      null
    if (replacement) {
      const archiveProblem = await moveLinks(job.userId, row, replacement, db)
      if (archiveProblem.problem) problems.push(archiveProblem.problem)
      freed += archiveProblem.freed
    }
  }
  const removed = going.length ? await deleteOwnedExports(job.userId, going.map((row) => row.exportId), db) : { deleted_ids: [], failed_ids: [] }
  for (const row of going) if (removed.deleted_ids.includes(row.exportId)) freed += row.sizeBytes
  // The 720p copies are new files of their own, so they count against what was freed.
  for (const copy of job.made) if (removed.deleted_ids.includes(copy.fromExportId)) freed -= copy.sizeBytes
  if (removed.failed_ids.length) {
    problems.push(`${removed.failed_ids.length} ${plural(removed.failed_ids.length, "export")} would not come out of storage. Press Free up space again to finish.`)
  }

  freed = Math.max(0, freed)
  const [done] = await db
    .update(videoSpaceFrees)
    .set({ status: "done", freedBytes: freed, kept, problems, leaseToken: null, leaseExpiresAt: null, finishedAt: now(), updatedAt: now() })
    .where(and(eq(videoSpaceFrees.id, job.id), eq(videoSpaceFrees.leaseToken, lease)))
    .returning({ id: videoSpaceFrees.id })
  if (!done) return
  // The receipt names the originals that went (Part 21); exports are counted, as they have no names of their own.
  const went = [
    originalsGone.length ? `${originalsGone.length} ${plural(originalsGone.length, "original")} (${originalsGone.join(", ")})` : "",
    removed.deleted_ids.length ? `${removed.deleted_ids.length} ${plural(removed.deleted_ids.length, "export")}` : "",
  ].filter(Boolean)
  await notice(
    job.userId,
    `${plan.name}: ${freeUpBytesText(freed)} freed`,
    [
      went.length ? `${went.join(" and ")} went. It plays from its 720p copies.` : "Nothing went.",
      ...receiptKept(plan, kept),
      ...problems,
    ].join(" "),
    db
  )
}

/** Everything kept, with why: what the window already named and what was kept on the way, each once (Part 21). */
function receiptKept(plan: VideoFreeUpPlan, kept: SpaceFreeKept[]) {
  const lines = [...plan.originals.flatMap((file) => (file.skipped ? [`${file.name}: ${file.skipped}`] : [])), ...kept.map((item) => `${item.name}: ${item.reason}`)]
  return [...new Set(lines)]
}

/**
 * Everything that named an export moves onto the 720p export that replaces
 * it: the pasted YouTube link and its numbers, the Promo sends, and the
 * Archive's copies, whose own files change to the 720p one when that is
 * smaller (Part 16). Posted and the YouTube numbers are worked out from
 * these, so the video keeps both. Answers a problem to name, if any.
 */
async function moveLinks(userId: string, from: FreeUpExport, toId: string, db: CustomShellDb): Promise<{ problem: string | null; freed: number }> {
  await db.execute(sql`
    update video_export_youtube set export_id = ${toId}
    where export_id = ${from.exportId} and not exists (select 1 from video_export_youtube where export_id = ${toId})
  `)
  await db.update(videoPromoSends).set({ exportId: toId }).where(eq(videoPromoSends.exportId, from.exportId))
  const items = await db.select().from(promoArchiveItems).where(and(eq(promoArchiveItems.userId, userId), eq(promoArchiveItems.videoExportId, from.exportId)))
  if (!items.length) return { problem: null, freed: 0 }
  await db.update(promoArchiveItems).set({ videoExportId: toId, updatedAt: now() }).where(inArray(promoArchiveItems.id, items.map((item) => item.id)))
  const [to] = await db.select().from(videoRenderJobs).where(eq(videoRenderJobs.id, toId)).limit(1)
  if (!to?.storagePath || !to.fileSize || to.fileSize >= from.sizeBytes) return { problem: null, freed: 0 }
  let freed = 0
  let failed = 0
  const source = await fileCache().open(to.storagePath, to.fileSize)
  try {
    for (const item of items) {
      if (!item.storagePath || item.kind !== "video") continue
      const path = archivePath(userId, item.id, `720p-${to.id}.mp4`)
      try {
        await uploadFileToR2(path, source.path, "video/mp4")
        await db
          .update(promoArchiveItems)
          .set({ storagePath: path, mimeType: "video/mp4", fileSize: Math.max(0, item.fileSize - from.sizeBytes + to.fileSize), width: to.width, height: to.height, updatedAt: now() })
          .where(eq(promoArchiveItems.id, item.id))
        await deleteFromR2(item.storagePath).catch((error: unknown) => console.error("[content] an old Archive file stayed in storage", item.storagePath, error))
        freed += Math.max(0, from.sizeBytes - to.fileSize)
      } catch (error) {
        console.error("[content] an Archive copy could not change to 720p", item.id, error)
        failed += 1
      }
    }
  } finally {
    await source.release()
  }
  return {
    problem: failed ? `${failed} Archive ${plural(failed, "copy", "copies")} could not change to 720p, so ${plural(failed, "it stays", "they stay")} full size.` : null,
    freed,
  }
}

/** The file's steadied copies, made at up to 1080, made again at 720 (Part 14). A copy that fails stays as it was. */
async function shrinkSteadyCopies(userId: string, mediaId: string, db: CustomShellDb) {
  const copies = await db
    .select()
    .from(videoMediaSteadyCopies)
    .where(and(eq(videoMediaSteadyCopies.mediaId, mediaId), eq(videoMediaSteadyCopies.status, "ready")))
  for (const copy of copies) {
    if (!copy.storagePath) continue
    const workDir = await mkdtemp(join(tmpdir(), "video-free-steady-"))
    const source = await fileCache().open(copy.storagePath, copy.fileSize ?? 0)
    const storagePath = `video/steady/${userId}/${mediaId}/${uuid()}.mp4`
    try {
      const output = join(workDir, "steady-720.mp4")
      await run(
        "ffmpeg",
        [
          "-y", "-v", "error", "-i", source.path, "-map", "0:v:0", "-map", "0:a?",
          "-vf", "scale=w=if(gte(iw\\,ih)\\,-2\\,min(iw\\,720)):h=if(gte(iw\\,ih)\\,min(ih\\,720)\\,-2)",
          "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
          "-force_key_frames", "expr:gte(t,n_forced*1)", "-c:a", "copy", "-movflags", "+faststart", output,
        ],
        { timeout: 30 * 60_000, maxBuffer: 16 * 1024 * 1024 }
      )
      const fileSize = (await stat(output)).size
      if (fileSize >= (copy.fileSize ?? 0)) continue
      await uploadFileToR2(storagePath, output, "video/mp4")
      await db.update(videoMediaSteadyCopies).set({ storagePath, fileSize, updatedAt: now() }).where(eq(videoMediaSteadyCopies.id, copy.id))
      await deleteFromR2(copy.storagePath).catch(() => undefined)
      await fileCache().drop(copy.storagePath)
    } catch (error) {
      console.error("[content] a steadied copy stayed at its size", copy.id, error)
    } finally {
      await source.release()
      await rm(workDir, { recursive: true, force: true }).catch(() => undefined)
    }
  }
}

async function notice(userId: string, message: string, detail: string, db: CustomShellDb) {
  try {
    await db.insert(customShellNotifications).values({ id: uuid(), recipientUserId: userId, type: "app_activity", message, detail, createdAt: now() })
    await publishNotificationCreated(userId)
  } catch (error) {
    console.error("Free up space notice failed", error)
  }
}

// ---------------------------------------------------------------- putting one back

/**
 * Putting an original back (Part 28): a file dropped into a project's Media
 * with the same name and the same size to the byte as a freed one there is
 * taken as that original. The freed file reads the new upload from then on,
 * its clips with it, so Best and 4K come back; the new library row goes, its
 * file kept. The steadied copies made at 720 go too, so the next export makes
 * them again from the original. Answers the freed file's id, or null.
 */
export async function putOriginalBack(userId: string, projectId: string, mediaId: string, db: CustomShellDb = defaultDb): Promise<string | null> {
  const [upload] = await db
    .select()
    .from(customShellMedia)
    .where(and(eq(customShellMedia.id, mediaId), eq(customShellMedia.userId, userId), eq(customShellMedia.fileType, "video")))
    .limit(1)
  if (!upload) return null
  const [freed] = await db
    .select({ id: customShellMedia.id })
    .from(customShellMedia)
    .innerJoin(videoMediaProxies, eq(videoMediaProxies.mediaId, customShellMedia.id))
    .innerJoin(videoProjectMedia, and(eq(videoProjectMedia.mediaId, customShellMedia.id), eq(videoProjectMedia.projectId, projectId)))
    .where(
      and(
        eq(customShellMedia.userId, userId),
        ne(customShellMedia.id, upload.id),
        eq(customShellMedia.originalName, upload.originalName),
        eq(customShellMedia.fileSize, upload.fileSize),
        sql`${videoMediaProxies.originalRemovedAt} is not null`
      )
    )
    .limit(1)
  if (!freed) return null
  const uploadCopies = await db
    .select({ storagePath: videoMediaProxies.storagePath, roughPath: videoMediaProxies.roughPath })
    .from(videoMediaProxies)
    .where(eq(videoMediaProxies.mediaId, upload.id))
  const steady = await db.transaction(async (tx) => {
    // The upload's own row goes first, since its file's address is the original's now. Its smooth copy row goes with it.
    await tx.delete(customShellMedia).where(eq(customShellMedia.id, upload.id))
    await tx
      .update(customShellMedia)
      .set({ storagePath: upload.storagePath, filename: upload.filename, mimeType: upload.mimeType, updatedAt: now() })
      .where(eq(customShellMedia.id, freed.id))
    await tx.update(videoMediaProxies).set({ originalRemovedAt: null, updatedAt: now() }).where(eq(videoMediaProxies.mediaId, freed.id))
    return tx.delete(videoMediaSteadyCopies).where(eq(videoMediaSteadyCopies.mediaId, freed.id)).returning({ storagePath: videoMediaSteadyCopies.storagePath })
  })
  // Files nothing points at any more: the 720 steadied copies, and any smooth copy already made of the upload.
  const stale = [...steady.map((copy) => copy.storagePath), ...uploadCopies.flatMap((copy) => [copy.storagePath, copy.roughPath])]
  for (const path of stale) if (path) await deleteFromR2(path).catch(() => undefined)
  return freed.id
}
