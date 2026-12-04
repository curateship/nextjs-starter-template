import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { PICTURE_NOT_OWNED_MESSAGE } from "@/lib/content-app/record-picture"
import { uuid } from "@/server/auth/security"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"

// The media library's addresses need a storage bucket; here a picture is the
// person's own when it sits under one made-up host.
vi.mock("@/server/media/library", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/media/library")>()),
  isOwnedImageUrl: async (_userId: string, url: string) => url.startsWith("https://media.test/"),
}))

const { createProject, duplicateProject, listProjectPictures, listProjectRows, setProjectPicture } = await import("@/server/social/projects")
const { promoProjects } = await import("@/server/social/schema")
const { createFlow, duplicateFlow, listFlows, setFlowPicture } = await import("@/server/video/flow/flows")
const { videoProjects, videoProjectVideos, videoThumbnails } = await import("@/server/video/schema")
const { readEditorProjects } = await import("@/server/content-app/editors/lists")
const { noProjectId } = await import("@/server/content-app/editors/no-project")
const { readDrafts } = await import("@/server/content-app/widgets")

const PICTURE = "https://media.test/logo.png"
const CROP = { x: 0.25, y: 0, width: 0.5, height: 1 }

/**
 * A project's and a flow's own picture (`project-and-flow-pictures.md`):
 * set, cropped, taken off, refused when it is not the person's, and copied
 * with the project or flow.
 */
describe("project and flow pictures", () => {
  let client: PGlite
  let db: TestDatabase
  let userId: string

  beforeEach(async () => {
    const made = await createTestDatabase()
    client = made.client
    db = made.db
    userId = (await insertUser(db, { role: "admin" })).id
  })

  afterEach(async () => {
    await client.close()
  })

  it("sets a project's picture and crop, lists it everywhere, keeps it among its pictures, and takes it off", async () => {
    const projectId = await createProject(userId, "Taskly", db, [])
    await setProjectPicture(userId, projectId, { url: PICTURE, crop: CROP }, db)

    const [row] = await listProjectRows(userId, db)
    expect(row.picture).toEqual({ url: PICTURE, crop: CROP })
    expect(await listProjectPictures(userId, db)).toEqual([{ id: projectId, name: "Taskly", picture: { url: PICTURE, crop: CROP } }])
    const [stored] = await db.select().from(promoProjects).where(eq(promoProjects.id, projectId))
    expect(stored.coverImages).toEqual([PICTURE])

    // Taking it off brings the letter tile back and forgets the crop; the file stays among its pictures.
    await setProjectPicture(userId, projectId, { url: "", crop: CROP }, db)
    const [after] = await db.select().from(promoProjects).where(eq(promoProjects.id, projectId))
    expect(after).toMatchObject({ imageUrl: "", imageCrop: null, coverImages: [PICTURE] })
  })

  it("refuses a picture that is not the person's own, and another person's project", async () => {
    const projectId = await createProject(userId, "Taskly", db, [])
    await expect(setProjectPicture(userId, projectId, { url: "https://elsewhere.test/a.png", crop: null }, db)).rejects.toThrow(
      PICTURE_NOT_OWNED_MESSAGE
    )
    const stranger = (await insertUser(db, { role: "admin" })).id
    await expect(setProjectPicture(stranger, projectId, { url: PICTURE, crop: null }, db)).rejects.toThrow("does not exist")
    const [row] = await listProjectRows(userId, db)
    expect(row.picture).toEqual({ url: "", crop: null })
  })

  it("shows a project's drawn sky as no picture", async () => {
    const projectId = await createProject(userId, "Taskly", db, [])
    await db.update(promoProjects).set({ imageUrl: "sky" }).where(eq(promoProjects.id, projectId))
    const [row] = await listProjectRows(userId, db)
    expect(row.picture).toEqual({ url: "", crop: null })
  })

  it("copies the picture and its crop with Duplicate", async () => {
    const projectId = await createProject(userId, "Taskly", db, [])
    await setProjectPicture(userId, projectId, { url: PICTURE, crop: CROP }, db)
    const copyId = await duplicateProject(userId, projectId, db)
    const copy = (await listProjectRows(userId, db)).find((row) => row.id === copyId)
    expect(copy?.picture).toEqual({ url: PICTURE, crop: CROP })
  })

  it("marks the Overview's drafts in No project, which shows no picture, apart from a project's", async () => {
    const projectId = await createProject(userId, "Taskly", db, [])
    const at = new Date()
    await db.insert(videoProjects).values({ id: projectId, userId, name: "Taskly", createdAt: at, updatedAt: at }).onConflictDoNothing()
    const noneId = await noProjectId(userId, db)
    const video = (id: string, name: string) => ({
      id: uuid(),
      projectId: id,
      userId,
      name,
      aspect: "9:16",
      timeline: { aspect: "9:16", tracks: [] },
      createdAt: at,
      updatedAt: at,
    })
    await db.insert(videoProjectVideos).values([video(projectId, "In Taskly"), video(noneId, "Off project")])

    const drafts = await readDrafts(userId, db)
    expect(drafts.map((row) => [row.name, row.projectName, row.noProject]).sort()).toEqual([
      ["In Taskly", "Taskly", false],
      ["Off project", "No project", true],
    ])
  })

  it("sends the Thumbnail editor's row each of its last four thumbnails' designs, as no file of them exists, and the total", async () => {
    const projectId = await createProject(userId, "Taskly", db, [])
    const at = Date.now()
    await db.insert(videoProjects).values({ id: projectId, userId, name: "Taskly", createdAt: new Date(at), updatedAt: new Date(at) }).onConflictDoNothing()
    await db.insert(videoThumbnails).values(
      Array.from({ length: 5 }, (_, index) => ({
        id: uuid(),
        userId,
        projectId,
        shape: index === 0 ? ("tall" as const) : ("wide" as const),
        backgroundColor: "#112233",
        createdAt: new Date(at + index),
        updatedAt: new Date(at + index),
      }))
    )

    const [row] = await readEditorProjects(userId, "thumbnail", db)
    expect(row.count).toBe(5)
    expect(row.pictures).toHaveLength(4)
    for (const picture of row.pictures) {
      expect(picture.url).toBeNull()
      expect(picture.design).toMatchObject({ shape: "wide", backgroundColor: "#112233", layers: [] })
    }
  })

  it("sets a flow's picture and crop, copies it with Duplicate, takes it off, and refuses another's picture", async () => {
    const flow = await createFlow(userId, { name: "Study video" }, db)
    expect(flow.picture).toEqual({ url: "", crop: null })

    const saved = await setFlowPicture(userId, { flowId: flow.id, url: PICTURE, crop: CROP }, db)
    expect(saved.picture).toEqual({ url: PICTURE, crop: CROP })
    const copy = await duplicateFlow(userId, flow.id, db)
    expect(copy.picture).toEqual({ url: PICTURE, crop: CROP })

    await expect(setFlowPicture(userId, { flowId: flow.id, url: "https://elsewhere.test/a.png", crop: null }, db)).rejects.toThrow(
      PICTURE_NOT_OWNED_MESSAGE
    )
    const stranger = (await insertUser(db, { role: "admin" })).id
    await expect(setFlowPicture(stranger, { flowId: flow.id, url: PICTURE, crop: null }, db)).rejects.toThrow("Flow not found")

    await setFlowPicture(userId, { flowId: flow.id, url: "", crop: CROP }, db)
    const listed = (await listFlows(userId, db)).find((each) => each.id === flow.id)
    expect(listed?.picture).toEqual({ url: "", crop: null })
  })
})
