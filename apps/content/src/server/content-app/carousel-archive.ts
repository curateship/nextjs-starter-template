import { and, desc, eq, isNull, ne } from "drizzle-orm"

import { promoArchiveItems } from "@/server/archive/schema"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { promoProjects } from "@/server/social/schema"
import { videoCarousels, videoPromoSends, videoRenderJobs } from "@/server/video/schema"

/**
 * A finished carousel export goes into its project's Archive by itself
 * (`workspace/docs/archive.md`; Tyler, 27 Nov 2026: "Carousel lands in
 * Archive"). The carousel is already in the project, so nothing is asked.
 *
 * - **One item per carousel.** The carousel's earlier item, while it is still
 *   in the Archive and out of the Bin, is replaced by the new export, as Add
 *   to project's "Replace the one in the archive" does: its drafts and posted
 *   marks stay, and posts already made keep the old slides.
 * - **Its own copy.** The Archive keeps a copy of its own, as every Add to
 *   project does (Tyler, 4 Nov 2026: "Own copy").
 * - **The PDF** goes with it when the export was the PDF for LinkedIn, and a
 *   slideshow video, a slide every 3 seconds with the sound picked or none,
 *   when the Export window's box for it was ticked; it is kept together with
 *   the carousel, as Add to project's slideshow always was.
 *
 * It goes through Add to project's own send (`startPromoSends`), so a send
 * that does not arrive rings the bell with why. It never fails the export:
 * the download goes ahead either way.
 */
export async function addCarouselExportToArchive({
  userId,
  exportId,
  carouselId,
  pdf,
  slideshow = null,
  database = defaultDb,
}: {
  userId: string
  exportId: string
  carouselId: string
  pdf: boolean
  slideshow?: { soundId: string | null } | null
  database?: CustomShellDb
}) {
  const [project] = await database
    .select({ id: promoProjects.id, name: promoProjects.name })
    .from(videoCarousels)
    .innerJoin(promoProjects, eq(promoProjects.id, videoCarousels.carouselProjectId))
    .where(and(eq(videoCarousels.id, carouselId), eq(videoCarousels.userId, userId), eq(promoProjects.userId, userId)))
    .limit(1)
  if (!project) return
  const [earlier] = await database
    .select({ itemId: videoPromoSends.promoItemId })
    .from(videoPromoSends)
    .innerJoin(videoRenderJobs, eq(videoRenderJobs.id, videoPromoSends.exportId))
    .innerJoin(promoArchiveItems, eq(promoArchiveItems.id, videoPromoSends.promoItemId))
    .where(
      and(
        eq(videoPromoSends.userId, userId),
        eq(videoPromoSends.promoProjectId, project.id),
        eq(videoPromoSends.status, "sent"),
        ne(videoPromoSends.promoItemId, ""),
        eq(videoRenderJobs.carouselId, carouselId),
        isNull(promoArchiveItems.deletedAt)
      )
    )
    .orderBy(desc(videoPromoSends.createdAt))
    .limit(1)
  const { startPromoSends } = await import("@/server/video/promo-sends")
  await startPromoSends(
    {
      userId,
      exportIds: [exportId],
      promoProjects: [project],
      pdf,
      slideshow,
      replace: earlier ? { [`export:${exportId}:${project.id}`]: earlier.itemId } : undefined,
    },
    { db: database }
  )
}

/**
 * Deletes a carousel's kept exports, ZIP, PDF and cover, when its Archive
 * item is deleted for good (Tyler, 28 Nov 2026: "Delete for good"). Each new
 * export of a carousel replaces the same Archive item, so the item stands for
 * every export the carousel has had, and they all go. The Archive item keeps
 * copies of its own, so no other item loses a file; a carousel still in the
 * editor keeps its slides and can be exported again.
 *
 * Answers false when a file would not leave storage, so the item stays in the
 * Bin to try again, as the item's own files do. An item that came from no
 * carousel export answers true at once.
 */
export async function deleteCarouselExportsOfItem(userId: string, videoExportId: string, database: CustomShellDb = defaultDb): Promise<boolean> {
  if (!videoExportId) return true
  const [kept] = await database
    .select({ carouselId: videoRenderJobs.carouselId })
    .from(videoRenderJobs)
    .where(and(eq(videoRenderJobs.id, videoExportId), eq(videoRenderJobs.userId, userId), eq(videoRenderJobs.kind, "carousel")))
    .limit(1)
  if (!kept?.carouselId) return true
  const exports = await database
    .select({ id: videoRenderJobs.id })
    .from(videoRenderJobs)
    .where(and(eq(videoRenderJobs.userId, userId), eq(videoRenderJobs.kind, "carousel"), eq(videoRenderJobs.carouselId, kept.carouselId)))
  const { deleteOwnedExports } = await import("@/server/video/exports")
  const { failed_ids } = await deleteOwnedExports(userId, exports.map((row) => row.id), database, "carousel")
  return failed_ids.length === 0
}
