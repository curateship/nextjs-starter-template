import { and, desc, eq, ne } from "drizzle-orm"

import { promoArchiveItems } from "@/server/archive/schema"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { videoProjectVideos, videoRenderJobs } from "@/server/video/schema"
import { promoYoutubePosts } from "./schema"

/**
 * The two things a browser upload sets in YouTube Studio after the words
 * (Features/08 Parts 4 and 7): a Short's Related video, pointing to the long
 * video it was cut from (`youtube/youtube-module.md`), and a long video's end
 * screen (`youtube/end-screen.md`). Neither can fail an upload: each one that
 * was not set leaves a note on the upload's row saying why.
 */

/** Said on the row when a phone uploaded, because the YouTube app sets neither. */
export const PHONE_UPLOAD_NOTE = "phone upload"
/** Said when the channel's browser answered without the field: it runs an upload routine from before these. */
export const OLD_ROUTINE_NOTE = "the channel's browser runs an older upload routine. It sets this once its browser is rebuilt"

/** The long video a Short was cut from, and its upload on this channel, for New post's "Points to". */
export type ShortsLongVideo = {
  /** The long video's name in Content, or null when the Short was not made from one. */
  longVideo: string | null
  /** Its newest upload on this channel, or null when it has not gone up there. */
  post: { url: string; title: string } | null
}

/**
 * Follows a Short's Archive item back to the long video it was cut from:
 * the item's export, that export's video, the video's `short_of`, then the
 * long video's own exports, their Archive items, and this channel's posted
 * upload of any of them.
 */
export async function shortsLongVideo(
  userId: string,
  accountId: string,
  archiveItemId: string | null,
  db: CustomShellDb = defaultDb
): Promise<ShortsLongVideo> {
  const none: ShortsLongVideo = { longVideo: null, post: null }
  if (!archiveItemId) return none
  const [item] = await db
    .select({ exportId: promoArchiveItems.videoExportId })
    .from(promoArchiveItems)
    .where(and(eq(promoArchiveItems.id, archiveItemId), eq(promoArchiveItems.userId, userId)))
    .limit(1)
  if (!item?.exportId) return none
  const [short] = await db
    .select({ longId: videoProjectVideos.shortOf })
    .from(videoRenderJobs)
    .innerJoin(videoProjectVideos, eq(videoProjectVideos.id, videoRenderJobs.videoId))
    .where(and(eq(videoRenderJobs.id, item.exportId), eq(videoRenderJobs.userId, userId)))
    .limit(1)
  if (!short?.longId) return none
  const [long] = await db
    .select({ id: videoProjectVideos.id, name: videoProjectVideos.name })
    .from(videoProjectVideos)
    .where(and(eq(videoProjectVideos.id, short.longId), eq(videoProjectVideos.userId, userId)))
    .limit(1)
  if (!long) return none
  const [post] = await db
    .select({ url: promoYoutubePosts.postUrl, title: promoYoutubePosts.title })
    .from(promoYoutubePosts)
    .innerJoin(promoArchiveItems, eq(promoArchiveItems.id, promoYoutubePosts.archiveItemId))
    .innerJoin(videoRenderJobs, eq(videoRenderJobs.id, promoArchiveItems.videoExportId))
    .where(
      and(
        eq(promoYoutubePosts.userId, userId),
        eq(promoYoutubePosts.accountId, accountId),
        eq(promoYoutubePosts.status, "posted"),
        ne(promoYoutubePosts.postUrl, ""),
        eq(videoRenderJobs.videoId, long.id)
      )
    )
    .orderBy(desc(promoYoutubePosts.postedAt))
    .limit(1)
  return { longVideo: long.name, post: post ?? null }
}

/**
 * Whether `url` is a long video this channel has posted, the only kind a
 * Short may point to. Checked when Post is pressed, so a link typed or kept
 * from another channel is refused before anything is queued.
 */
export async function isChannelsLongVideo(userId: string, accountId: string, url: string, db: CustomShellDb = defaultDb) {
  const [row] = await db
    .select({ id: promoYoutubePosts.id })
    .from(promoYoutubePosts)
    .where(
      and(
        eq(promoYoutubePosts.userId, userId),
        eq(promoYoutubePosts.accountId, accountId),
        eq(promoYoutubePosts.status, "posted"),
        eq(promoYoutubePosts.isShort, false),
        eq(promoYoutubePosts.postUrl, url)
      )
    )
    .limit(1)
  return Boolean(row)
}

/** The title a posted video of this channel went up with, which Studio's video list shows; "" when it is not there. */
export async function channelVideoTitle(userId: string, accountId: string, url: string, db: CustomShellDb = defaultDb) {
  const [row] = await db
    .select({ title: promoYoutubePosts.title })
    .from(promoYoutubePosts)
    .where(and(eq(promoYoutubePosts.userId, userId), eq(promoYoutubePosts.accountId, accountId), eq(promoYoutubePosts.postUrl, url)))
    .orderBy(desc(promoYoutubePosts.postedAt))
    .limit(1)
  return row?.title ?? ""
}

/**
 * Why one of the two was not set, for the row, or "" when it was set or was
 * never asked for. `answer` is the routine's: true set, false not set with
 * Studio's words in `note`, null when the routine said nothing of it.
 */
export function extraNote(asked: boolean, phone: boolean, answer: { set: boolean | null; note: string }): string {
  if (!asked) return ""
  if (phone) return PHONE_UPLOAD_NOTE
  if (answer.set === true) return ""
  if (answer.set !== false) return OLD_ROUTINE_NOTE
  return answer.note.trim().slice(0, 500) || "YouTube Studio did not take it"
}
