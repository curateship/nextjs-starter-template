import type { PGlite } from "@electric-sql/pglite"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { blankListingHours } from "@/lib/directory/listing-details"
import { awardFilterCounts, createAward, listAwards, matchingAwardIds, setAwardsStatus } from "@/server/directory/awards"
import { createCategory } from "@/server/directory/categories"
import { categoryIdsFor, setContentCategories } from "@/server/directory/content-categories"
import { createListingType } from "@/server/directory/listing-types"
import { createListing, listingFilterCounts, listListings, matchingListingIds, setListingsType, updateListing } from "@/server/directory/listings"
import { LISTING_CONTENT_TYPE } from "@/server/directory/schema"
import { createEvent, eventFilterCounts, listEvents, matchingEventIds, updateEvent } from "@/server/events/events"
import { createFestival, festivalFilterCounts, listFestivals, matchingFestivalIds } from "@/server/events/festivals"
import { EVENT_CONTENT_TYPE } from "@/server/events/schema"
import { createPostKind } from "@/server/posts/kinds"
import { createPost, findPostContent, listPosts, matchingPostIds, postFilterCounts } from "@/server/posts/posts"
import { setPostsCategories, setPostsKind, setPostsStatus } from "@/server/posts/publishing"
import { POST_CONTENT_TYPE } from "@/server/posts/schema"
import { createPromotion, listPromotions, matchingPromotionIds, promotionFilterCounts } from "@/server/promotions/promotions"
import { createTestDatabase, insertUser, insertWorkspace, type TestDatabase } from "@/server/test-support"

/**
 * What Select's "everything that matches" and Filter's counts promise on each
 * list (task polish/41, Parts 41 and 77): the ids are the list's own rows over
 * all its pages, and a choice's count is how long the list gets when it is
 * picked. Another site's records are in neither.
 */

let client: PGlite
let database: TestDatabase
let site: string
let other: string
let food: string
let music: string
beforeAll(async () => {
  const made = await createTestDatabase()
  client = made.client
  database = made.db
  site = (await insertWorkspace(database, { name: "Alpha" })).id
  other = (await insertWorkspace(database, { name: "Beta" })).id
  food = (await createCategory(site, { name: "Food" }, database)).id
  music = (await createCategory(site, { name: "Music" }, database)).id
})
afterAll(() => client.close())

const sorted = (ids: string[]) => [...ids].sort()
const idsOf = (rows: { id: string }[]) => sorted(rows.map((row) => row.id))

describe("listings", () => {
  it("ticks what the list finds, and counts each choice as the list would", async () => {
    const cafe = (await createListingType(site, { name: "Cafe", color: "red" }, database)).id
    const make = async (title: string, at = site, categories: string[] = []) => {
      const { id } = await createListing(at, { title }, database)
      await updateListing(at, id, { status: "published" }, database)
      if (categories.length) await setContentCategories(at, LISTING_CONTENT_TYPE, id, categories, database)
      return id
    }
    const [one, two, three] = [await make("Cafe One", site, [food, music]), await make("Cafe Two", site, [food]), await make("Hall", site, [music])]
    await make("Cafe Away", other)
    await createListing(site, { title: "Cafe Draft" }, database)
    await setListingsType(site, [one, two], cafe, database)

    const query = { status: "published" as const }
    expect(sorted(await matchingListingIds(site, query, database))).toEqual(sorted([one, two, three]))
    expect(sorted(await matchingListingIds(site, { ...query, search: "cafe", categoryId: food }, database))).toEqual(sorted([one, two]))

    // Its own filter is off while it is counted, and the others stay on.
    const counts = await listingFilterCounts(site, { ...query, typeId: cafe, categoryId: music }, database)
    expect(counts.category).toEqual({ [food]: 2, [music]: 1 })
    expect(counts.type).toEqual({ [cafe]: 1, "": 1 })
    expect(counts.people).toEqual({ none: 1 })
    for (const gap of Object.keys(counts.gap) as never[]) {
      const found = await listListings(site, { ...query, typeId: cafe, categoryId: music, gap }, database)
      expect([gap, counts.gap[gap]]).toEqual([gap, found.total])
    }
  })
})

describe("events and festivals", () => {
  it("keeps to the tab, and counts festivals, categories and who can find it", async () => {
    const taste = await createFestival(site, { title: "Taste" }, database)
    await createFestival(other, { title: "Away" }, database)
    const make = async (title: string, startDate: string, more: Parameters<typeof updateEvent>[2] = {}) => {
      const { id } = await createEvent(site, { title, when: { startDate, startTime: "18:00" } }, database)
      await updateEvent(site, id, { status: "published", ...more }, database)
      return id
    }
    const market = await make("Market", "2099-05-01")
    const jazz = await make("Jazz", "2099-05-02", { visibility: "private" })
    await make("Old market", "2020-05-01")
    await setContentCategories(site, EVENT_CONTENT_TYPE, market, [food], database)

    const query = { tab: "upcoming" as const }
    expect(sorted(await matchingEventIds(site, query, database))).toEqual(idsOf((await listEvents(site, query, database)).events))
    expect(await matchingEventIds(site, { ...query, visibility: "private" }, database)).toEqual([jazz])
    expect(await eventFilterCounts(site, query, database)).toEqual({
      category: { [food]: 1 },
      festival: { "": 2 },
      visibility: { public: 1, private: 1 },
    })
    expect((await eventFilterCounts(site, { ...query, categoryId: food }, database)).visibility).toEqual({ public: 1 })

    expect(await matchingFestivalIds(site, {}, database)).toEqual(idsOf((await listFestivals(site, {}, database)).festivals))
    expect(await matchingFestivalIds(site, { status: "published" }, database)).toEqual([])
    expect(await festivalFilterCounts(site, { search: taste.title }, database)).toEqual({ status: { draft: 1 } })
  })
})

describe("posts", () => {
  it("ticks what the list finds, and counts types and categories", async () => {
    const guide = (await createPostKind(site, { name: "Guide", color: "red" }, database)).id
    const first = await createPost(site, { title: "Best bakeries" }, database)
    const second = await createPost(site, { title: "Best patios" }, database)
    await createPost(other, { title: "Best away" }, database)
    await setPostsKind(site, [first.id], guide, database)
    await setContentCategories(site, POST_CONTENT_TYPE, first.id, [food], database)

    expect(sorted(await matchingPostIds(site, { search: "best" }, database))).toEqual(idsOf((await listPosts(site, { search: "best" }, database)).posts))
    expect(await matchingPostIds(site, { kindId: guide }, database)).toEqual([first.id])
    const counts = await postFilterCounts(site, { kindId: guide }, database)
    expect(counts.kind).toEqual({ [guide]: 1, "": 1 })
    expect(counts.category).toEqual({ [food]: 1 })
    expect(second.id).not.toBe(first.id)
  })

  it("puts a post in the categories its cell says, live and waiting at once, and no other site's", async () => {
    const away = (await createCategory(other, { name: "Away" }, database)).id
    const post = await createPost(site, { title: "Where to dance" }, database)
    await setPostsStatus(site, [post.id], "published", database)
    await setPostsCategories(site, [post.id], [music, food, away], database)
    expect(sorted(await categoryIdsFor(site, POST_CONTENT_TYPE, post.id, database))).toEqual(sorted([music, food]))
    expect(sorted((await findPostContent(site, post.id, database))!.working.categoryIds)).toEqual(sorted([music, food]))
    await setPostsCategories(site, [post.id], [], database)
    expect(await categoryIdsFor(site, POST_CONTENT_TYPE, post.id, database)).toEqual([])
  })
})

describe("deals", () => {
  it("searches the place's name too, and counts each status", async () => {
    const user = (await insertUser(database)).id
    const place = (await createListing(site, { title: "Harbour Table" }, database)).id
    const make = (title: string, status: "published" | "draft") =>
      createPromotion(
        site,
        user,
        {
          title,
          listingId: place,
          description: "",
          coverImage: "",
          code: "",
          smallPrint: "",
          dealType: "percent_off",
          amount: "10",
          headline: "",
          status,
          startDate: "2099-10-01",
          endDate: null,
          times: blankListingHours(),
        },
        database
      )
    const live = await make("Two for one", "published")
    const draft = await make("Half price", "draft")
    expect(sorted(await matchingPromotionIds(site, { search: "harbour" }, database))).toEqual(sorted([live.id, draft.id]))
    expect(await matchingPromotionIds(site, { status: "draft" }, database)).toEqual([draft.id])
    expect(idsOf((await listPromotions(site, {}, database)).promotions)).toEqual(sorted([live.id, draft.id]))
    expect(await promotionFilterCounts(site, {}, database)).toEqual({ status: { published: 1, draft: 1 } })
  })
})

describe("awards", () => {
  it("counts each status over the words searched", async () => {
    const best = await createAward(site, { title: "Best of 2099" }, database)
    const patio = await createAward(site, { title: "Patio prize" }, database)
    await createAward(other, { title: "Best away" }, database)
    expect(sorted(await matchingAwardIds(site, {}, database))).toEqual(idsOf((await listAwards(site, {}, database)).awards))
    expect(await matchingAwardIds(site, { search: "patio" }, database)).toEqual([patio.id])
    expect(await awardFilterCounts(site, { search: "best" }, database)).toEqual({ status: { draft: 1 } })
    // One with no question stays a draft, so it is still counted as one.
    await setAwardsStatus(site, [best.id], "published", database)
    expect(await awardFilterCounts(site, {}, database)).toEqual({ status: { draft: 2 } })
  })
})
