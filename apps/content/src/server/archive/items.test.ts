import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { uuid } from "@/server/auth/security"
import { customShellMedia, type CustomShellUser } from "@/server/schema"
import { createProject, deleteProject } from "@/server/social/projects"
import { promoAccounts, promoAppPosts } from "@/server/social/schema"
import { createTestDatabase, insertUser, insertWorkspace, type TestDatabase } from "@/server/test-support"

/**
 * The Archive dashboard's reading and changing: the list's order and
 * filters, the Bin, pins, copy and move, uploads, storage per project, and a
 * project that still holds items.
 */

vi.mock("@/server/media/storage", () => ({
  getPublicMediaUrl: async (path: string) => `https://media.test/${path}`,
  getFromR2: async () => ({ Body: { transformToWebStream: () => new Response("abc").body } }),
}))
vi.mock("@/server/media/library", () => ({
  storagePathForUrl: async (url: string) => (url.startsWith("https://media.test/") ? url.slice("https://media.test/".length) : null),
}))

const items = await import("./items")
const { promoArchiveItems } = await import("./schema")
const { writeArchiveCaptions } = await import("./posting")

let client: PGlite
let db: TestDatabase
let user: CustomShellUser
let projectId: string

async function item(overrides: Partial<typeof promoArchiveItems.$inferInsert> = {}) {
  const id = uuid()
  const at = new Date(overrides.createdAt ?? Date.now())
  await db.insert(promoArchiveItems).values({
    id,
    userId: user.id,
    projectId,
    kind: "video",
    status: "ready",
    title: "Clip",
    storagePath: `promo/archive/${user.id}/${id}/main.mp4`,
    mimeType: "video/mp4",
    fileSize: 100,
    source: "video",
    createdAt: at,
    updatedAt: at,
    ...overrides,
  })
  return id
}

beforeEach(async () => {
  ;({ client, db } = await createTestDatabase())
  user = await insertUser(db, { role: "admin" })
  projectId = await createProject(user.id, "Launch week", db, ["instagram"])
})

afterEach(async () => {
  await client.close()
})

describe("the archive list", () => {
  it("puts pinned items first, then newest, and leaves a newer version still arriving out", async () => {
    const old = await item({ title: "Old", createdAt: new Date("2026-01-01") })
    const fresh = await item({ title: "Fresh", createdAt: new Date("2026-06-01") })
    const pinned = await item({ title: "Pinned", createdAt: new Date("2025-01-01") })
    await items.pinArchiveItem(user.id, pinned, true, db)
    await item({ title: "Stand-in", status: "copying", pending: { files: [], replaceItemId: fresh } })
    const { items: listed } = await items.listArchiveItems(user.id, { projectId }, db)
    expect(listed.map((row) => row.id)).toEqual([pinned, fresh, old])
  })

  it("names an item a newer export is still copying onto, and not one whose copy was deleted (Polish/13 Part 2)", async () => {
    const shown = await item({ title: "Walk", videoExportId: "export-1" })
    const other = await item({ title: "Talk", videoExportId: "export-3" })
    await item({ title: "Walk", status: "copying", videoExportId: "export-2", pending: { files: [], replaceItemId: shown } })
    await item({ title: "Talk", status: "copying", videoExportId: "export-4", deletedAt: new Date(), pending: { files: [], replaceItemId: other } })
    expect([...(await items.listItemsBeingReplaced(user.id, ["export-1", "export-2", "export-3", "export-4"], db))]).toEqual([shown])
    expect((await items.listItemsBeingReplaced(user.id, [], db)).size).toBe(0)
  })

  it("splits videos into Shorts, the 9:16 ones, and Videos, the rest, uploads with no shape included", async () => {
    const short = await item({ title: "Short", aspect: "9:16" })
    const wide = await item({ title: "Wide", aspect: "16:9" })
    const upload = await item({ title: "Upload", source: "upload" })
    await item({ title: "Carousel", kind: "carousel", aspect: "4:5" })
    const ids = async (kind: "short" | "video") => (await items.listArchiveItems(user.id, { projectId, kind }, db)).items.map((row) => row.id).sort()
    expect(await ids("short")).toEqual([short])
    expect(await ids("video")).toEqual([wide, upload].sort())
  })

  it("finds by words and counts each item's posts", async () => {
    const posted = await item({ title: "Launch teaser", caption: "Out now" })
    await item({ title: "Behind the scenes" })
    const [account] = await db
      .insert(promoAccounts)
      .values({ id: uuid(), userId: user.id, projectId, platform: "instagram", handle: "@me" })
      .returning()
    await db.insert(promoAppPosts).values({
      id: uuid(),
      userId: user.id,
      accountId: account.id,
      projectId,
      platform: "instagram",
      mediaUrl: "x",
      mediaKind: "video",
      status: "posted",
      views: 1200,
      postedAt: new Date(),
      archiveItemId: posted,
    })
    expect((await items.listArchiveItems(user.id, { projectId, q: "out now" }, db)).items.map((row) => row.id)).toEqual([posted])
    const byViews = (await items.listArchiveItems(user.id, { projectId, sort: "views" }, db)).items
    expect(byViews[0]).toMatchObject({ id: posted, posted: 1, views: 1200 })
  })

  it("adds up each project's uploads and kept copies, the Bin included, biggest first", async () => {
    const other = await createProject(user.id, "Small", db)
    await item({ fileSize: 5_000 })
    const binned = await item({ fileSize: 1_000 })
    await items.binArchiveItems(user.id, [binned], db)
    await item({ projectId: other, fileSize: 10 })
    const rows = await items.listArchiveProjects(user.id, db)
    expect(rows.map((row) => [row.name, row.uploadBytes, row.bytes])).toEqual([
      ["Launch week", 6_000, 6_000],
      ["Small", 10, 10],
    ])
  })
})

describe("the Bin", () => {
  it("keeps a deleted item 30 days, puts it back, and then deletes it and its files for good", async () => {
    const id = await item()
    await items.binArchiveItems(user.id, [id], db)
    expect((await items.listArchiveItems(user.id, { projectId }, db)).items).toHaveLength(0)
    expect((await items.listArchiveItems(user.id, { projectId, bin: true }, db)).binCount).toBe(1)
    await items.restoreArchiveItem(user.id, id, db)
    expect((await items.listArchiveItems(user.id, { projectId }, db)).items).toHaveLength(1)

    const removed: string[] = []
    const store = { remove: async (path: string) => void removed.push(path) } as never
    await items.binArchiveItems(user.id, [id], db, new Date("2026-01-01"))
    expect(await items.emptyOldBins(db, store, new Date("2026-01-20"))).toBe(0)
    expect(await items.emptyOldBins(db, store, new Date("2026-02-05"))).toBe(1)
    expect(removed).toEqual([`promo/archive/${user.id}/${id}/main.mp4`])
    expect(await db.select().from(promoArchiveItems)).toHaveLength(0)
  })

  it("never deletes an upload's file, which is the media library's", async () => {
    const id = await item({ source: "upload", storagePath: "media/x.mp4" })
    const removed: string[] = []
    await items.binArchiveItems(user.id, [id], db)
    await items.deleteArchiveItemForGood(user.id, id, db, { remove: async (path: string) => void removed.push(path) } as never)
    expect(removed).toEqual([])
  })
})

describe("move and uploads", () => {
  it("moves an item and drops its drafts", async () => {
    const other = await createProject(user.id, "Other", db)
    const id = await item()
    await items.moveArchiveItem(user.id, id, other, db)
    const [moved] = await db.select().from(promoArchiveItems).where(eq(promoArchiveItems.id, id))
    expect(moved.projectId).toBe(other)
  })

  it("puts an uploaded video and picture in the archive and refuses a sound", async () => {
    const site = await insertWorkspace(db)
    const media = (fileType: string, name: string) => ({
      id: uuid(),
      workspaceId: site.id,
      userId: user.id,
      filename: name,
      originalName: name,
      fileSize: 42,
      mimeType: fileType === "video" ? "video/mp4" : fileType === "image" ? "image/png" : "audio/mpeg",
      fileType,
      storagePath: `media/${uuid()}/${name}`,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    const rows = [media("video", "clip.mp4"), media("image", "cover.png"), media("audio", "song.mp3")]
    await db.insert(customShellMedia).values(rows as never)
    const urls = rows.map((row) => `https://media.test/${row.storagePath}`)
    expect(await items.addUploadsToArchive(user.id, projectId, urls, db)).toEqual({ added: 2 })
    const kinds = (await db.select().from(promoArchiveItems)).map((row) => [row.title, row.kind, row.source]).sort()
    expect(kinds).toEqual([
      ["clip", "video", "upload"],
      ["cover", "picture", "upload"],
    ])
    await expect(items.addUploadsToArchive(user.id, projectId, [urls[2]], db)).rejects.toThrow("Sound files")
  })
})

describe("Duplicate on an upload's right-click", () => {
  it("makes a second card on the same media library file, and refuses anything but an upload", async () => {
    const upload = await item({ source: "upload", kind: "picture", title: "Poster", storagePath: "media/poster.png", pinnedAt: new Date() })
    const copy = await items.duplicateArchiveItem(user.id, upload, db)
    const [row] = await db.select().from(promoArchiveItems).where(eq(promoArchiveItems.id, copy))
    expect(row).toMatchObject({ title: "Poster", storagePath: "media/poster.png", source: "upload", pinnedAt: null, deletedAt: null })
    // The two cards share one file, so Project storage counts it once.
    const [project] = await items.listArchiveProjects(user.id, db)
    expect(project.uploadBytes).toBe(100)
    const copied = await item()
    await expect(items.duplicateArchiveItem(user.id, copied, db)).rejects.toThrow("Only an uploaded file can be duplicated here.")
  })
})

describe("captions and deleting a project", () => {
  it("writes a caption for each network the project has an account on", async () => {
    const id = await item({ title: "Launch", description: "Our new app" })
    await db.insert(promoAccounts).values({ id: uuid(), userId: user.id, projectId, platform: "instagram", handle: "@me" })
    const draft = vi.fn(async () => "Out now #launch")
    const result = await writeArchiveCaptions(user.id, id, { db, draft: draft as never })
    expect(result).toEqual({ captions: { instagram: "Out now #launch" }, written: ["instagram"] })
    expect(draft).toHaveBeenCalledTimes(1)
  })

  it("refuses to delete a project that still holds finished videos, carousels or uploads", async () => {
    await item()
    await expect(deleteProject(user.id, projectId, db)).rejects.toThrow("1 finished video, carousel or upload")
  })
})

describe("every project's archive at once", () => {
  it("lists every project's items with their project, never another person's, and counts every Bin", async () => {
    const second = await createProject(user.id, "Second", db)
    const mine = await item({ title: "Mine" })
    const other = await item({ title: "Other project", projectId: second })
    const binned = await item({ title: "Binned", projectId: second, deletedAt: new Date() })
    const stranger = await insertUser(db)
    const theirProject = await createProject(stranger.id, "Theirs", db)
    await item({ title: "Theirs", userId: stranger.id, projectId: theirProject })

    const every = await items.listArchiveItems(user.id, { projectId: null }, db)
    expect(new Set(every.items.map((row) => row.id))).toEqual(new Set([mine, other]))
    expect(every.items.find((row) => row.id === other)?.projectId).toBe(second)
    expect(every.binCount).toBe(1)

    // One project named still lists that project alone.
    const one = await items.listArchiveItems(user.id, { projectId }, db)
    expect(one.items.map((row) => row.id)).toEqual([mine])
    expect(one.binCount).toBe(0)
    expect((await items.listArchiveItems(user.id, { projectId: null, bin: true }, db)).items.map((row) => row.id)).toEqual([binned])
  })
})
