import { and, desc, eq, isNull, ne, type SQL } from "drizzle-orm"

import { promoArchiveItems } from "@/server/archive/schema"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { promoProjects } from "@/server/social/schema"
import { videoCarousels, videoProjectVideos, videoPromoSends, videoRenderJobs } from "@/server/video/schema"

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
  const earlier = await earlierItemId(userId, project.id, eq(videoRenderJobs.carouselId, carouselId), database)
  const { startPromoSends } = await import("@/server/video/promo-sends")
  await startPromoSends(
    {
      userId,
      exportIds: [exportId],
      promoProjects: [project],
      pdf,
      slideshow,
      replace: earlier ? { [`export:${exportId}:${project.id}`]: earlier } : undefined,
    },
    { db: database }
  )
}

/**
 * A finished video export goes into its project's Archive by itself, as a
 * carousel's does (Features/08 Part 2; Tyler, 9 Dec 2026, picked "Video
 * exports land in the Archive"). The render worker calls this once the
 * export is marked ready.
 *
 * - **One item per video and shape.** The video's earlier item of the same
 *   shape, while it is still out of the Bin, is replaced, so ten exports of
 *   one video leave one item, and a tall and a wide export of it leave two.
 *   Its drafts and posted marks stay.
 * - **Its own copy,** through Add to project's own send, so a copy that does
 *   not arrive rings the bell with why.
 * - **No project, no Archive.** A video in the person's No project has no
 *   `promo_projects` row, so it is skipped, as is a project deleted since.
 * - **A part is skipped.** An export of a part of the video, made before
 *   parts were removed on 3 Dec 2026 and tried again since, would otherwise
 *   replace the whole video's item (big-files.md).
 * - **Never fails the export.** The caller catches and logs whatever happens.
 */
export async function addVideoExportToArchive({
  userId,
  exportId,
  database = defaultDb,
}: {
  userId: string
  exportId: string
  database?: CustomShellDb
}) {
  const [found] = await database
    .select({ id: promoProjects.id, name: promoProjects.name, videoId: videoRenderJobs.videoId, aspect: videoRenderJobs.aspect })
    .from(videoRenderJobs)
    .innerJoin(videoProjectVideos, eq(videoProjectVideos.id, videoRenderJobs.videoId))
    .innerJoin(promoProjects, eq(promoProjects.id, videoProjectVideos.projectId))
    .where(
      and(
        eq(videoRenderJobs.id, exportId),
        eq(videoRenderJobs.userId, userId),
        eq(videoRenderJobs.kind, "video"),
        eq(videoRenderJobs.status, "ready"),
        isNull(videoRenderJobs.rangeStartMs),
        eq(promoProjects.userId, userId)
      )
    )
    .limit(1)
  if (!found?.videoId) return
  const project = { id: found.id, name: found.name }
  const earlier = await earlierItemId(
    userId,
    project.id,
    and(eq(videoRenderJobs.videoId, found.videoId), eq(videoRenderJobs.aspect, found.aspect), ne(videoRenderJobs.id, exportId)),
    database
  )
  const { startPromoSends } = await import("@/server/video/promo-sends")
  await startPromoSends(
    {
      userId,
      exportIds: [exportId],
      promoProjects: [project],
      replace: earlier ? { [`export:${exportId}:${project.id}`]: earlier } : undefined,
    },
    { db: database }
  )
}

/**
 * The Archive item an earlier export of the same thing was sent to, while it
 * is still out of the Bin, for the new export to replace.
 */
async function earlierItemId(userId: string, projectId: string, sameThing: SQL | undefined, database: CustomShellDb) {
  const [earlier] = await database
    .select({ itemId: videoPromoSends.promoItemId })
    .from(videoPromoSends)
    .innerJoin(videoRenderJobs, eq(videoRenderJobs.id, videoPromoSends.exportId))
    .innerJoin(promoArchiveItems, eq(promoArchiveItems.id, videoPromoSends.promoItemId))
    .where(
      and(
        eq(videoPromoSends.userId, userId),
        eq(videoPromoSends.promoProjectId, projectId),
        eq(videoPromoSends.status, "sent"),
        ne(videoPromoSends.promoItemId, ""),
        sameThing,
        isNull(promoArchiveItems.deletedAt)
      )
    )
    .orderBy(desc(videoPromoSends.createdAt))
    .limit(1)
  return earlier?.itemId ?? null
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
