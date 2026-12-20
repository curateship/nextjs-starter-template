import { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  newTextLayer,
  TEMPLATE_NEEDS_PROJECT_MESSAGE,
  TEXT_STYLE_NOT_FOUND_MESSAGE,
  textStyleOf,
  thumbnailGroupOf,
  withTextLook,
  THUMBNAIL_CONFLICT_MESSAGE,
  THUMBNAIL_NOT_FOUND_MESSAGE,
  THUMBNAIL_STAR_NEEDS_VIDEO_MESSAGE,
  THUMBNAIL_TEMPLATE_NOT_FOUND_MESSAGE,
} from "@/lib/video/thumbnails"
import { now, uuid } from "@/server/auth/security"
import { type CustomShellDb } from "@/server/db"
import { customShellMedia } from "@/server/schema"
import { createTestDatabase, insertUser, insertWorkspace } from "@/server/test-support"
import { createOwnedProject } from "@/server/video/projects"
import { promoArchiveItems } from "@/server/archive/schema"
import { promoProjects } from "@/server/social/schema"
import { noProjectId } from "@/server/content-app/editors/no-project"
import { thumbnailsForVideos } from "@/server/video/project-videos"
import {
  videoProjectVideos,
  videoRenderJobs,
  videoThumbnails,
  type VideoProjectGuestRow,
} from "@/server/video/schema"

/**
 * The Thumbnail section's records on a real database: whose thumbnails are
 * listed, saves that lose a race, starring, the library picture, templates
 * on the site, and the covers of exports. Drawing and storage are stood in
 * for; drawing is tested in thumbnail-export.test.ts.
 */

const outside = vi.hoisted(() => ({
  database: null as unknown,
  workspaceId: "",
  uploads: [] as string[],
  removed: [] as string[],
}))

vi.mock("@/server/media/storage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/media/storage")>()),
  uploadToR2: async (path: string) => {
    outside.uploads.push(path)
  },
  deleteFromR2: async (path: string) => {
    outside.removed.push(path)
  },
}))
vi.mock("@/server/video/render", () => ({
  renderTimelineFrame: async () => new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
}))
vi.mock("@/server/video/thumbnail-export", () => ({
  renderThumbnailJpeg: async () => new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
}))
vi.mock("sharp", () => ({
  default: () => ({ resize: () => ({ jpeg: () => ({ toBuffer: async () => Buffer.from([1]) }) }) }),
}))
vi.mock("@/server/video/asset-factories/media", () => ({
  saveGeneratedAsset: async (options: { userId: string; name: string }) => {
    const database = outside.database as CustomShellDb
    const id = uuid()
    const row = {
      id,
      workspaceId: outside.workspaceId,
      userId: options.userId,
      filename: `${id}.jpg`,
      originalName: `${options.name}.jpg`,
      fileSize: 4,
      mimeType: "image/jpeg",
      fileType: "image",
      storagePath: `${options.userId}/${id}.jpg`,
      createdAt: now(),
      updatedAt: now(),
    }
    await database.insert(customShellMedia).values(row)
    return { ...row, url: `https://files.test/${row.storagePath}` }
  },
}))

const thumbnails = await import("@/server/video/thumbnails")
const styles = await import("@/server/video/text-styles")

let client: PGlite
let database: CustomShellDb

beforeEach(async () => {
  process.env.CUSTOM_SHELL_R2_PUBLIC_URL = "https://files.test"
  outside.uploads = []
  outside.removed = []
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  outside.database = database
})

afterEach(async () => {
  await client.close()
})

async function personWithVideo(workspaceId?: string) {
  const site = workspaceId ?? (await insertWorkspace(database)).id
  outside.workspaceId = site
  const user = await insertUser(database, { currentWorkspaceId: site })
  const made = await createOwnedProject(user.id, "Trip", database)
  return { user, videoId: made.video, projectId: made.project.id }
}

function words(text: string) {
  return [{ ...newTextLayer("wide", []), text }]
}

describe("a thumbnail made from a frame", () => {
  it("is the frame alone from the player bar, and the frame with words from New", async () => {
    const { user, videoId } = await personWithVideo()
    const fromBar = await thumbnails.createThumbnail({ owner: user.id, videoId, shape: "wide", frameAtMs: 1_000, pictureOnly: true, database })
    expect(fromBar.layers.map((layer) => layer.type)).toEqual(["image"])
    const fromNew = await thumbnails.createThumbnail({ owner: user.id, videoId, shape: "wide", frameAtMs: 1_000, database })
    expect(fromNew.layers.map((layer) => layer.type)).toEqual(["image", "text"])
    // Its frame hugs "BIG WORDS", about 485 of the board's 1280 pixels and one line tall, and is kept that way.
    const [, bigWords] = fromNew.layers
    expect(bigWords.width * 1280).toBeGreaterThan(480)
    expect(bigWords.width * 1280).toBeLessThan(505)
    expect(bigWords.height * 720).toBeCloseTo(139.2, 3)
  })
})

describe("duplicating a thumbnail (Polish/07 Part 42)", () => {
  it("copies the design and the title into the same project and video, unstarred and with no picture", async () => {
    const { user, videoId, projectId } = await personWithVideo()
    const made = await thumbnails.createThumbnail({ owner: user.id, videoId, shape: "tall", layers: words("BIG"), backgroundColor: "#112233", title: "My trip", database })
    await thumbnails.setMainThumbnail(user.id, made.id, true, database)
    const copy = await thumbnails.duplicateThumbnail(user.id, made.id, database)
    expect(copy.id).not.toBe(made.id)
    expect(copy).toMatchObject({ project_id: projectId, video_id: videoId, shape: "tall", background_color: "#112233", title: "My trip", is_main: false, picture_url: null })
    expect(copy.layers).toEqual(made.layers)
    expect((await thumbnails.listProjectThumbnails(user.id, projectId, database)).thumbnails).toHaveLength(2)
    // Deleting the copy leaves the starred one's library picture where it is.
    outside.removed = []
    await thumbnails.deleteThumbnail(user.id, copy.id, database)
    expect(outside.removed).toEqual([])
  })

  it("refuses someone else's thumbnail", async () => {
    const { user, videoId } = await personWithVideo()
    const made = await thumbnails.createThumbnail({ owner: user.id, videoId, shape: "wide", layers: words("MINE"), database })
    const stranger = await insertUser(database)
    await expect(thumbnails.duplicateThumbnail(stranger.id, made.id, database)).rejects.toThrow(THUMBNAIL_NOT_FOUND_MESSAGE)
  })
})

describe("thumbnails of a video", () => {
  it("lists a thumbnail only in its own project and for its own owner", async () => {
    const { user, videoId, projectId } = await personWithVideo()
    const other = await createOwnedProject(user.id, "Other", database)
    await thumbnails.createThumbnail({ owner: user.id, videoId, shape: "wide", layers: words("HELLO"), database })
    expect((await thumbnails.listProjectThumbnails(user.id, projectId, database)).thumbnails).toHaveLength(1)
    expect((await thumbnails.listProjectThumbnails(user.id, other.project.id, database)).thumbnails).toHaveLength(0)
    const stranger = await insertUser(database)
    await expect(thumbnails.listProjectThumbnails(stranger.id, projectId, database)).rejects.toThrow()
  })

  it("makes a thumbnail for no video in a project, with no star, and gives it a video later", async () => {
    const { user, videoId, projectId } = await personWithVideo()
    const made = await thumbnails.createThumbnail({ owner: user.id, projectId, shape: "wide", layers: words("LOOSE"), database })
    expect(made.video_id).toBeNull()
    expect(made.project_id).toBe(projectId)
    await expect(thumbnails.setMainThumbnail(user.id, made.id, true, database)).rejects.toThrow(THUMBNAIL_STAR_NEEDS_VIDEO_MESSAGE)
    const given = await thumbnails.setThumbnailVideo(user.id, made.id, videoId, database)
    expect(given.video_id).toBe(videoId)
    const other = await createOwnedProject(user.id, "Other", database)
    await expect(thumbnails.setThumbnailVideo(user.id, made.id, other.video, database)).rejects.toThrow()
  })

  it("refuses a save made from an older version", async () => {
    const { user, videoId } = await personWithVideo()
    const made = await thumbnails.createThumbnail({ owner: user.id, videoId, shape: "wide", layers: words("ONE"), database })
    const saved = await thumbnails.saveThumbnail({ owner: user.id, thumbnailId: made.id, layers: words("TWO"), backgroundColor: "#000000", version: made.version, database })
    expect(saved.version).toBe(made.version + 1)
    await expect(
      thumbnails.saveThumbnail({ owner: user.id, thumbnailId: made.id, layers: words("THREE"), backgroundColor: "#000000", version: made.version, database })
    ).rejects.toThrow(THUMBNAIL_CONFLICT_MESSAGE)
  })
})

describe("the main thumbnail", () => {
  it("keeps one library picture per shape, moving it to the newly starred one", async () => {
    const { user, videoId } = await personWithVideo()
    const first = await thumbnails.createThumbnail({ owner: user.id, videoId, shape: "wide", layers: words("A"), database })
    const second = await thumbnails.createThumbnail({ owner: user.id, videoId, shape: "wide", layers: words("B"), database })
    const starred = await thumbnails.setMainThumbnail(user.id, first.id, true, database)
    expect(starred.is_main).toBe(true)
    expect(starred.picture_url).toMatch(/^https:\/\/files\.test\//)
    const moved = await thumbnails.setMainThumbnail(user.id, second.id, true, database)
    const rows = await database.select().from(videoThumbnails).where(eq(videoThumbnails.videoId, videoId))
    expect(rows.filter((row) => row.isMain).map((row) => row.id)).toEqual([second.id])
    expect(rows.find((row) => row.id === second.id)?.mediaId).toBe(rows.find((row) => row.id === first.id)?.mediaId ?? rows.find((row) => row.id === second.id)?.mediaId)
    expect(moved.picture_url).not.toBeNull()
    expect((await database.select().from(customShellMedia).where(eq(customShellMedia.userId, user.id)))).toHaveLength(1)
  })

  it("takes the library picture away when the star comes off", async () => {
    const { user, videoId } = await personWithVideo()
    const made = await thumbnails.createThumbnail({ owner: user.id, videoId, shape: "wide", layers: words("A"), database })
    await thumbnails.setMainThumbnail(user.id, made.id, true, database)
    const unstarred = await thumbnails.setMainThumbnail(user.id, made.id, false, database)
    expect(unstarred.is_main).toBe(false)
    expect(await database.select().from(customShellMedia).where(eq(customShellMedia.userId, user.id))).toHaveLength(0)
  })

  it("leaves the picture in the library when a timeline uses it", async () => {
    const { user, videoId } = await personWithVideo()
    const made = await thumbnails.createThumbnail({ owner: user.id, videoId, shape: "wide", layers: words("A"), database })
    await thumbnails.setMainThumbnail(user.id, made.id, true, database)
    const [row] = await database.select().from(videoThumbnails).where(eq(videoThumbnails.id, made.id))
    await database
      .update(videoProjectVideos)
      .set({
        timeline: {
          aspect: "16:9",
          tracks: [{ id: "t", muted: false, clips: [{ id: "c", name: "Thumb", kind: "image", mediaId: row.mediaId, startMs: 0, durationMs: 1_000, trimStartMs: 0 }] }],
        },
      })
      .where(eq(videoProjectVideos.id, videoId))
    await thumbnails.setMainThumbnail(user.id, made.id, false, database)
    expect(await database.select().from(customShellMedia).where(eq(customShellMedia.userId, user.id))).toHaveLength(1)
  })

  it("is the video's picture in the Videos tab", async () => {
    const { user, videoId } = await personWithVideo()
    const made = await thumbnails.createThumbnail({ owner: user.id, videoId, shape: "wide", layers: words("A"), database })
    await thumbnails.setMainThumbnail(user.id, made.id, true, database)
    const pictures = await thumbnailsForVideos([{ id: videoId, updatedAt: new Date() }], database)
    expect(pictures.get(videoId)?.url).toMatch(/^https:\/\/files\.test\//)
  })

  it("covers wide exports, except one whose cover was set by hand", async () => {
    const { user, videoId, projectId } = await personWithVideo()
    const job = (id: string, extra: Partial<typeof videoRenderJobs.$inferInsert>) => ({
      id,
      userId: user.id,
      projectId,
      videoId,
      kind: "video",
      status: "ready",
      aspect: "16:9",
      quality: "high",
      timeline: { aspect: "16:9", tracks: [] },
      thumbnailStoragePath: `covers/${id}.jpg`,
      storagePath: `exports/${id}.mp4`,
      fileSize: 1,
      createdAt: now(),
      updatedAt: now(),
      ...extra,
    })
    await database.insert(videoRenderJobs).values([
      job(uuid(), {}),
      job(uuid(), { coverByHand: true }),
      job(uuid(), { aspect: "9:16" }),
    ] as never)
    const made = await thumbnails.createThumbnail({ owner: user.id, videoId, shape: "wide", layers: words("A"), database })
    await thumbnails.setMainThumbnail(user.id, made.id, true, database)
    const covers = await database.select().from(videoRenderJobs).where(eq(videoRenderJobs.videoId, videoId))
    const changed = covers.filter((row) => row.thumbnailStoragePath?.startsWith("video/export-covers/"))
    expect(changed).toHaveLength(1)
    expect(changed[0].aspect).toBe("16:9")
    expect(changed[0].coverByHand).toBe(false)
  })
})

describe("templates", () => {
  it("are offered to everyone on the site, with pictures left as spots", async () => {
    const site = await insertWorkspace(database)
    const maker = await personWithVideo(site.id)
    const colleague = await personWithVideo(site.id)
    const elsewhere = await personWithVideo((await insertWorkspace(database)).id)
    const made = await thumbnails.createThumbnail({
      owner: maker.user.id,
      videoId: maker.videoId,
      shape: "wide",
      layers: [
        { id: "p", type: "image", mediaId: "m", url: "https://x", fit: "cover", x: 0, y: 0, width: 1, height: 1, zIndex: 0 },
        ...words("HELLO"),
      ],
      database,
    })
    await thumbnails.saveThumbnailTemplate(maker.user.id, made.id, "Big words", false, database)
    const seen = (await thumbnails.listProjectThumbnails(colleague.user.id, colleague.projectId, database)).templates
    expect(seen.map((one) => one.name)).toEqual(["Big words"])
    expect(seen[0].layers.map((layer) => layer.type).sort()).toEqual(["spot", "text"])
    expect(seen[0].mine).toBe(false)
    expect((await thumbnails.listProjectThumbnails(elsewhere.user.id, elsewhere.projectId, database)).templates).toHaveLength(0)

    await expect(thumbnails.deleteThumbnailTemplate(colleague.user.id, colleague.projectId, seen[0].id, false, database)).rejects.toThrow(
      THUMBNAIL_TEMPLATE_NOT_FOUND_MESSAGE
    )
    await thumbnails.deleteThumbnailTemplate(colleague.user.id, colleague.projectId, seen[0].id, true, database)
    expect((await thumbnails.listProjectThumbnails(maker.user.id, maker.projectId, database)).templates).toHaveLength(0)
  })

  it("kept to a project show first there and nowhere else, and No project can't keep one", async () => {
    const site = await insertWorkspace(database)
    const maker = await personWithVideo(site.id)
    const made = await thumbnails.createThumbnail({ owner: maker.user.id, videoId: maker.videoId, shape: "wide", layers: words("A"), database })
    await thumbnails.saveThumbnailTemplate(maker.user.id, made.id, "Everyone", false, database)
    await thumbnails.saveThumbnailTemplate(maker.user.id, made.id, "Six City only", true, database)
    const there = (await thumbnails.listProjectThumbnails(maker.user.id, maker.projectId, database)).templates
    expect(there.map((one) => one.name)).toEqual(["Six City only", "Everyone"])
    expect(there[0].project_id).toBe(maker.projectId)
    const other = await createOwnedProject(maker.user.id, "Other", database)
    const elsewhere = (await thumbnails.listProjectThumbnails(maker.user.id, other.project.id, database)).templates
    expect(elsewhere.map((one) => one.name)).toEqual(["Everyone"])
    // A template kept to another project can't be used to start a thumbnail here.
    await expect(
      thumbnails.createThumbnail({ owner: maker.user.id, projectId: other.project.id, shape: "wide", templateId: there[0].id, database })
    ).rejects.toThrow(THUMBNAIL_TEMPLATE_NOT_FOUND_MESSAGE)

    const noProject = await noProjectId(maker.user.id, database)
    const loose = await thumbnails.createThumbnail({ owner: maker.user.id, projectId: noProject, shape: "wide", layers: words("B"), database })
    await expect(thumbnails.saveThumbnailTemplate(maker.user.id, loose.id, "Kept", true, database)).rejects.toThrow(TEMPLATE_NEEDS_PROJECT_MESSAGE)
  })

  it("are updated by their maker or a site admin, and thumbnails made from them stay", async () => {
    const site = await insertWorkspace(database)
    const maker = await personWithVideo(site.id)
    const colleague = await personWithVideo(site.id)
    const made = await thumbnails.createThumbnail({ owner: maker.user.id, videoId: maker.videoId, shape: "wide", layers: words("OLD"), database })
    const template = await thumbnails.saveThumbnailTemplate(maker.user.id, made.id, "Look", false, database)
    const fromIt = await thumbnails.createThumbnail({ owner: maker.user.id, videoId: maker.videoId, shape: "wide", templateId: template.id, database })
    const newer = await thumbnails.createThumbnail({ owner: maker.user.id, videoId: maker.videoId, shape: "wide", layers: words("NEW"), backgroundColor: "#ff0000", database })
    const updated = await thumbnails.updateThumbnailTemplate(maker.user.id, newer.id, template.id, false, database)
    expect(updated).toMatchObject({ name: "Look", background_color: "#ff0000" })
    expect(updated.layers.find((layer) => layer.type === "text")).toMatchObject({ text: "NEW" })
    const kept = (await thumbnails.listProjectThumbnails(maker.user.id, maker.projectId, database)).thumbnails.find((one) => one.id === fromIt.id)
    expect(kept?.layers.find((layer) => layer.type === "text")).toMatchObject({ text: "OLD" })

    const theirs = await thumbnails.createThumbnail({ owner: colleague.user.id, videoId: colleague.videoId, shape: "wide", layers: words("X"), database })
    await expect(thumbnails.updateThumbnailTemplate(colleague.user.id, theirs.id, template.id, false, database)).rejects.toThrow(
      THUMBNAIL_TEMPLATE_NOT_FOUND_MESSAGE
    )
    await thumbnails.updateThumbnailTemplate(colleague.user.id, theirs.id, template.id, true, database)
  })
})

describe("versions (Versions lists only the open thumbnail's own)", () => {
  it("groups a copy and a version made from it under the first thumbnail, and For video lets it go", async () => {
    const { user, projectId } = await personWithVideo()
    const first = await thumbnails.createThumbnail({ owner: user.id, projectId, shape: "wide", layers: words("A"), database })
    const copy = await thumbnails.duplicateThumbnail(user.id, first.id, database)
    const fromCopy = await thumbnails.createThumbnail({ owner: user.id, projectId, shape: "tall", layers: words("B"), sourceThumbnailId: copy.id, database })
    const apart = await thumbnails.createThumbnail({ owner: user.id, projectId, shape: "wide", layers: words("C"), database })
    expect(copy.source_thumbnail_id).toBe(first.id)
    expect(fromCopy.source_thumbnail_id).toBe(first.id)
    const rows = (await thumbnails.listProjectThumbnails(user.id, projectId, database)).thumbnails
    expect(thumbnailGroupOf(rows, copy).map((row) => row.id).sort()).toEqual([first.id, copy.id, fromCopy.id].sort())
    expect(thumbnailGroupOf(rows, apart).map((row) => row.id)).toEqual([apart.id])

    // Another project's thumbnail can't be named as the source.
    const other = await personWithVideo()
    await expect(
      thumbnails.createThumbnail({ owner: other.user.id, projectId: other.projectId, shape: "wide", layers: words("D"), sourceThumbnailId: first.id, database })
    ).rejects.toThrow(THUMBNAIL_NOT_FOUND_MESSAGE)
  })
})

describe("the YouTube upload's Thumbnail box (Main thumbnail fills the YouTube upload)", () => {
  it("gets the starred wide thumbnail of the video an archive item was sent from, and nothing for anyone else", async () => {
    const { user, videoId, projectId } = await personWithVideo()
    const exportId = uuid()
    await database.insert(videoRenderJobs).values({
      id: exportId,
      userId: user.id,
      projectId,
      videoId,
      kind: "video",
      status: "ready",
      aspect: "16:9",
      quality: "high",
      timeline: { aspect: "16:9", tracks: [] },
      storagePath: `exports/${exportId}.mp4`,
      fileSize: 1,
      createdAt: now(),
      updatedAt: now(),
    } as never)
    const itemId = uuid()
    // The archive is the Promo half of the project, under the same id.
    await database.insert(promoProjects).values({ id: projectId, userId: user.id, name: "Trip", createdAt: now(), updatedAt: now() } as never)
    await database.insert(promoArchiveItems).values({ id: itemId, userId: user.id, projectId, kind: "video", source: "video", videoExportId: exportId, createdAt: now(), updatedAt: now() } as never)
    // No starred thumbnail yet: the box stays empty.
    expect(await thumbnails.mainThumbnailForArchiveItem(user.id, itemId, database)).toBeNull()
    const tall = await thumbnails.createThumbnail({ owner: user.id, videoId, shape: "tall", layers: words("T"), database })
    await thumbnails.setMainThumbnail(user.id, tall.id, true, database)
    expect(await thumbnails.mainThumbnailForArchiveItem(user.id, itemId, database)).toBeNull()
    const wide = await thumbnails.createThumbnail({ owner: user.id, videoId, shape: "wide", layers: words("W"), database })
    const starred = await thumbnails.setMainThumbnail(user.id, wide.id, true, database)
    expect(starred.picture_url).toBeTruthy()
    expect(await thumbnails.mainThumbnailForArchiveItem(user.id, itemId, database)).toBe(starred.picture_url)
    const stranger = await insertUser(database)
    expect(await thumbnails.mainThumbnailForArchiveItem(stranger.id, itemId, database)).toBeNull()
  })
})

describe("saved word styles", () => {
  it("are for everyone on the site, and only their maker or an admin deletes one", async () => {
    const site = await insertWorkspace(database)
    const maker = await personWithVideo(site.id)
    const colleague = await personWithVideo(site.id)
    const elsewhere = await personWithVideo((await insertWorkspace(database)).id)
    const layer = withTextLook({ ...newTextLayer("wide", []), text: "THIS ONE TRICK" }, "outline")
    const saved = await styles.saveTextStyle(maker.user.id, "Bold outline", textStyleOf(layer), database)
    const seen = await styles.listTextStyles(colleague.user.id, database)
    expect(seen.map((one) => one.name)).toEqual(["Bold outline"])
    expect(seen[0]).toMatchObject({ mine: false, style: { outlineColor: "#000000", outlineWidth: 12 } })
    expect(await styles.listTextStyles(elsewhere.user.id, database)).toEqual([])
    await expect(styles.deleteTextStyle(colleague.user.id, saved.id, false, database)).rejects.toThrow(TEXT_STYLE_NOT_FOUND_MESSAGE)
    await expect(styles.deleteTextStyle(elsewhere.user.id, saved.id, true, database)).rejects.toThrow(TEXT_STYLE_NOT_FOUND_MESSAGE)
    await styles.deleteTextStyle(maker.user.id, saved.id, false, database)
    expect(await styles.listTextStyles(maker.user.id, database)).toEqual([])
  })
})

describe("a guest sent from Project", () => {
  it("acts as the owner on their project's thumbnail and is refused on another's", async () => {
    const mine = await personWithVideo()
    const theirs = await personWithVideo()
    const ours = await thumbnails.createThumbnail({ owner: mine.user.id, videoId: mine.videoId, shape: "wide", layers: words("A"), database })
    const other = await thumbnails.createThumbnail({ owner: theirs.user.id, videoId: theirs.videoId, shape: "wide", layers: words("B"), database })
    // Only the project is read off a guest sign-in.
    const caller = { user: null, guests: [{ projectId: mine.projectId } as VideoProjectGuestRow] }
    const actor = await thumbnails.actorForThumbnail(caller, ours.id, database)
    expect(actor.userId).toBe(mine.user.id)
    await expect(thumbnails.actorForThumbnail(caller, other.id, database)).rejects.toThrow()
    await expect(thumbnails.actorForThumbnail(caller, "no-such-thumbnail", database)).rejects.toThrow(THUMBNAIL_NOT_FOUND_MESSAGE)
  })
})

