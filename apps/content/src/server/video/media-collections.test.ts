import { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
  COLLECTION_NAME_TAKEN_MESSAGE,
} from "@/lib/video/media-collections"
import { makeTestCarousel } from "@/server/video/carousel-test-support"
import { now, uuid } from "@/server/auth/security"
import { type CustomShellDb } from "@/server/db"
import { customShellMedia, type CustomShellUser } from "@/server/schema"
import {
  createTestDatabase,
  insertUser,
  insertWorkspace,
} from "@/server/test-support"
import {
  addMediaToOwnedCollection,
  createOwnedCollection,
  deleteOwnedCollection,
  listOwnedCollections,
  removeMediaFromOwnedCollection,
  renameOwnedCollection,
} from "@/server/video/media-collections"
import {
  attachMediaToScope,
  attachPastedMediaToProject,
  deleteMediaFromScope,
  findRepeatUploads,
  listVideoMedia,
  retryOwnedMediaPreparation,
} from "@/server/video/media-list"
import { inFilmedOrder } from "@/lib/video/media-layout"
import { createVideo, writeVideoTimeline } from "@/server/video/project-videos"
import { createOwnedProject } from "@/server/video/projects"
import {
  videoMediaCollectionItems,
  videoMediaFilmstrips,
  videoMediaProxies,
  videoMediaRecordedDates,
  videoMediaVideoOrigins,
  videoMediaWaveforms,
} from "@/server/video/schema"

let client: PGlite
let database: CustomShellDb
let user: CustomShellUser
let workspaceId: string

// serializeMedia builds public URLs, which need the R2 base — same pattern as
// the shell's own tests.
const hadOriginalR2PublicUrl = Object.prototype.hasOwnProperty.call(
  process.env,
  "CUSTOM_SHELL_R2_PUBLIC_URL"
)
const originalR2PublicUrl = process.env.CUSTOM_SHELL_R2_PUBLIC_URL

beforeEach(async () => {
  process.env.CUSTOM_SHELL_R2_PUBLIC_URL = "https://video-media.example.test"
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  user = await insertUser(database)
  workspaceId = (await insertWorkspace(database, { userId: user.id })).id
})

afterEach(async () => {
  await client.close()
  if (hadOriginalR2PublicUrl) {
    process.env.CUSTOM_SHELL_R2_PUBLIC_URL = originalR2PublicUrl
  } else {
    delete process.env.CUSTOM_SHELL_R2_PUBLIC_URL
  }
})

async function insertMedia(
  ownerId: string,
  overrides: Partial<typeof customShellMedia.$inferInsert> = {}
) {
  const timestamp = now()
  const [row] = await database
    .insert(customShellMedia)
    .values({
      id: uuid(),
      workspaceId,
      userId: ownerId,
      filename: `${uuid()}.mp4`,
      originalName: "clip.mp4",
      fileSize: 1000,
      mimeType: "video/mp4",
      fileType: "video",
      storagePath: `${ownerId}/${uuid()}.mp4`,
      createdAt: timestamp,
      updatedAt: timestamp,
      ...overrides,
    })
    .returning()
  return row
}

describe("collections", () => {
  it("lists by name and counts items", async () => {
    const beta = await createOwnedCollection(user.id, "beta", database)
    await createOwnedCollection(user.id, "Alpha", database)
    const media = await insertMedia(user.id)
    await addMediaToOwnedCollection(user.id, beta.id, [media.id], database)

    const listed = await listOwnedCollections(user.id, database)
    expect(listed.map((c) => c.name)).toEqual(["Alpha", "beta"])
    expect(listed[1].item_count).toBe(1)
  })

  it("refuses a name that only differs by case or spacing", async () => {
    await createOwnedCollection(user.id, "B-roll", database)
    await expect(
      createOwnedCollection(user.id, "  b-roll  ", database)
    ).rejects.toThrowError(COLLECTION_NAME_TAKEN_MESSAGE)
  })

  it("refuses renaming onto a taken name", async () => {
    await createOwnedCollection(user.id, "Hooks", database)
    const other = await createOwnedCollection(user.id, "Logos", database)
    await expect(
      renameOwnedCollection(user.id, other.id, "hooks", database)
    ).rejects.toThrowError(COLLECTION_NAME_TAKEN_MESSAGE)
  })

  it("deleting a collection detaches media without destroying it", async () => {
    const collection = await createOwnedCollection(user.id, "Hooks", database)
    const media = await insertMedia(user.id)
    await addMediaToOwnedCollection(user.id, collection.id, [media.id], database)

    await deleteOwnedCollection(user.id, collection.id, database)

    const items = await database.select().from(videoMediaCollectionItems)
    expect(items).toEqual([])
    const survivors = await database
      .select()
      .from(customShellMedia)
      .where(eq(customShellMedia.id, media.id))
    expect(survivors).toHaveLength(1)
  })

  it("never attaches media the caller does not own", async () => {
    const stranger = await insertUser(database)
    const strangersMedia = await insertMedia(stranger.id)
    const collection = await createOwnedCollection(user.id, "Mine", database)

    const result = await addMediaToOwnedCollection(
      user.id,
      collection.id,
      [strangersMedia.id],
      database
    )
    expect(result.added_count).toBe(0)
  })

  it("adding twice is harmless and says so", async () => {
    const collection = await createOwnedCollection(user.id, "Hooks", database)
    const media = await insertMedia(user.id)
    await addMediaToOwnedCollection(user.id, collection.id, [media.id], database)
    const again = await addMediaToOwnedCollection(
      user.id,
      collection.id,
      [media.id],
      database
    )
    expect(again.added_count).toBe(0)
  })

  it("removes membership and reports the honest count", async () => {
    const collection = await createOwnedCollection(user.id, "Hooks", database)
    const media = await insertMedia(user.id)
    await addMediaToOwnedCollection(user.id, collection.id, [media.id], database)
    const removed = await removeMediaFromOwnedCollection(
      user.id,
      collection.id,
      [media.id],
      database
    )
    expect(removed.removed_count).toBe(1)
  })
})

describe("the media list with video extras", () => {
  it("keeps project and carousel media on their own editor shelves", async () => {
    const { project } = await createOwnedProject(user.id, "Project", database)
    const carousel = await makeTestCarousel(user.id, "Carousel", database)
    const projectMedia = await insertMedia(user.id)
    const carouselMedia = await insertMedia(user.id)
    await insertMedia(user.id)

    await attachMediaToScope(
      user.id,
      { type: "project", id: project.id },
      projectMedia.id,
      database
    )
    await attachMediaToScope(
      user.id,
      { type: "carousel", id: carousel.id },
      carouselMedia.id,
      database
    )

    const projectList = await listVideoMedia({
      userId: user.id,
      scope: { type: "project", id: project.id },
      database,
    })
    const carouselList = await listVideoMedia({
      userId: user.id,
      scope: { type: "carousel", id: carousel.id },
      database,
    })

    expect(projectList.media.map((item) => item.id)).toEqual([projectMedia.id])
    expect(carouselList.media.map((item) => item.id)).toEqual([carouselMedia.id])
  })

  it("refuses to attach media or documents owned by another person", async () => {
    const stranger = await insertUser(database)
    const { project } = await createOwnedProject(user.id, "Project", database)
    const { project: theirProject } = await createOwnedProject(stranger.id, "Private", database)
    const mine = await insertMedia(user.id)
    const theirs = await insertMedia(stranger.id)

    await expect(
      attachMediaToScope(
        user.id,
        { type: "project", id: theirProject.id },
        mine.id,
        database
      )
    ).rejects.toThrowError("Project not found")
    await expect(
      attachMediaToScope(
        user.id,
        { type: "project", id: project.id },
        theirs.id,
        database
      )
    ).rejects.toThrowError("Media not found")
    await expect(
      listVideoMedia({
        userId: user.id,
        scope: { type: "project", id: theirProject.id },
        database,
      })
    ).rejects.toThrowError("Project not found")
  })

  it("keeps media already used by an older project visible", async () => {
    const made = await createOwnedProject(user.id, "Project", database)
    const project = made.project
    const used = await insertMedia(user.id)
    // A clip on the project's one video puts its file on the project's shelf.
    await writeVideoTimeline(
      user.id,
      made.video,
      {
        aspect: "9:16",
        tracks: [
          {
            id: "track-1",
            muted: false,
            clips: [
              {
                id: "clip-1",
                kind: "video",
                name: "Used clip",
                startMs: 0,
                durationMs: 1_000,
                trimStartMs: 0,
                mediaId: used.id,
              },
            ],
          },
        ],
      },
      1,
      database
    )

    const listed = await listVideoMedia({
      userId: user.id,
      scope: { type: "project", id: project.id },
      database,
    })
    expect(listed.media.map((item) => item.id)).toEqual([used.id])
  })

  it("shows one video's own files under This video: added from it, or on its timeline", async () => {
    const made = await createOwnedProject(user.id, "Project", database)
    const other = await createVideo(user.id, made.project.id, {}, database)
    const addedHere = await insertMedia(user.id)
    const onTimeline = await insertMedia(user.id, { fileType: "audio", mimeType: "audio/mpeg" })
    const addedThere = await insertMedia(user.id)
    const projectOnly = await insertMedia(user.id)
    const scope = { type: "project" as const, id: made.project.id, videoId: made.video }
    await attachMediaToScope(user.id, scope, addedHere.id, database)
    await attachMediaToScope(user.id, { ...scope, videoId: other.id }, addedThere.id, database)
    await attachMediaToScope(user.id, { type: "project", id: made.project.id }, projectOnly.id, database)
    await attachMediaToScope(user.id, { type: "project", id: made.project.id }, onTimeline.id, database)
    await writeVideoTimeline(
      user.id,
      made.video,
      {
        aspect: "9:16",
        tracks: [
          {
            id: "track-1",
            muted: false,
            clips: [
              { id: "clip-1", kind: "audio", name: "Song", startMs: 0, durationMs: 1_000, trimStartMs: 0, mediaId: onTimeline.id },
            ],
          },
        ],
      },
      1,
      database
    )

    const listed = await listVideoMedia({ userId: user.id, scope, thisVideoOnly: true, withCounts: true, database })
    expect(new Set(listed.media.map((item) => item.id))).toEqual(new Set([addedHere.id, onTimeline.id]))
    expect(listed.collection_counts?.this_video).toBe(2)
    expect(listed.collection_counts?.all).toBe(4)
    // The types still apply, to the list and to the count.
    const sounds = await listVideoMedia({ userId: user.id, scope, thisVideoOnly: true, fileTypes: ["audio"], withCounts: true, database })
    expect(sounds.media.map((item) => item.id)).toEqual([onTimeline.id])
    expect(sounds.collection_counts?.this_video).toBe(1)
    // The other video sees only the file added from it.
    const there = await listVideoMedia({ userId: user.id, scope: { ...scope, videoId: other.id }, thisVideoOnly: true, database })
    expect(there.media.map((item) => item.id)).toEqual([addedThere.id])
  })

  it("never takes another project's video for This video", async () => {
    const mine = await createOwnedProject(user.id, "Mine", database)
    const elsewhere = await createOwnedProject(user.id, "Elsewhere", database)
    const file = await insertMedia(user.id)
    // Attached here while naming a video of another project: the file joins, the video is not recorded.
    await attachMediaToScope(user.id, { type: "project", id: mine.project.id, videoId: elsewhere.video }, file.id, database)
    expect(await database.select().from(videoMediaVideoOrigins)).toEqual([])
    // And an origin row for that other video never shows it here.
    await database.insert(videoMediaVideoOrigins).values({ videoId: elsewhere.video, mediaId: file.id, createdAt: now() })
    const listed = await listVideoMedia({
      userId: user.id,
      scope: { type: "project", id: mine.project.id, videoId: elsewhere.video },
      thisVideoOnly: true,
      withCounts: true,
      database,
    })
    expect(listed.media).toEqual([])
    expect(listed.collection_counts?.this_video).toBe(0)
    expect(listed.collection_counts?.all).toBe(1)
  })

  it("deletes media from an editor only when it belongs to that shelf", async () => {
    const { project } = await createOwnedProject(user.id, "Project", database)
    const attached = await insertMedia(user.id)
    const unattached = await insertMedia(user.id)
    await attachMediaToScope(
      user.id,
      { type: "project", id: project.id },
      attached.id,
      database
    )
    const deleteRows: typeof import("@/server/media/library").deleteMediaAsAdmin =
      async (mediaIds, targetDatabase = database) => {
        const deleted = await targetDatabase
          .delete(customShellMedia)
          .where(eq(customShellMedia.id, mediaIds[0]))
          .returning({ id: customShellMedia.id })
        // Nothing in this test is protected by email already sent.
        return { deletedCount: deleted.length, protectedCount: 0 }
      }

    await expect(
      deleteMediaFromScope(
        user.id,
        { type: "project", id: project.id },
        unattached.id,
        database,
        deleteRows
      )
    ).rejects.toThrowError("Media not found")
    await deleteMediaFromScope(
      user.id,
      { type: "project", id: project.id },
      attached.id,
      database,
      deleteRows
    )

    const remaining = await database
      .select({ id: customShellMedia.id })
      .from(customShellMedia)
      .where(eq(customShellMedia.userId, user.id))
    expect(remaining.map((row) => row.id)).toEqual([unattached.id])
  })

  it("filters to one collection, to Uncollected, or not at all", async () => {
    const collection = await createOwnedCollection(user.id, "Hooks", database)
    const inCollection = await insertMedia(user.id)
    const loose = await insertMedia(user.id)
    await addMediaToOwnedCollection(
      user.id,
      collection.id,
      [inCollection.id],
      database
    )

    const everything = await listVideoMedia({ userId: user.id, database })
    expect(everything.media).toHaveLength(2)

    const members = await listVideoMedia({
      userId: user.id,
      collectionId: collection.id,
      database,
    })
    expect(members.media.map((m) => m.id)).toEqual([inCollection.id])

    const uncollected = await listVideoMedia({
      userId: user.id,
      collectionId: null,
      database,
    })
    expect(uncollected.media.map((m) => m.id)).toEqual([loose.id])
  })

  it("filters to several types and counts each Collection row", async () => {
    const collection = await createOwnedCollection(user.id, "B-roll", database)
    const video = await insertMedia(user.id)
    const sound = await insertMedia(user.id, {
      fileType: "audio",
      mimeType: "audio/mpeg",
    })
    await insertMedia(user.id, { fileType: "image", mimeType: "image/png" })
    await addMediaToOwnedCollection(
      user.id,
      collection.id,
      [video.id],
      database
    )

    const listed = await listVideoMedia({
      userId: user.id,
      fileTypes: ["video", "audio"],
      collectionId: collection.id,
      withCounts: true,
      database,
    })
    expect(listed.media.map((m) => m.id)).toEqual([video.id])
    // The counts ignore the picked collection but keep the types, so the
    // image is in none of them.
    expect(listed.collection_counts).toEqual({
      all: 2,
      uncollected: 1,
      this_video: 0,
      by_collection: { [collection.id]: 1 },
    })
    expect(
      (await listVideoMedia({ userId: user.id, database })).collection_counts
    ).toBeUndefined()
    expect(sound.fileType).toBe("audio")
  })

  it("never shows another person's media", async () => {
    const stranger = await insertUser(database)
    await insertMedia(stranger.id)
    const mine = await insertMedia(user.id)

    const listed = await listVideoMedia({ userId: user.id, database })
    expect(listed.media.map((m) => m.id)).toEqual([mine.id])
  })

  it("searches by name with wildcards kept literal", async () => {
    await insertMedia(user.id, { originalName: "gym-hook.mp4" })
    await insertMedia(user.id, { originalName: "other.mp4" })

    const hits = await listVideoMedia({
      userId: user.id,
      search: "gym-hook",
      database,
    })
    expect(hits.media).toHaveLength(1)

    const literal = await listVideoMedia({
      userId: user.id,
      search: "%",
      database,
    })
    expect(literal.media).toHaveLength(0)
  })

  it("falls back to the original file until a proxy is ready", async () => {
    await insertMedia(user.id)
    const listed = await listVideoMedia({ userId: user.id, database })
    expect(listed.media[0].playback_url).toBe(listed.media[0].url)
    expect(listed.media[0].proxy_status).toBeNull()
  })

  it("puts pasted files on the new project's shelf and names the missing ones", async () => {
    const stranger = await insertUser(database)
    const { project } = await createOwnedProject(user.id, "Project", database)
    const mine = await insertMedia(user.id)
    const theirs = await insertMedia(stranger.id)
    const deletedId = uuid()

    const result = await attachPastedMediaToProject(
      user.id,
      project.id,
      [mine.id, theirs.id, deletedId, mine.id],
      database
    )

    expect(result.missingMediaIds).toEqual([theirs.id, deletedId])
    const shelf = await listVideoMedia({
      userId: user.id,
      scope: { type: "project", id: project.id },
      database,
    })
    expect(shelf.media.map((item) => item.id)).toEqual([mine.id])

    // Pasting the same file again is not an error.
    await expect(
      attachPastedMediaToProject(user.id, project.id, [mine.id], database)
    ).resolves.toEqual({ missingMediaIds: [] })
  })

  it("refuses to paste into somebody else's project", async () => {
    const stranger = await insertUser(database)
    const { project: theirProject } = await createOwnedProject(stranger.id, "Private", database)
    const mine = await insertMedia(user.id)

    await expect(
      attachPastedMediaToProject(user.id, theirProject.id, [mine.id], database)
    ).rejects.toThrowError("Project not found")
  })
})

describe("trying a failed file again", () => {
  async function insertJobs(
    mediaId: string,
    proxy: string,
    filmstrip: string
  ) {
    const timestamp = now()
    const job = (status: string) => ({
      mediaId,
      status,
      attempts: 3,
      error: status === "error" ? "Generation failed" : null,
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    await database
      .insert(videoMediaProxies)
      .values({ ...job(proxy), profile: "h264-720p" })
    await database
      .insert(videoMediaFilmstrips)
      .values({ ...job(filmstrip), profile: "jpeg-160h-v1" })
  }

  it("queues only the part that failed, with its tries reset", async () => {
    const media = await insertMedia(user.id)
    await insertJobs(media.id, "error", "generating")

    await retryOwnedMediaPreparation(user.id, media.id, database)

    const [proxy] = await database
      .select()
      .from(videoMediaProxies)
      .where(eq(videoMediaProxies.mediaId, media.id))
    expect(proxy).toMatchObject({ status: "queued", attempts: 0, error: null })
    const [filmstrip] = await database
      .select()
      .from(videoMediaFilmstrips)
      .where(eq(videoMediaFilmstrips.mediaId, media.id))
    expect(filmstrip).toMatchObject({ status: "generating", attempts: 3 })

    const listed = await listVideoMedia({ userId: user.id, database })
    expect(listed.media[0]).toMatchObject({
      proxy_status: "queued",
      filmstrip_status: "generating",
    })
  })

  it("refuses somebody else's file and leaves it failed", async () => {
    const stranger = await insertUser(database)
    const theirs = await insertMedia(stranger.id)
    await insertJobs(theirs.id, "error", "error")

    await expect(
      retryOwnedMediaPreparation(user.id, theirs.id, database)
    ).rejects.toThrowError("Media not found")
    const [proxy] = await database
      .select()
      .from(videoMediaProxies)
      .where(eq(videoMediaProxies.mediaId, theirs.id))
    expect(proxy.status).toBe("error")
  })
})

describe("the Media panel's order, lengths and repeat uploads (Polish/14)", () => {
  async function onShelf(projectId: string, overrides: Partial<typeof customShellMedia.$inferInsert>) {
    const media = await insertMedia(user.id, overrides)
    await attachMediaToScope(user.id, { type: "project", id: projectId }, media.id, database)
    return media
  }

  it("lists in filming order, a day alone counting from its start, a camera's numbers breaking a tie, files with no date last", async () => {
    const { project } = await createOwnedProject(user.id, "Walk", database)
    const undated = await onShelf(project.id, { originalName: "screen.mov" })
    const second = await onShelf(project.id, { originalName: "DJI_0005.MP4" })
    const first = await onShelf(project.id, { originalName: "DJI_0004.MP4" })
    const sameMoment = await onShelf(project.id, { originalName: "DJI_0006.MP4" })
    const onlyDay = await onShelf(project.id, { originalName: "phone.mp4" })
    await database.insert(videoMediaRecordedDates).values([
      { mediaId: first.id, recordedAt: "2026-12-04T20:00:00.000Z", readAt: new Date() },
      { mediaId: second.id, recordedAt: "2026-12-04T20:05:00.000Z", readAt: new Date() },
      { mediaId: sameMoment.id, recordedAt: "2026-12-04T20:05:00.000Z", readAt: new Date() },
      // A day earlier than the camera's files, so a name sort alone could not pass this.
      { mediaId: onlyDay.id, recordedOn: "2026-12-03", readAt: new Date() },
    ])

    const filmed = await listVideoMedia({ userId: user.id, scope: { type: "project", id: project.id }, order: "filmed", database })
    expect(filmed.media.map((item) => item.original_name)).toEqual([
      "phone.mp4",
      "DJI_0004.MP4",
      "DJI_0005.MP4",
      "DJI_0006.MP4",
      "screen.mov",
    ])
    // A drag of several files is put in order in the browser, by the same rule.
    expect(inFilmedOrder([...filmed.media].reverse()).map((item) => item.id)).toEqual(filmed.media.map((item) => item.id))
    const newest = await listVideoMedia({ userId: user.id, scope: { type: "project", id: project.id }, database })
    expect(newest.media[0].id).toBe(onlyDay.id)
    expect(newest.media.at(-1)?.id).toBe(undated.id)
  })

  it("reads a video's length from its smooth copy and a sound's from its wave, and gives a picture none", async () => {
    const video = await insertMedia(user.id, { originalName: "walk.mp4" })
    const sound = await insertMedia(user.id, { originalName: "song.mp3", fileType: "audio", mimeType: "audio/mpeg" })
    await insertMedia(user.id, { originalName: "still.jpg", fileType: "image", mimeType: "image/jpeg" })
    const timestamp = now()
    await database
      .insert(videoMediaProxies)
      .values({ mediaId: video.id, status: "generating", profile: "h264-720p", durationMs: 252_000, createdAt: timestamp, updatedAt: timestamp })
    await database.insert(videoMediaWaveforms).values({
      mediaId: sound.id,
      status: "ready",
      profile: "u8-peaks-25ps-v1",
      peaks: "AA==",
      pointCount: 1,
      durationMs: 61_000,
      createdAt: timestamp,
      updatedAt: timestamp,
    })

    const listed = await listVideoMedia({ userId: user.id, database })
    const lengths = Object.fromEntries(listed.media.map((item) => [item.original_name, item.duration_ms]))
    expect(lengths).toEqual({ "walk.mp4": 252_000, "song.mp3": 61_000, "still.jpg": undefined })
  })

  it("finds files already in the project by the same name and size, and nowhere else", async () => {
    const { project } = await createOwnedProject(user.id, "Walk", database)
    const { project: other } = await createOwnedProject(user.id, "Other", database)
    await onShelf(project.id, { originalName: "DJI_0005.MP4", fileSize: 4_000 })
    await onShelf(other.id, { originalName: "DJI_0009.MP4", fileSize: 9_000 })

    const repeats = await findRepeatUploads(
      user.id,
      project.id,
      [
        { name: "DJI_0005.MP4", size: 4_000 },
        { name: "DJI_0005.MP4", size: 4_001 },
        { name: "DJI_0009.MP4", size: 9_000 },
        { name: "new.mp4", size: 10 },
      ],
      database
    )
    expect(repeats).toEqual(["DJI_0005.MP4"])
  })
})
