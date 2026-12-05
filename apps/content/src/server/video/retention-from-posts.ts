import { and, asc, eq, gt, isNotNull, isNull, lt, ne, or, sql } from "drizzle-orm"

import { RENDER_NOT_FOUND_MESSAGE } from "@/lib/video/render"
import {
  DAILY_FOR_DAYS,
  EXPORT_NOT_POSTABLE_MESSAGE,
  notYourVideoMessage,
  readYoutubeVideoId,
  YOUTUBE_LINK_INVALID_MESSAGE,
  YOUTUBE_VIDEO_NOT_FOUND_MESSAGE,
} from "@/lib/video/retention"
import { promoArchiveItems } from "@/server/archive/schema"
import { now } from "@/server/auth/security"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { promoYoutubePosts } from "@/server/social/youtube/schema"
import { backgroundReadsEnabled } from "@/server/viral/watch-switch"
import { videoExportYoutube } from "@/server/video/schema"
import { youtubeAccess } from "@/server/video/youtube-oauth"
import { keepYoutubeLink, readFigures, requirePostableExport } from "@/server/video/youtube-retention"

/**
 * Retention fills itself in (`workspace/docs/retention-curve.md`, "From the
 * app's own posts"; Features task Part 4).
 *
 * A video the app posted to YouTube came from an Archive item, and the item
 * from a video export. When the video is on the connected channel, the export
 * gets its YouTube link as if it had been pasted, and its curve is read again
 * every day for the 30 days after it went up, then every week. A video on
 * another channel is left alone: it still takes a pasted link.
 *
 * Off unless `VIRAL_WATCH_ENABLED=1`, as every read the app starts on its own.
 */

const HOUR_MS = 3_600_000
const DAY_MS = 24 * HOUR_MS
/** A little under a day and a week, so a pass that runs a few minutes late still reads. */
const DAILY_GAP_MS = 20 * HOUR_MS
const WEEKLY_GAP_MS = 6.5 * DAY_MS
/** How many posts are linked, and how many curves read, in one pass. */
const LINKS_A_PASS = 10
const READS_A_PASS = 20

/** The answers that settle a post for good: it is not this channel's, or has no export to show the curve on. */
const SETTLED = new Set([RENDER_NOT_FOUND_MESSAGE, EXPORT_NOT_POSTABLE_MESSAGE, YOUTUBE_VIDEO_NOT_FOUND_MESSAGE, YOUTUBE_LINK_INVALID_MESSAGE])

function settles(error: unknown, channelTitle: string): boolean {
  const message = error instanceof Error ? error.message : ""
  return SETTLED.has(message) || message === notYourVideoMessage(channelTitle)
}

export type RetentionPass = { linked: number; settled: number; read: number }

export async function retentionFromPostsTick(at: Date = now(), db: CustomShellDb = defaultDb, fetchFn: typeof fetch = fetch): Promise<RetentionPass> {
  if (!backgroundReadsEnabled()) return { linked: 0, settled: 0, read: 0 }
  return readRetentionFromPosts(at, db, fetchFn)
}

/** One pass, whatever the switch says: link the new posts, then read the curves that are due. */
export async function readRetentionFromPosts(at: Date, db: CustomShellDb, fetchFn: typeof fetch): Promise<RetentionPass> {
  const pass: RetentionPass = { linked: 0, settled: 0, read: 0 }
  // With no channel connected there is nothing to check a video against, and nothing is marked tried.
  const access = await youtubeAccess(db, fetchFn).catch(() => null)
  if (!access) return pass

  const waiting = await db
    .select({ postId: promoYoutubePosts.id, userId: promoYoutubePosts.userId, postUrl: promoYoutubePosts.postUrl, exportId: promoArchiveItems.videoExportId })
    .from(promoYoutubePosts)
    .innerJoin(promoArchiveItems, eq(promoArchiveItems.id, promoYoutubePosts.archiveItemId))
    .leftJoin(videoExportYoutube, eq(videoExportYoutube.exportId, promoArchiveItems.videoExportId))
    .where(
      and(
        eq(promoYoutubePosts.status, "posted"),
        ne(promoYoutubePosts.postUrl, ""),
        isNull(promoYoutubePosts.retentionTriedAt),
        ne(promoArchiveItems.videoExportId, ""),
        // A link already on the export, pasted or filled in, is kept as it is.
        isNull(videoExportYoutube.exportId)
      )
    )
    .orderBy(asc(promoYoutubePosts.postedAt))
    .limit(LINKS_A_PASS)

  for (const post of waiting) {
    const tried = () => db.update(promoYoutubePosts).set({ retentionTriedAt: at }).where(eq(promoYoutubePosts.id, post.postId))
    let publishedAt: Date
    try {
      const job = await requirePostableExport(post.userId, post.exportId, db)
      const videoId = readYoutubeVideoId(post.postUrl)
      publishedAt = await keepYoutubeLink({ job, videoId, ...access, fromPostId: post.postId, database: db, fetchFn })
    } catch (error) {
      if (!settles(error, access.connection.channelTitle)) {
        // YouTube or Google did not answer: the post waits for the next pass untouched.
        console.warn(`[content] retention link for YouTube post ${post.postId} waits: ${error instanceof Error ? error.message : error}`)
        break
      }
      await tried()
      pass.settled += 1
      continue
    }
    await tried()
    pass.linked += 1
    // The link is kept even when the figures do not come yet; the reading below tries again.
    await readFigures(post.exportId, readYoutubeVideoId(post.postUrl), publishedAt, access.accessToken, db, fetchFn)
      .then(() => (pass.read += 1))
      .catch(() => undefined)
  }

  const dailyFrom = new Date(at.getTime() - DAILY_FOR_DAYS * DAY_MS)
  const due = await db
    .select({ exportId: videoExportYoutube.exportId, videoId: videoExportYoutube.youtubeVideoId, publishedAt: videoExportYoutube.publishedAt })
    .from(videoExportYoutube)
    .where(
      and(
        isNotNull(videoExportYoutube.fromPostId),
        eq(videoExportYoutube.channelId, access.connection.channelId),
        or(
          isNull(videoExportYoutube.readAt),
          and(gt(videoExportYoutube.publishedAt, dailyFrom), lt(videoExportYoutube.readAt, new Date(at.getTime() - DAILY_GAP_MS))),
          lt(videoExportYoutube.readAt, new Date(at.getTime() - WEEKLY_GAP_MS))
        )
      )
    )
    .orderBy(sql`${videoExportYoutube.readAt} asc nulls first`)
    .limit(READS_A_PASS)
  for (const row of due) {
    try {
      await readFigures(row.exportId, row.videoId, row.publishedAt, access.accessToken, db, fetchFn)
      pass.read += 1
    } catch (error) {
      console.warn(`[content] retention read for export ${row.exportId} waits: ${error instanceof Error ? error.message : error}`)
      break
    }
  }
  return pass
}
