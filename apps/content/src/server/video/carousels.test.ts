import { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
  CAROUSEL_CONFLICT_MESSAGE,
  CAROUSEL_NOT_FOUND_MESSAGE,
} from "@/lib/video/carousel-schema"
import { makeTestCarousel, testCarouselProjectId } from "@/server/video/carousel-test-support"
import { type CustomShellDb } from "@/server/db"
import { type CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import {
  deleteOwnedCarousels,
  duplicateOwnedCarousel,
  getOwnedCarouselDetail,
  keepRefusedCarousel,
  listProjectCarousels,
  writeCarousel,
} from "@/server/video/carousels"
import { videoCarousels } from "@/server/video/schema"

let client: PGlite
let database: CustomShellDb
let user: CustomShellUser

beforeEach(async () => {
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  user = await insertUser(database)
})

afterEach(async () => {
  await client.close()
})

describe("carousels", () => {
  it("creates a validated starter carousel at version 1", async () => {
    const created = await makeTestCarousel(
      user.id,
      "  Swipe   post  ",
      database
    )
    expect(created.name).toBe("Swipe post")
    expect(created.format).toBe("4:5")
    expect(created.slide_count).toBe(1)
    expect(created.version).toBe(1)

    const detail = await getOwnedCarouselDetail(user.id, created.id, database)
    expect(detail.slides[0].items[0]).toMatchObject({ type: "text" })
  })

  it("saves only validated slides and keeps format beside them", async () => {
    const created = await makeTestCarousel(user.id, "Post", database)
    const detail = await getOwnedCarouselDetail(user.id, created.id, database)
    const saved = await writeCarousel(
      user.id,
      created.id,
      {
        slides: detail.slides,
        format: "1:1",
        caption: "Read the full story.",
        expectedVersion: detail.version,
      },
      database
    )
    expect(saved.format).toBe("1:1")
    expect(saved.version).toBe(2)

    await expect(
      writeCarousel(
        user.id,
        created.id,
        {
          slides: [{ nope: true }] as never,
          format: "4:5",
          caption: "",
          expectedVersion: saved.version,
        },
        database
      )
    ).rejects.toThrow()
  })

  it("refuses a stale tab without overwriting the newer save", async () => {
    const created = await makeTestCarousel(user.id, "Post", database)
    const detail = await getOwnedCarouselDetail(user.id, created.id, database)
    await writeCarousel(
      user.id,
      created.id,
      {
        slides: detail.slides,
        format: "1:1",
        caption: "First tab",
        expectedVersion: detail.version,
      },
      database
    )
    await expect(
      writeCarousel(
        user.id,
        created.id,
        {
          slides: detail.slides,
          format: "9:16",
          caption: "Second tab",
          expectedVersion: detail.version,
        },
        database
      )
    ).rejects.toThrowError(CAROUSEL_CONFLICT_MESSAGE)

    const [row] = await database
      .select()
      .from(videoCarousels)
      .where(eq(videoCarousels.id, created.id))
    expect(row.format).toBe("1:1")
    expect(row.caption).toBe("First tab")
  })

  it("keeps every read and write inside its owner", async () => {
    const stranger = await insertUser(database)
    const theirs = await makeTestCarousel(stranger.id, "Theirs", database)
    await expect(
      getOwnedCarouselDetail(user.id, theirs.id, database)
    ).rejects.toThrowError(CAROUSEL_NOT_FOUND_MESSAGE)
    expect(
      (await deleteOwnedCarousels(user.id, [theirs.id], database)).deleted_ids
    ).toEqual([])
  })

  it("duplicates into an independent version-1 document", async () => {
    const created = await makeTestCarousel(user.id, "Post", database)
    const copy = await duplicateOwnedCarousel(
      user.id,
      created.id,
      undefined,
      database
    )
    expect(copy.name).toBe("Post copy")
    expect(copy.id).not.toBe(created.id)
    expect(copy.version).toBe(1)
    expect(copy.slide_count).toBe(created.slide_count)
  })

  it("keeps a refused window's work as a carousel of its own", async () => {
    const created = await makeTestCarousel(user.id, "Post", database)
    const opened = await getOwnedCarouselDetail(user.id, created.id, database)
    const [slide] = opened.slides
    const copy = await keepRefusedCarousel(
      user.id,
      created.id,
      { slides: [{ ...slide, title: "Mine" }], format: "9:16", caption: "My caption" },
      database
    )
    expect(copy).toMatchObject({
      name: "Post (unsaved edits)",
      format: "9:16",
      version: 1,
      carousel_project_id: created.carousel_project_id,
    })
    const kept = await getOwnedCarouselDetail(user.id, copy.id, database)
    expect(kept.slides[0].title).toBe("Mine")
    expect(kept.caption).toBe("My caption")
    const original = await getOwnedCarouselDetail(user.id, created.id, database)
    expect(original).toMatchObject({ slides: opened.slides, format: "4:5", version: 1 })
  })

  it("keeps nothing for a carousel that is someone else's", async () => {
    const stranger = await insertUser(database)
    const theirs = await makeTestCarousel(stranger.id, "Theirs", database)
    const { slides, caption, format } = await getOwnedCarouselDetail(stranger.id, theirs.id, database)
    await expect(
      keepRefusedCarousel(user.id, theirs.id, { slides, caption, format }, database)
    ).rejects.toThrowError(CAROUSEL_NOT_FOUND_MESSAGE)
    expect(await database.select().from(videoCarousels)).toHaveLength(1)
  })

  it("copies into another shape and leaves the original alone", async () => {
    const created = await makeTestCarousel(user.id, "Post", database)
    const before = await getOwnedCarouselDetail(user.id, created.id, database)
    const copy = await duplicateOwnedCarousel(
      user.id,
      created.id,
      "9:16",
      database
    )
    expect(copy).toMatchObject({ name: "Post 9:16", format: "9:16" })

    // The starter hook is 0.2 of a 1350 slide: 270 pixels, centred at 0.7.
    const story = await getOwnedCarouselDetail(user.id, copy.id, database)
    const moved = story.slides[0].items[0]
    expect(moved.height * 1920).toBeCloseTo(270)
    expect(moved.y + moved.height / 2).toBeCloseTo(0.7)
    expect(moved.id).not.toBe(before.slides[0].items[0].id)

    const original = await getOwnedCarouselDetail(user.id, created.id, database)
    expect(original.format).toBe("4:5")
    expect(original.slides).toEqual(before.slides)
    expect(original.version).toBe(before.version)

    const stranger = await insertUser(database)
    await expect(
      duplicateOwnedCarousel(stranger.id, created.id, "1:1", database)
    ).rejects.toThrowError(CAROUSEL_NOT_FOUND_MESSAGE)
  })

  it("lists only the owner's carousels", async () => {
    await makeTestCarousel(user.id, "100% useful", database)
    await makeTestCarousel(user.id, "Another post", database)
    const stranger = await insertUser(database)
    await makeTestCarousel(stranger.id, "100% theirs", database)

    const result = await listProjectCarousels({
      userId: user.id,
      projectId: await testCarouselProjectId(user.id, database),
      database,
    })
    expect(result.carousels.map((item) => item.name).sort()).toEqual(["100% useful", "Another post"])
  })
})
