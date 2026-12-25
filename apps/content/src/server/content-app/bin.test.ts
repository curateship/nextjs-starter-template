import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { uuid } from "@/server/auth/security"
import type { CustomShellUser } from "@/server/schema"
import { promoProjects } from "@/server/social/schema"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"
import { videoProjectVideos, videoRenderJobs } from "@/server/video/schema"

/**
 * A finished video in its project's Bin
 * (`workspace/tasks/Content/09-one-list-no-archive.md`, Part 5; Tyler,
 * 16 Dec 2026: "Bin for 30 days").
 */

const removed = vi.hoisted(() => [] as string[])
vi.mock("@/server/media/storage", () => ({
  getPublicMediaUrl: async (path: string) => `https://media.test/${path}`,
  deleteFromR2: async (path: string) => void removed.push(path),
}))

const bin = await import("./bin")
const items = await import("@/server/archive/items")
const { promoArchiveItems } = await import("@/server/archive/schema")
const { createOwnedProject } = await import("@/server/video/projects")
const { createVideo, listProjectVideos, openProjectVideo, rememberOpenVideo } = await import("@/server/video/project-videos")
const { openProjectCarousel, rememberOpenCarousel } = await import("@/server/video/carousels")
const { makeTestCarousel, testCarouselProjectId } = await import("@/server/video/carousel-test-support")

let client: PGlite
let db: TestDatabase
let user: CustomShellUser
let projectId: string
let videoId: string
let exportId: string
let copyId: string
const at = new Date()

beforeEach(async () => {
  removed.length = 0
  ;({ client, db } = await createTestDatabase())
  user = await insertUser(db, { role: "admin", name: "Tyler" })
  const made = await createOwnedProject(user.id, "Six City", db)
  projectId = made.project.id
  videoId = made.video
  await db.insert(promoProjects).values({ id: projectId, userId: user.id, name: "Six City" })
  exportId = uuid()
  await db.insert(videoRenderJobs).values({
    id: exportId, userId: user.id, kind: "video", projectId, videoId, status: "ready", quality: "medium", aspect: "16:9",
    storagePath: `video/exports/${user.id}/${exportId}.mp4`, fileSize: 10, createdAt: at, updatedAt: at, finishedAt: at,
  })
  copyId = uuid()
  await db.insert(promoArchiveItems).values({
    id: copyId, userId: user.id, projectId, kind: "video", status: "ready", title: "Walk", aspect: "16:9", videoExportId: exportId,
    storagePath: `video/exports/${user.id}/${exportId}.mp4`, mimeType: "video/mp4", fileSize: 10, source: "video", createdAt: at, updatedAt: at,
  })
})

afterEach(async () => {
  await client.close()
})

const owner = () => ({ kind: "video" as const, id: videoId })
const listed = async () => (await listProjectVideos({ userId: user.id, projectId, sort: "edited", database: db })).videos.map((video) => video.id)

describe("a finished video in the Bin", () => {
  it("leaves every list with its copies, counts once in the Bin, and comes back whole", async () => {
    await bin.binThings(user.id, [owner()], db)
    expect(await listed()).not.toContain(videoId)
    const open = await items.listArchiveItems(user.id, { projectId }, db)
    expect(open.items).toHaveLength(0)
    expect(open.binCount).toBe(1)
    expect((await bin.listBinnedThings(user.id, projectId, db)).map((thing) => thing.id)).toEqual([videoId])

    await bin.putBackThing(user.id, owner(), db)
    expect(await listed()).toContain(videoId)
    expect((await items.listArchiveItems(user.id, { projectId }, db)).items.map((item) => item.id)).toEqual([copyId])
  })

  it("is not what its project opens on next, even as the last one open or the only one (Polish/21 Part 1)", async () => {
    const opensOn = async () => (await openProjectVideo({ userId: user.id, projectId, person: user.id, database: db }))?.id ?? null
    const other = await createVideo(user.id, projectId, { name: "Other walk" }, db)
    await rememberOpenVideo(user.id, videoId, user.id, db)
    expect(await opensOn()).toBe(videoId)
    await bin.binThings(user.id, [owner()], db)
    expect(await opensOn()).toBe(other.id)
    await bin.binThings(user.id, [{ kind: "video", id: other.id }], db)
    expect(await opensOn()).toBeNull()

    const carousel = await makeTestCarousel(user.id, "Slides", db)
    const carouselProject = await testCarouselProjectId(user.id, db)
    const carouselOpensOn = async () => (await openProjectCarousel({ userId: user.id, projectId: carouselProject, database: db }))?.id ?? null
    await rememberOpenCarousel(user.id, carousel.id, db)
    expect(await carouselOpensOn()).toBe(carousel.id)
    await bin.binThings(user.id, [{ kind: "carousel", id: carousel.id }], db)
    expect(await carouselOpensOn()).toBeNull()
  })

  it("keeps a copy binned on its own before the video when the video comes back", async () => {
    await items.binArchiveItems(user.id, [copyId], db, new Date(Date.now() - 60_000))
    await bin.binThings(user.id, [owner()], db)
    await bin.putBackThing(user.id, owner(), db)
    const [copy] = await db.select().from(promoArchiveItems).where(eq(promoArchiveItems.id, copyId))
    expect(copy.deletedAt).not.toBeNull()
  })

  it("goes for good with its exports, its copies and the file they shared", async () => {
    await bin.binThings(user.id, [owner()], db)
    await bin.deleteThingForGood(user.id, owner(), db)
    expect(await db.select().from(videoProjectVideos).where(eq(videoProjectVideos.id, videoId))).toHaveLength(0)
    expect(await db.select().from(promoArchiveItems)).toHaveLength(0)
    expect(removed).toContain(`video/exports/${user.id}/${exportId}.mp4`)
  })

  it("is refused for good while it is not in the Bin", async () => {
    await expect(bin.deleteThingForGood(user.id, owner(), db)).rejects.toThrow("Move it to the Bin first.")
  })

  it("goes for good on its own 30 days later", async () => {
    await bin.binThings(user.id, [owner()], db, new Date(Date.now() - 31 * 86_400_000))
    expect(await items.emptyOldBins(db, { remove: async () => undefined } as never)).toBeGreaterThan(0)
    expect(await db.select().from(videoProjectVideos).where(eq(videoProjectVideos.id, videoId))).toHaveLength(0)
  })
})
