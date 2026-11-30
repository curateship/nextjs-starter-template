import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { and, asc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm"

import { now, uuid } from "@/server/auth/security"
import { db } from "@/server/db"
import { getFromR2, uploadToR2 } from "@/server/media/storage"
import { customShellMedia } from "@/server/schema"
import {
  discardGeneratedAsset,
  saveGeneratedAsset,
} from "@/server/video/asset-factories/media"
import { runFfmpeg } from "@/server/video/ffmpeg"
import type { videoViralVideos } from "@/server/video/schema"
import { breakDownVideo, readStoredBreakdown } from "@/server/viral/analysis"
import { downloadViralVideo } from "@/server/viral/download"
import type { viralVideos } from "@/server/viral/schema"
import type { ViralBreakdown } from "@/lib/viral/viral-breakdown"
import type { SavedVideoStatus } from "@/lib/viral/creators"

/**
 * A saved video's job, for both tables that hold one: Research's
 * `viral_videos` (`saved-videos.ts` beside this file) and the editor's older
 * `video_viral_videos` (`src/server/video/viral/saved-videos.ts`). The two
 * tables have the same job columns, so one worker serves both and each side
 * passes only what is its own.
 *
 * The status is the job. A background worker claims a `waiting` row, downloads
 * the file, stores it in the library and takes a cover frame. A row that
 * wants no analysis stops there, at `downloaded`, and no AI runs. Otherwise
 * Gemini watches it. A video already downloaded is handed to Gemini as the
 * stored file rather than downloaded again. Closing the browser does nothing
 * to it, and a restart puts an interrupted row back to `waiting` rather than
 * leaving it stuck.
 *
 * Nothing here is ever started from a click, because a download is minutes and
 * a hundred megabytes. The one thing a click does is write the row.
 */

export const SAVED_VIDEO_ERRORS = {
  notFound: "SAVED_VIDEO_NOT_FOUND",
  notFailed: "SAVED_VIDEO_NOT_FAILED",
} as const

/**
 * How long one claim lasts before another tick may take the job over.
 *
 * It has to outlast the slowest honest run, not the typical one. Downloading
 * can take three minutes, Gemini can spend another ninety seconds just reading
 * a large file, and watching it takes longer again. A lease that runs out
 * mid-job is not a harmless retry: the next tick downloads the same video and
 * **pays for the breakdown a second time**, while the first worker's answer is
 * thrown away because its claim no longer matches. The claim is also pushed
 * forward at each step, so a slow job keeps its place rather than racing this
 * number.
 */
const JOB_LEASE_MS = 20 * 60 * 1000

export type SavedVideoDetail = {
  id: string
  status: SavedVideoStatus
  error: string | null
  title: string | null
  channelName: string | null
  durationSeconds: number | null
  views: number | null
  likes: number | null
  comments: number | null
  postedAt: string | null
  sourceUrl: string
  /** False while it was saved with Download alone and nobody pressed AI analyse. */
  wantsAnalysis: boolean
  /** Where the downloaded file plays from, once there is one. */
  playbackUrl: string | null
  breakdown: ViralBreakdown | null
}

type SavedVideoTable = typeof viralVideos | typeof videoViralVideos
type SavedVideoRow = SavedVideoTable["$inferSelect"]
type ClaimedVideo = SavedVideoRow & { leaseToken: string }

export function savedVideoJobs(
  table: SavedVideoTable,
  own: {
    /** The bucket folder its cover frames go in. */
    coverFolder: string
    /** Where a stored file plays from, or null when the file is gone. */
    playbackUrl: (mediaId: string) => Promise<string | null>
    /** Runs once the download is in the library. */
    onStored?: (savedVideoId: string, mediaId: string, thumbnailStoragePath: string | null) => Promise<void>
    /** Runs once the breakdown is written. */
    onBrokenDown?: (savedVideoId: string) => Promise<void>
  }
) {
  /** Puts a failed row back in the queue. Only a failed one can be retried. */
  async function retrySavedVideo(
    ownerId: string,
    id: string
  ): Promise<SavedVideoDetail> {
    const [row] = await db
      .update(table)
      .set({
        status: "waiting",
        error: null,
        leaseToken: null,
        leaseExpiresAt: null,
        updatedAt: now(),
      })
      .where(
        and(
          eq(table.id, id),
          eq(table.ownerId, ownerId),
          eq(table.status, "failed")
        )
      )
      .returning()
    if (!row) throw new Error(SAVED_VIDEO_ERRORS.notFailed)
    return detailFor(row)
  }

  async function loadSavedVideo(
    ownerId: string,
    id: string
  ): Promise<SavedVideoDetail> {
    const [row] = await db
      .select()
      .from(table)
      .where(
        and(eq(table.id, id), eq(table.ownerId, ownerId))
      )
    if (!row) throw new Error(SAVED_VIDEO_ERRORS.notFound)
    return detailFor(row)
  }

  /** One row as the screen reads it. Where its file plays from is its owner's to say. */
  async function detailFor(
    row: SavedVideoRow
  ): Promise<SavedVideoDetail> {
    const playbackUrl = row.mediaId ? await own.playbackUrl(row.mediaId) : null

    return {
      id: row.id,
      status: row.status as SavedVideoStatus,
      error: row.error,
      title: row.title,
      channelName: row.channelName,
      durationSeconds: row.durationSeconds,
      views: row.views,
      likes: row.likes,
      comments: row.comments,
      postedAt: row.postedAt?.toISOString() ?? null,
      sourceUrl: row.sourceUrl,
      wantsAnalysis: row.wantsAnalysis,
      playbackUrl,
      breakdown: readStoredBreakdown(row.breakdown),
    }
  }

  // ---------------------------------------------------------------------------
  // The worker.


  /**
   * One step per tick: claim a waiting video and take it all the way through, or
   * put back one whose worker went away mid-job.
   */
  async function viralVideoTick(): Promise<void> {
    await releaseAbandoned()
    const claimed = await claimWaiting()
    if (claimed) await runJob(claimed)
  }

  /**
   * A row left `downloading` or `analysing` by a restart has a lease nobody is
   * holding any more. Putting it back to `waiting` is what makes closing the
   * browser — or redeploying — harmless.
   */
  async function releaseAbandoned(): Promise<void> {
    const at = now()
    await db
      .update(table)
      .set({
        status: "waiting",
        leaseToken: null,
        leaseExpiresAt: null,
        updatedAt: at,
      })
      .where(
        and(
          inArray(table.status, ["downloading", "analysing"]),
          or(
            isNull(table.leaseExpiresAt),
            lt(table.leaseExpiresAt, at)
          )
        )
      )
  }

  async function claimWaiting(): Promise<ClaimedVideo | null> {
    const [waiting] = await db
      .select()
      .from(table)
      .where(eq(table.status, "waiting"))
      .orderBy(asc(table.createdAt))
      .limit(1)
    if (!waiting) return null

    const leaseToken = uuid()
    const at = now()
    const [claimed] = await db
      .update(table)
      .set({
        // A video already in the library is not downloaded again: AI analyse
        // on a downloaded video, and Try again on a breakdown that failed, go
        // straight to the breakdown.
        status: sql`case when ${table.mediaId} is null then 'downloading' else 'analysing' end`,
        leaseToken,
        leaseExpiresAt: new Date(at.getTime() + JOB_LEASE_MS),
        updatedAt: at,
      })
      .where(
        and(
          eq(table.id, waiting.id),
          // Only one tick can win this, so two servers never download the same
          // video twice.
          eq(table.status, "waiting")
        )
      )
      .returning()
    return claimed ? { ...claimed, leaseToken } : null
  }

  async function runJob(job: ClaimedVideo): Promise<void> {
    try {
      if (job.mediaId) {
        if (job.wantsAnalysis) await analyseStored(job, job.mediaId)
        else await settleDownloaded(job)
        return
      }
      const downloaded = await downloadViralVideo(job.sourceUrl)

      const asset = await saveGeneratedAsset({
        userId: job.ownerId,
        bytes: downloaded.bytes,
        mimeType: downloaded.mimeType,
        fileType: "video",
        name: downloaded.title ?? "Saved video",
      })

      const thumbnailStoragePath = await makeCover(
        job,
        downloaded.bytes,
        downloaded.mimeType
      )

      // Everything the download learned, written before the breakdown starts, so
      // a row that fails being watched still shows its numbers and its player.
      // The claim is pushed forward here too: downloading has already eaten part
      // of it, and the breakdown about to run is the expensive half.
      //
      // A row saved with Download alone stops here, at `downloaded`, with its
      // claim let go. `wants_analysis` is read in this same statement, so an AI
      // analyse pressed while the download ran is never missed.
      const movedAt = now()
      const [moved] = await db
        .update(table)
        .set({
          status: sql`case when ${table.wantsAnalysis} then 'analysing' else 'downloaded' end`,
          mediaId: asset.id,
          thumbnailStoragePath,
          title: downloaded.title,
          channelName: downloaded.channelName,
          channelId: downloaded.channelId,
          subscribers: downloaded.subscribers,
          durationSeconds: downloaded.durationSeconds,
          views: downloaded.views,
          likes: downloaded.likes,
          comments: downloaded.comments,
          postedAt: downloaded.postedAt,
          leaseToken: sql`case when ${table.wantsAnalysis} then ${table.leaseToken} else null end`,
          leaseExpiresAt: sql`case when ${table.wantsAnalysis} then ${new Date(movedAt.getTime() + JOB_LEASE_MS).toISOString()}::timestamptz else null end`,
          error: null,
          updatedAt: movedAt,
        })
        .where(
          and(
            eq(table.id, job.id),
            eq(table.leaseToken, job.leaseToken)
          )
        )
        .returning({
          id: table.id,
          status: table.status,
        })
      // Somebody else took the job over, or it was deleted while downloading.
      // The video file just stored belongs to nothing now, so it goes with it
      // rather than sitting in the bucket with no row pointing at it.
      //
      // The cover is deliberately left alone. Its name is built from the job's
      // id, so both workers write the very same object — deleting it here would
      // take the cover belonging to the worker that won.
      if (!moved) {
        await discardGeneratedAsset(asset)
        return
      }
      await own.onStored?.(job.id, asset.id, thumbnailStoragePath)
      if (moved.status === "downloaded") return

      await finishBreakdown(job, {
        bytes: downloaded.bytes,
        mimeType: downloaded.mimeType,
        durationSeconds: downloaded.durationSeconds,
      })
    } catch (error) {
      await failJob(job, error)
    }
  }

  /**
   * AI analyse on a video already in the library: Gemini is handed the stored
   * file, so nothing is downloaded a second time.
   */
  async function analyseStored(job: ClaimedVideo, mediaId: string): Promise<void> {
    const [media] = await db
      .select({
        storagePath: customShellMedia.storagePath,
        mimeType: customShellMedia.mimeType,
      })
      .from(customShellMedia)
      .where(eq(customShellMedia.id, mediaId))
    if (!media) throw new Error("The downloaded file is gone. Delete this video and save it again.")
    const object = await getFromR2(media.storagePath)
    const bytes = await object.Body?.transformToByteArray()
    if (!bytes?.byteLength) {
      throw new Error("The downloaded file could not be read from storage.")
    }
    await finishBreakdown(job, {
      bytes,
      mimeType: media.mimeType,
      durationSeconds: job.durationSeconds,
    })
  }

  /** A file already in the library with no AI wanted: nothing to do but say so. */
  async function settleDownloaded(job: ClaimedVideo): Promise<void> {
    await db
      .update(table)
      .set({
        status: "downloaded",
        error: null,
        leaseToken: null,
        leaseExpiresAt: null,
        updatedAt: now(),
      })
      .where(
        and(
          eq(table.id, job.id),
          eq(table.leaseToken, job.leaseToken)
        )
      )
  }

  /** Has Gemini watch the file and writes what it made of it onto the row. */
  async function finishBreakdown(
    job: ClaimedVideo,
    file: { bytes: Uint8Array; mimeType: string; durationSeconds: number | null }
  ): Promise<void> {
    const breakdown = await breakDownVideo({
      userId: job.ownerId,
      bytes: file.bytes,
      mimeType: file.mimeType,
      durationSeconds: file.durationSeconds,
      savedVideoId: job.id,
      viralProjectId: "viralProjectId" in job ? job.viralProjectId : null,
    })

    await db
      .update(table)
      .set({
        status: "ready",
        breakdown,
        error: null,
        leaseToken: null,
        leaseExpiresAt: null,
        updatedAt: now(),
      })
      .where(
        and(
          eq(table.id, job.id),
          eq(table.leaseToken, job.leaseToken)
        )
      )
    await own.onBrokenDown?.(job.id)
  }

  /**
   * A failure keeps its reason on the row and offers Try again. Never a row left
   * half-saved with no status: whatever went wrong, the row ends up `failed`
   * with a sentence somebody can act on.
   */
  async function failJob(job: ClaimedVideo, error: unknown): Promise<void> {
    const message =
      error instanceof Error && error.message
        ? error.message
        : "The video could not be saved."
    console.error("A saved video failed", job.id, error)
    await db
      .update(table)
      .set({
        status: "failed",
        error: message.slice(0, 500),
        leaseToken: null,
        leaseExpiresAt: null,
        updatedAt: now(),
      })
      .where(
        and(
          eq(table.id, job.id),
          eq(table.leaseToken, job.leaseToken)
        )
      )
  }

  /**
   * A still from one second in, for the feed and the panel. Best effort: a video
   * whose cover cannot be taken is still worth breaking down.
   */
  async function makeCover(
    job: ClaimedVideo,
    bytes: Uint8Array,
    mimeType: string
  ): Promise<string | null> {
    const workDir = await mkdtemp(join(tmpdir(), "viral-cover-"))
    try {
      const inputPath = join(workDir, "input")
      const outputPath = join(workDir, "cover.jpg")
      await writeFile(inputPath, bytes)
      await runFfmpeg(
        [
          "-ss",
          "1",
          "-i",
          inputPath,
          "-frames:v",
          "1",
          "-vf",
          "scale=640:640:force_original_aspect_ratio=decrease:force_divisible_by=2",
          outputPath,
        ],
        "The cover frame could not be made."
      )
      const cover = new Uint8Array(await readFile(outputPath))
      if (!cover.byteLength) return null

      const storagePath = `${own.coverFolder}/${job.ownerId}/${job.id}.jpg`
      await uploadToR2(storagePath, cover, "image/jpeg")
      return storagePath
    } catch (error) {
      console.error("A saved video's cover frame was not made", job.id, mimeType, error)
      return null
    } finally {
      await rm(workDir, { recursive: true, force: true }).catch(() => undefined)
    }
  }

  return { retrySavedVideo, loadSavedVideo, detailFor, viralVideoTick }
}
