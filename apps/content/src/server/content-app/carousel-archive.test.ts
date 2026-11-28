import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/server/media/storage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/media/storage")>()
  return { ...actual, deleteFromR2: vi.fn(async () => undefined) }
})

const { deleteFromR2 } = await import("@/server/media/storage")
const { deleteArchiveItemForGood } = await import("@/server/archive/items")
const { promoArchiveItems } = await import("@/server/archive/schema")
const { uuid } = await import("@/server/auth/security")
const { createProject } = await import("@/server/social/projects")
const { videoCarousels, videoRenderJobs } = await import("@/server/video/schema")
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
