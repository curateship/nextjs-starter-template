import { and, count, desc, eq, inArray, isNotNull, lt, sql } from "drizzle-orm"

import { BIN_DAYS } from "@/lib/archive/items"
import { copiesOfOwner } from "@/server/archive/owners"
import { promoArchiveItems } from "@/server/archive/schema"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { getPublicMediaUrl } from "@/server/media/storage"
import { videoCarousels, videoProjectVideos, videoRenderJobs } from "@/server/video/schema"

/**
 * A finished video or carousel in its project's Bin
 * (`workspace/tasks/Content/09-one-list-no-archive.md`, Part 5; Tyler,
 * 16 Dec 2026: "Bin for 30 days"). Delete on its card puts it there with its
 * posting copies, without asking; its exports stay where they are. Put back
 * returns the video and the copies that went with it. Thirty days later the
 * daily pass deletes it for good, files included, as Delete on a draft does
 * at once.
 */

export type BinOwner = { kind: "video" | "carousel"; id: string }

export type BinnedThing = BinOwner & { name: string; deletedAt: string; pictureUrl: string }

const NOT_THERE = "That video is not there any more."

/** The video or carousel, this person's, with its project and when it went in the Bin. */
async function ownedThing(userId: string, owner: BinOwner, db: CustomShellDb) {
  if (owner.kind === "carousel") {
    const [row] = await db
      .select({ projectId: videoCarousels.carouselProjectId, deletedAt: videoCarousels.deletedAt })
      .from(videoCarousels)
      .where(and(eq(videoCarousels.id, owner.id), eq(videoCarousels.userId, userId)))
      .limit(1)
    if (!row?.projectId) throw new Error(NOT_THERE)
    return { projectId: row.projectId, deletedAt: row.deletedAt }
  }
  const [row] = await db
    .select({ projectId: videoProjectVideos.projectId, deletedAt: videoProjectVideos.deletedAt })
    .from(videoProjectVideos)
    .where(and(eq(videoProjectVideos.id, owner.id), eq(videoProjectVideos.userId, userId)))
    .limit(1)
  if (!row) throw new Error(NOT_THERE)
  return row
}

async function setDeletedAt(owner: BinOwner, at: Date | null, db: CustomShellDb) {
  if (owner.kind === "carousel") await db.update(videoCarousels).set({ deletedAt: at, pinnedAt: null }).where(eq(videoCarousels.id, owner.id))
  else await db.update(videoProjectVideos).set({ deletedAt: at, pinnedAt: null }).where(eq(videoProjectVideos.id, owner.id))
}

/** Puts videos and carousels in their projects' Bins with their posting copies. One already there is left as it is. */
export async function binThings(userId: string, owners: BinOwner[], db: CustomShellDb = defaultDb, now = new Date()) {
  let binned = 0
  for (const owner of owners) {
    const thing = await ownedThing(userId, owner, db)
    if (thing.deletedAt) continue
    const copies = await copiesOfOwner(userId, thing.projectId, `${owner.kind}:${owner.id}`, db)
    await db.transaction(async (tx) => {
      await setDeletedAt(owner, now, tx)
      // The same moment on its copies, so Put back knows which went with it.
      if (copies.length) {
        await tx
          .update(promoArchiveItems)
          .set({ deletedAt: now, pinnedAt: null, updatedAt: now })
          .where(inArray(promoArchiveItems.id, copies.map((copy) => copy.id)))
      }
    })
    binned += 1
  }
  return { binned }
}

/** The copies that went in the Bin with this video or carousel, at the same moment; never another's binned beside it. */
function copiesBinnedWith(userId: string, projectId: string, owner: BinOwner, deletedAt: Date, db: CustomShellDb) {
  return copiesOfOwner(userId, projectId, `${owner.kind}:${owner.id}`, db, deletedAt).then((rows) => rows.map((row) => row.id))
}

/** Put back: the video or carousel and the copies that went with it. */
export async function putBackThing(userId: string, owner: BinOwner, db: CustomShellDb = defaultDb, now = new Date()) {
  const thing = await ownedThing(userId, owner, db)
  if (!thing.deletedAt) return
  const copies = await copiesBinnedWith(userId, thing.projectId, owner, thing.deletedAt, db)
  await db.transaction(async (tx) => {
    await setDeletedAt(owner, null, tx)
    if (copies.length) await tx.update(promoArchiveItems).set({ deletedAt: null, updatedAt: now }).where(inArray(promoArchiveItems.id, copies))
  })
}

/**
 * Deletes a binned video or carousel for good, as Delete on a draft does:
 * its exports and their files with it. Its copies go after it, through the
 * Bin's own way out, so a file a copy alone held goes too. A carousel's
 * exports go before the carousel, since deleting it unlinks them from it.
 */
export async function deleteThingForGood(userId: string, owner: BinOwner, db: CustomShellDb = defaultDb) {
  const thing = await ownedThing(userId, owner, db)
  if (!thing.deletedAt) throw new Error("Move it to the Bin first.")
  const copies = await copiesBinnedWith(userId, thing.projectId, owner, thing.deletedAt, db)
  if (owner.kind === "carousel") {
    const exports = await db
      .select({ id: videoRenderJobs.id })
      .from(videoRenderJobs)
      .where(and(eq(videoRenderJobs.userId, userId), eq(videoRenderJobs.kind, "carousel"), eq(videoRenderJobs.carouselId, owner.id)))
    const { deleteOwnedExports } = await import("@/server/video/exports")
    const { failed_ids } = await deleteOwnedExports(userId, exports.map((row) => row.id), db, "carousel")
    if (failed_ids.length) throw new Error("The file could not be deleted from storage. Try again in a minute.")
    const { deleteOwnedCarousels } = await import("@/server/video/carousels")
    await deleteOwnedCarousels(userId, [owner.id], db)
  } else {
    const { deleteVideos } = await import("@/server/video/project-videos")
    const result = await deleteVideos(userId, [owner.id], db)
    if (result.failed_ids.length) throw new Error("The file could not be deleted from storage. Try again in a minute.")
  }
  const { deleteBinnedItems } = await import("@/server/archive/items")
  await deleteBinnedItems(copies, db)
}

/** One project's binned videos and carousels, newest in the Bin first, for the Bin tab. */
export async function listBinnedThings(userId: string, projectId: string, db: CustomShellDb = defaultDb): Promise<BinnedThing[]> {
  const [videos, carousels] = await Promise.all([
    db
      .select({
        id: videoProjectVideos.id,
        name: videoProjectVideos.name,
        deletedAt: videoProjectVideos.deletedAt,
        // Its newest export's picture, as its card showed.
        thumbnailPath: sql<string | null>`(select ${videoRenderJobs.thumbnailStoragePath} from ${videoRenderJobs} where ${videoRenderJobs.videoId} = ${videoProjectVideos.id} and ${videoRenderJobs.status} = 'ready' order by ${videoRenderJobs.createdAt} desc limit 1)`,
      })
      .from(videoProjectVideos)
      .where(and(eq(videoProjectVideos.userId, userId), eq(videoProjectVideos.projectId, projectId), isNotNull(videoProjectVideos.deletedAt))),
    db
      .select({ id: videoCarousels.id, name: videoCarousels.name, deletedAt: videoCarousels.deletedAt })
      .from(videoCarousels)
      .where(and(eq(videoCarousels.userId, userId), eq(videoCarousels.carouselProjectId, projectId), isNotNull(videoCarousels.deletedAt))),
  ])
  const picture = async (path: string | null) => (path ? await getPublicMediaUrl(path).catch(() => "") : "")
  const things: BinnedThing[] = [
    ...(await Promise.all(
      videos.map(async (row) => ({ kind: "video" as const, id: row.id, name: row.name, deletedAt: row.deletedAt!.toISOString(), pictureUrl: await picture(row.thumbnailPath) }))
    )),
    ...carousels.map((row) => ({ kind: "carousel" as const, id: row.id, name: row.name, deletedAt: row.deletedAt!.toISOString(), pictureUrl: "" })),
  ]
  return things.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt))
}

/** How many videos and carousels are in one project's Bin, or every project's. */
export async function countBinnedThings(userId: string, projectId: string | null, db: CustomShellDb = defaultDb): Promise<number> {
  const [[videos], [carousels]] = await Promise.all([
    db
      .select({ n: count() })
      .from(videoProjectVideos)
      .where(and(eq(videoProjectVideos.userId, userId), isNotNull(videoProjectVideos.deletedAt), projectId ? eq(videoProjectVideos.projectId, projectId) : undefined)),
    db
      .select({ n: count() })
      .from(videoCarousels)
      .where(and(eq(videoCarousels.userId, userId), isNotNull(videoCarousels.deletedAt), projectId ? eq(videoCarousels.carouselProjectId, projectId) : undefined)),
  ])
  return (videos?.n ?? 0) + (carousels?.n ?? 0)
}

/** The daily pass's part: videos and carousels 30 days in the Bin go for good, a bounded number each time. */
export async function emptyOldThings(db: CustomShellDb = defaultDb, now = new Date()) {
  const before = new Date(now.getTime() - BIN_DAYS * 86_400_000)
  const [videos, carousels] = await Promise.all([
    db
      .select({ id: videoProjectVideos.id, userId: videoProjectVideos.userId })
      .from(videoProjectVideos)
      .where(lt(videoProjectVideos.deletedAt, before))
      .orderBy(desc(videoProjectVideos.deletedAt))
      .limit(20),
    db
      .select({ id: videoCarousels.id, userId: videoCarousels.userId })
      .from(videoCarousels)
      .where(lt(videoCarousels.deletedAt, before))
      .orderBy(desc(videoCarousels.deletedAt))
      .limit(20),
  ])
  let deleted = 0
  for (const [kind, rows] of [["video", videos], ["carousel", carousels]] as const) {
    for (const row of rows) {
      try {
        await deleteThingForGood(row.userId, { kind, id: row.id }, db)
        deleted += 1
      } catch (error) {
        console.error("A binned video or carousel would not delete; it stays in the Bin", row.id, error)
      }
    }
  }
  return deleted
}
