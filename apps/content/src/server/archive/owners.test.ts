import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { uuid } from "@/server/auth/security"
import type { CustomShellUser } from "@/server/schema"
import { promoAppPosts, promoAccounts, promoProjects } from "@/server/social/schema"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"
import { videoCarouselProjects, videoCarousels, videoProjectVideos, videoPromoSends, videoRenderJobs, videoThumbnails } from "@/server/video/schema"

/**
 * One card per video (`workspace/tasks/Content/09-one-list-no-archive.md`):
 * which posting copy belongs to which video, the Wide and Tall a card's
 * panel switches between, its posts read together, and Move to taking the
 * whole video.
 */

vi.mock("@/server/media/storage", () => ({
  getPublicMediaUrl: async (path: string) => `https://media.test/${path}`,
  deleteFromR2: async () => undefined,
}))

const items = await import("./items")
const { promoArchiveDrafts, promoArchiveItems } = await import("./schema")
const { createOwnedProject } = await import("@/server/video/projects")
const { moveVideos } = await import("@/server/video/project-videos")
const bin = await import("@/server/content-app/bin")

let client: PGlite
let db: TestDatabase
let user: CustomShellUser
let projectId: string
let videoId: string
const at = new Date()

/** A video project with a Content page of the same id, as Content makes them. */
async function project(name: string) {
  const made = await createOwnedProject(user.id, name, db)
  await db.insert(promoProjects).values({ id: made.project.id, userId: user.id, name })
  return { id: made.project.id, videoId: made.video }
}

async function exportOf(video: string, aspect: string, project = projectId) {
  const id = uuid()
  await db.insert(videoRenderJobs).values({
    id, userId: user.id, kind: "video", projectId: project, videoId: video, status: "ready", quality: "medium", aspect,
    storagePath: `video/exports/${user.id}/${id}.mp4`, fileSize: 10, createdAt: at, updatedAt: at, finishedAt: at,
  })
  return id
}

async function copy(overrides: Partial<typeof promoArchiveItems.$inferInsert> = {}) {
  const id = uuid()
  await db.insert(promoArchiveItems).values({
    id, userId: user.id, projectId, kind: "video", status: "ready", title: "Walk", aspect: "16:9",
    storagePath: `video/exports/${user.id}/${id}.mp4`, mimeType: "video/mp4", fileSize: 10, source: "video",
    createdAt: new Date(overrides.createdAt ?? Date.now()), updatedAt: at, ...overrides,
  })
  return id
}

beforeEach(async () => {
  ;({ client, db } = await createTestDatabase())
  user = await insertUser(db, { role: "admin", name: "Tyler" })
  ;({ id: projectId, videoId } = await project("Six City"))
})

afterEach(async () => {
  await client.close()
})

describe("one card per video", () => {
  it("names the video a copy was exported from, and nothing for an upload or a copy from another project", async () => {
    const wide = await copy({ videoExportId: await exportOf(videoId, "16:9") })
    const upload = await copy({ source: "upload", videoExportId: "" })
    const elsewhere = await project("Elsewhere")
    const movedIn = await copy({ videoExportId: await exportOf(elsewhere.videoId, "16:9", elsewhere.id) })
    const { items: cards } = await items.listArchiveItems(user.id, { projectId }, db)
    const owner = new Map(cards.map((card) => [card.id, card.owner]))
    expect(owner.get(wide)).toBe(`video:${videoId}`)
    expect(owner.get(upload)).toBeNull()
    expect(owner.get(movedIn)).toBeNull()
  })

  it("gives the panel the newest copy of each shape, Wide first, and every copy's posts", async () => {
    const wideExport = await exportOf(videoId, "16:9")
    // Young street walk: two copies of one export, 20 seconds apart.
    const older = await copy({ videoExportId: wideExport, createdAt: new Date(Date.now() - 20_000) })
    const newer = await copy({ videoExportId: wideExport })
    const tall = await copy({ videoExportId: await exportOf(videoId, "9:16"), aspect: "9:16" })
    const accountId = uuid()
    await db.insert(promoAccounts).values({ id: accountId, userId: user.id, projectId, platform: "instagram", handle: "six" } as never)
    await db.insert(promoAppPosts).values({
      id: uuid(), userId: user.id, projectId, accountId, platform: "instagram", status: "posted", archiveItemId: older, postedAt: at, mediaUrl: "x", mediaKind: "video",
    } as never)

    const view = await items.readArchiveItem(user.id, tall, db)
    expect(view.shapes).toEqual([
      { itemId: newer, aspect: "16:9" },
      { itemId: tall, aspect: "9:16" },
    ])
    // The post was made from the older duplicate, and still shows on the video's panel.
    expect(view.posts).toHaveLength(1)
  })

  it("leaves a copy with no video behind it on its own", async () => {
    const upload = await copy({ source: "upload", videoExportId: "" })
    const view = await items.readArchiveItem(user.id, upload, db)
    expect(view.shapes).toEqual([{ itemId: upload, aspect: "16:9" }])
  })
})

describe("Move to takes the whole video", () => {
  it("moves its copies, its thumbnails and its language copies, and drops the old project's network drafts", async () => {
    const wide = await copy({ videoExportId: await exportOf(videoId, "16:9") })
    await db.insert(promoArchiveDrafts).values({ id: uuid(), userId: user.id, projectId, itemId: wide, network: "instagram", createdAt: at } as never)
    const [spanish] = await db
      .insert(videoProjectVideos)
      .values({ id: uuid(), projectId, userId: user.id, name: "Walk (Spanish)", aspect: "16:9", timeline: {}, languageOf: videoId, language: "Spanish", createdAt: at, updatedAt: at })
      .returning()
    const thumbnailId = uuid()
    await db.insert(videoThumbnails).values({ id: thumbnailId, userId: user.id, projectId, videoId, shape: "wide", createdAt: at, updatedAt: at })
    const target = await project("Toronto")

    const result = await moveVideos(user.id, [videoId], target.id, db)
    expect(result.done_ids.sort()).toEqual([videoId, spanish.id].sort())
    const [item] = await db.select().from(promoArchiveItems).where(eq(promoArchiveItems.id, wide))
    expect(item.projectId).toBe(target.id)
    expect(await db.select().from(promoArchiveDrafts)).toHaveLength(0)
    const [thumbnail] = await db.select().from(videoThumbnails).where(eq(videoThumbnails.id, thumbnailId))
    expect(thumbnail.projectId).toBe(target.id)
    // In its new project it is still one card.
    const { items: cards } = await items.listArchiveItems(user.id, { projectId: target.id }, db)
    expect(cards.map((card) => card.owner)).toEqual([`video:${videoId}`])
  })
})

describe("the Bin keeps each video's copies with it", () => {
  async function secondVideo(name: string) {
    const [row] = await db
      .insert(videoProjectVideos)
      .values({ id: uuid(), projectId, userId: user.id, name, aspect: "16:9", timeline: {}, createdAt: at, updatedAt: at })
      .returning()
    return row.id
  }
  const binned = async (id: string) => {
    const [row] = await db.select().from(promoArchiveItems).where(eq(promoArchiveItems.id, id))
    return row ? row.deletedAt : "gone"
  }

  it("puts back and deletes for good only its own copies when two videos went in at once", async () => {
    const other = await secondVideo("Queen Street")
    const mine = await copy({ videoExportId: await exportOf(videoId, "16:9") })
    const theirs = await copy({ videoExportId: await exportOf(other, "16:9") })
    await bin.binThings(user.id, [{ kind: "video", id: videoId }, { kind: "video", id: other }], db)

    await bin.putBackThing(user.id, { kind: "video", id: videoId }, db)
    expect(await binned(mine)).toBeNull()
    expect(await binned(theirs)).toBeInstanceOf(Date)

    await bin.binThings(user.id, [{ kind: "video", id: videoId }], db)
    await bin.deleteThingForGood(user.id, { kind: "video", id: videoId }, db)
    expect(await binned(mine)).toBe("gone")
    expect(await binned(theirs)).toBeInstanceOf(Date)
  })

  it("shows a copy binned on its own in the Bin, and a copy out of it while its video is in it on the list", async () => {
    const wide = await copy({ videoExportId: await exportOf(videoId, "16:9") })
    await items.binArchiveItems(user.id, [wide], db)
    const inBin = await items.listArchiveItems(user.id, { projectId, bin: true }, db)
    expect(inBin.items.map((card) => [card.id, card.owner])).toEqual([[wide, null]])
    expect(inBin.binCount).toBe(1)

    // As an export that lands after its video went in the Bin would.
    await items.restoreArchiveItem(user.id, wide, db)
    await bin.binThings(user.id, [{ kind: "video", id: videoId }], db)
    await db.update(promoArchiveItems).set({ deletedAt: null }).where(eq(promoArchiveItems.id, wide))
    const { items: cards } = await items.listArchiveItems(user.id, { projectId }, db)
    expect(cards.map((card) => [card.id, card.owner])).toEqual([[wide, null]])
  })

  it("deletes a binned carousel's exports with it", async () => {
    const carouselId = uuid()
    await db.insert(videoCarouselProjects).values({ id: projectId, userId: user.id, name: "Six City", createdAt: at, updatedAt: at } as never)
    await db.insert(videoCarousels).values({ id: carouselId, userId: user.id, name: "Five hooks", format: "4:5", slides: [], carouselProjectId: projectId, createdAt: at, updatedAt: at })
    const exportId = uuid()
    await db.insert(videoRenderJobs).values({
      id: exportId, userId: user.id, kind: "carousel", projectId: null, slideRanges: [], carouselId, status: "ready", quality: "medium", aspect: "4:5",
      storagePath: `video/exports/${user.id}/${exportId}.zip`, fileSize: 10, createdAt: at, updatedAt: at, finishedAt: at,
    })
    await bin.binThings(user.id, [{ kind: "carousel", id: carouselId }], db)
    await bin.deleteThingForGood(user.id, { kind: "carousel", id: carouselId }, db)
    expect(await db.select().from(videoRenderJobs).where(eq(videoRenderJobs.id, exportId))).toHaveLength(0)
  })

  it("moves a video's sends with its copies, so its next export replaces the moved copy", async () => {
    const exportId = await exportOf(videoId, "16:9")
    const wide = await copy({ videoExportId: exportId })
    const sendId = uuid()
    await db.insert(videoPromoSends).values({
      id: sendId, userId: user.id, kind: "video", exportId, sourceProjectId: projectId, promoProjectId: projectId, promoProjectName: "Six City", promoItemId: wide, status: "sent", createdAt: at, updatedAt: at,
    } as never)
    const target = await project("Toronto")
    await moveVideos(user.id, [videoId], target.id, db)
    const [send] = await db.select().from(videoPromoSends).where(eq(videoPromoSends.id, sendId))
    expect(send.promoProjectId).toBe(target.id)
  })
})

describe("Project storage", () => {
  it("adds a project's footage, exports and uploads together", async () => {
    await exportOf(videoId, "16:9")
    await copy({ source: "upload", videoExportId: "", storagePath: "media/clip.mp4", fileSize: 7 })
    const [row] = (await items.listArchiveProjects(user.id, db)).filter((each) => each.id === projectId)
    expect(row).toMatchObject({ exportBytes: 10, uploadBytes: 7, bytes: 17 + row.footageBytes })
  })
})
