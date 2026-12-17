import { and, desc, eq, inArray, isNull } from "drizzle-orm"

import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { videoCarousels, videoProjectVideos, videoRenderJobs } from "@/server/video/schema"

import { promoArchiveItems } from "./schema"

/**
 * Which video or carousel each posting copy belongs to, so a project's
 * Content shows one card per video and carousel, never its copies beside it
 * (`workspace/tasks/Content/09-one-list-no-archive.md`; Tyler, 16 Dec 2026:
 * "Fold it into the list"). A copy belongs to the video or carousel its
 * export was made from while that is in the copy's own project. A copy
 * moved in from another project, an upload, and one whose video or export
 * is gone belong to nothing and keep a card of their own.
 *
 * A copy also belongs only while it and its video are in the same place: both
 * out of the Bin, or both put in it at the same moment, which is how a video's
 * Delete takes its copies. A copy that went in the Bin alone shows in the Bin
 * as a card of its own, and one that is out while its video is in the Bin
 * keeps a card of its own on the list, so neither goes missing.
 *
 * The owner is written `video:<id>` or `carousel:<id>`, the same key a
 * draft's card uses.
 */
export async function ownersOf(
  rows: { id: string; projectId: string; videoExportId: string; deletedAt: Date | null }[],
  db: CustomShellDb = defaultDb
): Promise<Map<string, string>> {
  const owners = new Map<string, string>()
  const exportIds = [...new Set(rows.map((row) => row.videoExportId).filter(Boolean))]
  if (!exportIds.length) return owners
  const made = await db
    .select({
      exportId: videoRenderJobs.id,
      videoId: videoProjectVideos.id,
      videoProjectId: videoProjectVideos.projectId,
      videoDeletedAt: videoProjectVideos.deletedAt,
      carouselId: videoCarousels.id,
      carouselProjectId: videoCarousels.carouselProjectId,
      carouselDeletedAt: videoCarousels.deletedAt,
    })
    .from(videoRenderJobs)
    .leftJoin(videoProjectVideos, eq(videoProjectVideos.id, videoRenderJobs.videoId))
    .leftJoin(videoCarousels, eq(videoCarousels.id, videoRenderJobs.carouselId))
    .where(inArray(videoRenderJobs.id, exportIds))
  const byExport = new Map(made.map((row) => [row.exportId, row]))
  const together = (copy: Date | null, owner: Date | null) => (copy?.getTime() ?? null) === (owner?.getTime() ?? null)
  for (const row of rows) {
    const from = byExport.get(row.videoExportId)
    if (from?.videoId && from.videoProjectId === row.projectId && together(row.deletedAt, from.videoDeletedAt)) owners.set(row.id, `video:${from.videoId}`)
    else if (from?.carouselId && from.carouselProjectId === row.projectId && together(row.deletedAt, from.carouselDeletedAt))
      owners.set(row.id, `carousel:${from.carouselId}`)
  }
  return owners
}

/**
 * Every posting copy of one video or carousel that is out of the Bin, newest
 * first: the Wide and Tall a card's panel switches between, and whose posts
 * it lists together. With `binnedAt`, the copies that went in the Bin with it
 * at that moment instead, for Put back and Delete for good.
 */
export async function copiesOfOwner(userId: string, projectId: string, owner: string, db: CustomShellDb = defaultDb, binnedAt: Date | null = null) {
  const [kind, id] = owner.split(":")
  const exportColumn = kind === "carousel" ? videoRenderJobs.carouselId : videoRenderJobs.videoId
  const rows = await db
    .select({
      id: promoArchiveItems.id,
      projectId: promoArchiveItems.projectId,
      videoExportId: promoArchiveItems.videoExportId,
      deletedAt: promoArchiveItems.deletedAt,
      aspect: promoArchiveItems.aspect,
    })
    .from(promoArchiveItems)
    .innerJoin(videoRenderJobs, eq(videoRenderJobs.id, promoArchiveItems.videoExportId))
    .where(
      and(
        eq(promoArchiveItems.userId, userId),
        eq(promoArchiveItems.projectId, projectId),
        binnedAt ? eq(promoArchiveItems.deletedAt, binnedAt) : isNull(promoArchiveItems.deletedAt),
        eq(exportColumn, id)
      )
    )
    .orderBy(desc(promoArchiveItems.createdAt))
  const owners = await ownersOf(rows, db)
  return rows.filter((row) => owners.get(row.id) === owner)
}
