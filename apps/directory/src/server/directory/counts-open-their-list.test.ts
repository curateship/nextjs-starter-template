import type { PGlite } from "@electric-sql/pglite"
import { sql } from "drizzle-orm"
import type { PgTable } from "drizzle-orm/pg-core"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import type { CustomSectionKind } from "@/lib/directory/custom-fields"
import { createTrackerPlace, listTrackerPlaces } from "@/server/city-tracker/places"
import { cityTrackerPlaces } from "@/server/city-tracker/schema"
import { createPerson, listPeople } from "@/server/directory-people/people"
import { directoryPeople } from "@/server/directory-people/schema"
import { createCategory, listCategories } from "@/server/directory/categories"
import { setContentCategories } from "@/server/directory/content-categories"
import { customSectionUsage } from "@/server/directory/custom-sections"
import { createListing, listingFilterCounts, listListings, updateListing } from "@/server/directory/listings"
import { directoryListings, LISTING_CONTENT_TYPE } from "@/server/directory/schema"
import { createEvent, listEvents, updateEvent } from "@/server/events/events"
import { addEventsToFestival, createFestival, listFestivals } from "@/server/events/festivals"
import { siteEvents } from "@/server/events/schema"
import { createJob, listJobs } from "@/server/jobs/jobs"
import { siteJobs } from "@/server/jobs/schema"
import { createPost, listPosts } from "@/server/posts/posts"
import { sitePosts } from "@/server/posts/schema"
import { createRealEstate, listRealEstate } from "@/server/real-estate/real-estate"
import { siteRealEstate } from "@/server/real-estate/schema"
import { createTestDatabase, insertUser, insertWorkspace, type TestDatabase } from "@/server/test-support"

/**
 * A count in a table opens the list of exactly the records it counted (task
 * polish/41, Parts 18 and 94): every tab at once, narrowed to the section, the
 * category or the festival.
 */

let client: PGlite
let database: TestDatabase
let site: string
let other: string
let by: { userId: string; email: string }
beforeAll(async () => {
  const made = await createTestDatabase()
  client = made.client
  database = made.db
  site = (await insertWorkspace(database, { name: "Alpha" })).id
  other = (await insertWorkspace(database, { name: "Beta" })).id
  const user = await insertUser(database)
  by = { userId: user.id, email: user.email }
})
afterAll(() => client.close())

describe("Filled in on", () => {
  const fill = (table: PgTable, id: string, slug = "room") =>
    database.execute(sql`update ${table} set custom_values = ${JSON.stringify({ [slug]: { seats: "12" } })}::jsonb where id = ${id}`)

  const kinds: [CustomSectionKind, PgTable, (at: string, title: string) => Promise<{ id: string }>, () => Promise<{ total: number }>][] = [
    ["listing", directoryListings, (at, title) => createListing(at, { title }, database), () => listListings(site, { filled: "room" }, database)],
    ["event", siteEvents, (at, title) => createEvent(at, { title, when: { startDate: "2099-05-01", startTime: "18:00" } }, database), () => listEvents(site, { filled: "room" }, database)],
    ["job", siteJobs, (at, title) => createJob(at, { title, listingId: null, placeName: "Azul" }, by, database), () => listJobs(site, { filled: "room" }, database)],
    ["property", siteRealEstate, (at, title) => createRealEstate(at, { title, deal: "sale", listingId: null, listerName: "Azul" }, by, database), () => listRealEstate(site, { filled: "room" }, database)],
    ["post", sitePosts, (at, title) => createPost(at, { title }, database), () => listPosts(site, { filled: "room" }, database)],
    ["person", directoryPeople, (at, title) => createPerson(at, { firstName: title, lastName: "Reyes" }, by, database), () => listPeople(site, { filled: "room" }, database)],
    ["tracker", cityTrackerPlaces, (at, title) => createTrackerPlace(at, { name: title }, by, database), () => listTrackerPlaces(site, { filled: "room" }, database)],
  ]

  it.each(kinds)("%s: the list is as long as the count", async (kind, table, make, list) => {
    const [one, two, elsewhere, another] = [await make(site, "One"), await make(site, "Two"), await make(site, "Three"), await make(other, "Away")]
    await make(site, "Empty")
    await fill(table, one.id)
    await fill(table, two.id)
    await fill(table, elsewhere.id, "kitchen")
    await fill(table, another.id)
    expect(await customSectionUsage(site, "room", database, kind)).toBe(2)
    expect((await list()).total).toBe(2)
  })
})

describe("a category with others under it", () => {
  it("counts a listing once however many of them it is in, and its list and Filter say the same", async () => {
    const food = (await createCategory(site, { name: "Food" }, database)).id
    const bars = (await createCategory(site, { name: "Bars", parentId: food }, database)).id
    const wine = (await createCategory(site, { name: "Wine bars", parentId: bars }, database)).id
    const make = async (title: string, categories: string[], status: "published" | "draft") => {
      const { id } = await createListing(site, { title }, database)
      await updateListing(site, id, { status }, database)
      await setContentCategories(site, LISTING_CONTENT_TYPE, id, categories, database)
    }
    await make("Vino", [wine, bars], "published")
    await make("Taps", [bars], "draft")
    await make("Bakery", [food], "published")

    const counts = Object.fromEntries((await listCategories(site, database)).map((category) => [category.id, category.listingCount]))
    expect([counts[food], counts[bars], counts[wine]]).toEqual([3, 2, 1])
    for (const id of [food, bars, wine]) expect((await listListings(site, { categoryId: id }, database)).total).toBe(counts[id])
    expect((await listingFilterCounts(site, {}, database)).category).toEqual({ [food]: 3, [bars]: 2, [wine]: 1 })
  })
})

describe("a festival's events", () => {
  it("opens every one of them, drafts and past ones too", async () => {
    const { id: festivalId } = await createFestival(site, { title: "Taste" }, database)
    const make = async (title: string, startDate: string, status: "published" | "draft") => {
      const { id } = await createEvent(site, { title, when: { startDate, startTime: "18:00" } }, database)
      await updateEvent(site, id, { status }, database)
      return id
    }
    const ids = [await make("Coming", "2099-06-01", "published"), await make("Past", "2020-06-01", "published"), await make("Draft", "2099-06-02", "draft")]
    await addEventsToFestival(site, festivalId, ids, { agreed: true }, database)
    const [festival] = (await listFestivals(site, { search: "Taste" }, database)).festivals
    expect(festival).toMatchObject({ events: 3, listed: 3, shown: 2 })
    expect((await listEvents(site, { festivalId }, database)).total).toBe(3)
  })
})
