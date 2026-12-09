import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/server/media/storage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/media/storage")>()
  return { ...actual, deleteFromR2: vi.fn(async () => undefined) }
})

vi.mock("@/server/video/promo-sends", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/video/promo-sends")>()
  return { ...actual, startPromoSends: vi.fn(async () => []) }
})

const { deleteFromR2 } = await import("@/server/media/storage")
const { startPromoSends } = await import("@/server/video/promo-sends")
const { addVideoExportToArchive } = await import("@/server/content-app/export-archive")
const { noProjectId } = await import("@/server/content-app/editors/no-project")
const { deleteArchiveItemForGood } = await import("@/server/archive/items")
const { promoArchiveItems } = await import("@/server/archive/schema")
const { uuid } = await import("@/server/auth/security")
const { createProject } = await import("@/server/social/projects")
const { videoCarousels, videoProjects, videoProjectVideos, videoPromoSends, videoRenderJobs } = await import("@/server/video/schema")
const { createTestDatabase, insertUser } = await import("@/server/test-support")

/**
 * Delete for good on a carousel's Archive item also deletes the carousel's
 * kept exports (Tyler, 28 Nov 2026: "Delete for good"), since the exports
 * have no page of their own to be deleted from.
 */

let client: PGlite
let db: Awaited<ReturnType<typeof createTestDatabase>>["db"]

beforeEach(async () => {
  ;({ client, db } = await createTestDatabase())
  vi.mocked(deleteFromR2).mockClear()
  vi.mocked(startPromoSends).mockClear()
})

afterEach(async () => {
  await client.close()
})

const at = new Date("2026-11-28T12:00:00Z")
const removed = { remove: async () => undefined } as never

async function carouselWithExports(userId: string, projectId: string, name: string) {
  const carouselId = uuid()
  await db.insert(videoCarousels).values({ id: carouselId, userId, name, format: "4:5", slides: [], carouselProjectId: projectId, createdAt: at, updatedAt: at })
  const exportIds = [uuid(), uuid()]
  for (const id of exportIds) {
    await db.insert(videoRenderJobs).values({
      id,
      userId,
      kind: "carousel",
      carouselId,
      slideRanges: [],
      status: "ready",
      quality: "high",
      aspect: "4:5",
      storagePath: `video/exports/${userId}/${id}.zip`,
      thumbnailStoragePath: `video/exports/${userId}/${id}.png`,
      createdAt: at,
      updatedAt: at,
    })
  }
  return { carouselId, exportIds }
}

async function binnedItem(userId: string, projectId: string, videoExportId: string) {
  const id = uuid()
  await db.insert(promoArchiveItems).values({
    id,
    userId,
    projectId,
    kind: "carousel",
    status: "ready",
    title: "Carousel",
    storagePath: `promo/archive/${userId}/${id}/slides.zip`,
    mimeType: "application/zip",
    fileSize: 100,
    source: "video",
    videoExportId,
    deletedAt: at,
    createdAt: at,
    updatedAt: at,
  })
  return id
}

describe("Delete for good on a carousel's Archive item", () => {
  it("deletes every kept export of that carousel, ZIP, PDF and cover, and no other carousel's", async () => {
    const user = await insertUser(db, { role: "admin" })
    const projectId = await createProject(user.id, "Deskfit", db)
    const mine = await carouselWithExports(user.id, projectId, "Stretches")
    const other = await carouselWithExports(user.id, projectId, "Posture")
    const itemId = await binnedItem(user.id, projectId, mine.exportIds[1])

    await deleteArchiveItemForGood(user.id, itemId, db, removed)

    const left = (await db.select({ id: videoRenderJobs.id }).from(videoRenderJobs)).map((row) => row.id).sort()
    expect(left).toEqual([...other.exportIds].sort())
    const paths = vi.mocked(deleteFromR2).mock.calls.map(([path]) => path)
    for (const id of mine.exportIds) {
      expect(paths).toContain(`video/exports/${user.id}/${id}.zip`)
      expect(paths).toContain(`video/exports/${user.id}/${id}.pdf`)
      expect(paths).toContain(`video/exports/${user.id}/${id}.png`)
    }
    expect(await db.select().from(promoArchiveItems).where(eq(promoArchiveItems.id, itemId))).toHaveLength(0)
  })

  it("keeps the item in the Bin when an export's file will not leave storage", async () => {
    const user = await insertUser(db, { role: "admin" })
    const projectId = await createProject(user.id, "Deskfit", db)
    const mine = await carouselWithExports(user.id, projectId, "Stretches")
    const itemId = await binnedItem(user.id, projectId, mine.exportIds[0])
    vi.mocked(deleteFromR2).mockRejectedValueOnce(new Error("storage is down"))

    await expect(deleteArchiveItemForGood(user.id, itemId, db, removed)).rejects.toThrow("could not be deleted")
    expect(await db.select().from(promoArchiveItems).where(eq(promoArchiveItems.id, itemId))).toHaveLength(1)
  })
})

async function videoIn(userId: string, projectId: string) {
  await db.insert(videoProjects).values({ id: projectId, userId, name: "Walks", createdAt: at, updatedAt: at }).onConflictDoNothing()
  const videoId = uuid()
  await db.insert(videoProjectVideos).values({ id: videoId, projectId, userId, name: "Young street walk", aspect: "16:9", timeline: {}, createdAt: at, updatedAt: at })
  return videoId
}

async function videoExport(userId: string, videoId: string, aspect: string) {
  const id = uuid()
  const [video] = await db.select({ projectId: videoProjectVideos.projectId }).from(videoProjectVideos).where(eq(videoProjectVideos.id, videoId))
  await db.insert(videoRenderJobs).values({
    id,
    userId,
    kind: "video",
    projectId: video.projectId,
    videoId,
    status: "ready",
    quality: "high",
    aspect,
    storagePath: `video/exports/${userId}/${id}.mp4`,
    createdAt: at,
    updatedAt: at,
  })
  return id
}

/** An earlier export already sent to the Archive, as an item still out of the Bin. */
async function sentEarlier(userId: string, projectId: string, exportId: string) {
  const itemId = uuid()
  await db.insert(promoArchiveItems).values({
    id: itemId,
    userId,
    projectId,
    kind: "video",
    status: "ready",
    title: "Young street walk",
    storagePath: `promo/archive/${userId}/${itemId}/video.mp4`,
    mimeType: "video/mp4",
    fileSize: 100,
    source: "video",
    videoExportId: exportId,
    createdAt: at,
    updatedAt: at,
  })
  await db.insert(videoPromoSends).values({
    id: uuid(),
    userId,
    kind: "export",
    exportId,
    promoProjectId: projectId,
    status: "sent",
    promoItemId: itemId,
    createdAt: at,
    updatedAt: at,
  })
  return itemId
}

describe("A finished video export goes into its project's Archive", () => {
  it("is sent to the video's own project, as a new item the first time", async () => {
    const user = await insertUser(db, { role: "admin" })
    const projectId = await createProject(user.id, "Walks", db)
    const exportId = await videoExport(user.id, await videoIn(user.id, projectId), "16:9")

    await addVideoExportToArchive({ userId: user.id, exportId, database: db })

    expect(startPromoSends).toHaveBeenCalledTimes(1)
    const [request] = vi.mocked(startPromoSends).mock.calls[0]
    expect(request.exportIds).toEqual([exportId])
    expect(request.promoProjects).toEqual([{ id: projectId, name: "Walks" }])
    expect(request.replace).toBeUndefined()
  })

  it("replaces the item an earlier export of the same shape made, and leaves another shape's alone", async () => {
    const user = await insertUser(db, { role: "admin" })
    const projectId = await createProject(user.id, "Walks", db)
    const videoId = await videoIn(user.id, projectId)
    const wideItem = await sentEarlier(user.id, projectId, await videoExport(user.id, videoId, "16:9"))
    await sentEarlier(user.id, projectId, await videoExport(user.id, videoId, "9:16"))
    const exportId = await videoExport(user.id, videoId, "16:9")

    await addVideoExportToArchive({ userId: user.id, exportId, database: db })

    const [request] = vi.mocked(startPromoSends).mock.calls[0]
    expect(request.replace).toEqual({ [`export:${exportId}:${projectId}`]: wideItem })
  })

  it("makes a new item when the earlier one is in the Bin", async () => {
    const user = await insertUser(db, { role: "admin" })
    const projectId = await createProject(user.id, "Walks", db)
    const videoId = await videoIn(user.id, projectId)
    const binned = await sentEarlier(user.id, projectId, await videoExport(user.id, videoId, "16:9"))
    await db.update(promoArchiveItems).set({ deletedAt: at }).where(eq(promoArchiveItems.id, binned))
    const exportId = await videoExport(user.id, videoId, "16:9")

    await addVideoExportToArchive({ userId: user.id, exportId, database: db })

    expect(vi.mocked(startPromoSends).mock.calls[0][0].replace).toBeUndefined()
  })

  it("sends nothing for an old export of a part, which would replace the whole video's item", async () => {
    const user = await insertUser(db, { role: "admin" })
    const projectId = await createProject(user.id, "Walks", db)
    const videoId = await videoIn(user.id, projectId)
    await sentEarlier(user.id, projectId, await videoExport(user.id, videoId, "16:9"))
    const exportId = await videoExport(user.id, videoId, "16:9")
    await db.update(videoRenderJobs).set({ rangeStartMs: 600_000, rangeEndMs: 720_000 }).where(eq(videoRenderJobs.id, exportId))

    await addVideoExportToArchive({ userId: user.id, exportId, database: db })

    expect(startPromoSends).not.toHaveBeenCalled()
  })

  it("sends nothing for a video in No project, which has no Archive", async () => {
    const user = await insertUser(db, { role: "admin" })
    const holder = await noProjectId(user.id, db)
    const videoId = uuid()
    await db.insert(videoProjectVideos).values({ id: videoId, projectId: holder, userId: user.id, name: "Loose", aspect: "16:9", timeline: {}, createdAt: at, updatedAt: at })
    const exportId = await videoExport(user.id, videoId, "16:9")

    await addVideoExportToArchive({ userId: user.id, exportId, database: db })

    expect(startPromoSends).not.toHaveBeenCalled()
  })
})
