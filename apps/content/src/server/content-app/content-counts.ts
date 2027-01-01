import { and, count, eq, inArray, isNull, sql } from "drizzle-orm"

import { promoArchiveItems } from "@/server/archive/schema"
import { ownersOf } from "@/server/archive/owners"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { videoCarousels, videoProjectVideos, videoThumbnails } from "@/server/video/schema"

import { carouselStatusSql, itemPostedSql, videoStatusSql } from "./draft-status"

/**
 * How many cards a project's Content shows under Draft, Exported and Uploaded
 * (`workspace/docs/content-status.md`), for the numbers on the project's panel,
 * which open that list. They are counted as the list draws them
 * (`components/archive/archive-items-panel.tsx`):
 *
 * - one card per video and per carousel, under its status, the hidden ones left out;
 * - a thumbnail made for no video, which is always a Draft;
 * - an upload, and a copy whose video or carousel has no card here.
 */
export async function contentCounts(
  userId: string,
  projectId: string,
  db: CustomShellDb = defaultDb
): Promise<{ draftCount: number; exportCount: number; uploadCount: number }> {
  const [videos, carousels, [thumbnails], items] = await Promise.all([
    db
      .select({ id: videoProjectVideos.id, status: videoStatusSql() })
      .from(videoProjectVideos)
      .where(and(eq(videoProjectVideos.userId, userId), eq(videoProjectVideos.projectId, projectId), isNull(videoProjectVideos.archivedAt), isNull(videoProjectVideos.deletedAt))),
    db
      .select({ id: videoCarousels.id, status: carouselStatusSql() })
      .from(videoCarousels)
      .where(and(eq(videoCarousels.userId, userId), eq(videoCarousels.carouselProjectId, projectId), isNull(videoCarousels.archivedAt), isNull(videoCarousels.deletedAt))),
    db
      .select({ n: count() })
      .from(videoThumbnails)
      .where(and(eq(videoThumbnails.userId, userId), eq(videoThumbnails.projectId, projectId), isNull(videoThumbnails.videoId))),
    db
      .select({
        id: promoArchiveItems.id,
        projectId: promoArchiveItems.projectId,
        videoExportId: promoArchiveItems.videoExportId,
        deletedAt: promoArchiveItems.deletedAt,
        source: promoArchiveItems.source,
      })
      .from(promoArchiveItems)
      .where(and(eq(promoArchiveItems.userId, userId), eq(promoArchiveItems.projectId, projectId), isNull(promoArchiveItems.deletedAt))),
  ])
  const listed = new Set([...videos.map(({ id }) => `video:${id}`), ...carousels.map(({ id }) => `carousel:${id}`)])
  const [owners, posted] = await Promise.all([ownersOf(items, db), postedItems(items.map(({ id }) => id), db)])
  // The copies of one hidden video show as one card.
  const drawn = new Set<string>()
  const loose = items.filter(({ id }) => {
    const owner = owners.get(id)
    if (!owner) return true
    if (listed.has(owner) || drawn.has(owner)) return false
    drawn.add(owner)
    return true
  })
  const waiting = loose.filter(({ id }) => !posted.has(id))
  const pieces = [...videos, ...carousels]
  return {
    draftCount: pieces.filter(({ status }) => status === "draft").length + (thumbnails?.n ?? 0),
    exportCount: pieces.filter(({ status }) => status === "exported").length + waiting.filter(({ source }) => source !== "upload").length,
    uploadCount: waiting.filter(({ source }) => source === "upload").length,
  }
}

/** Which of these files have a post that went out, on any network. */
async function postedItems(ids: string[], db: CustomShellDb): Promise<Set<string>> {
  if (!ids.length) return new Set()
  const rows = await db
    .select({ id: promoArchiveItems.id })
    .from(promoArchiveItems)
    .where(and(inArray(promoArchiveItems.id, ids), sql`(${itemPostedSql('"promo_archive_items"."id"')})`))
  return new Set(rows.map(({ id }) => id))
}
