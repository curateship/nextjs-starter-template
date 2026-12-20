import { and, eq, inArray, isNotNull, ne } from "drizzle-orm"

import { requireCanonicalTimeline } from "@/lib/video/timeline-schema"
import { now } from "@/server/auth/security"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { deleteFromR2 } from "@/server/media/storage"
import { customShellMedia } from "@/server/schema"
import { videoMediaProxies, videoMediaSteadyCopies, videoProjectMedia } from "@/server/video/schema"
import { timelineVideoIds } from "@/server/video/space-press"

/**
 * Files that lost their originals to Free up space before it was removed on
 * 19 Dec 2026 (`free-up-space.md`): which ones they are, for the Export
 * window's Best and 4K rows, the queue that refuses them, the Video card's
 * Size line and the clips' footage, and how one gets its original back.
 */

/** Those of `mediaIds` whose originals were deleted. */
export async function freedMediaIds(mediaIds: string[], db: CustomShellDb = defaultDb): Promise<Set<string>> {
  if (!mediaIds.length) return new Set()
  const rows = await db
    .select({ id: videoMediaProxies.mediaId })
    .from(videoMediaProxies)
    .where(and(inArray(videoMediaProxies.mediaId, mediaIds), isNotNull(videoMediaProxies.originalRemovedAt)))
  return new Set(rows.map((row) => row.id))
}

/** Whether any video file on this timeline lost its original. */
export async function timelineOriginalsDeleted(timeline: unknown, db: CustomShellDb = defaultDb) {
  return (await freedMediaIds(timelineVideoIds(requireCanonicalTimeline(timeline)), db)).size > 0
}

/**
 * Putting an original back: a file dropped into a project's Media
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
        isNotNull(videoMediaProxies.originalRemovedAt)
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
