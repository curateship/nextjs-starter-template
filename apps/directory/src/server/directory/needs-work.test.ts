import { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { hasNoHours, listingGaps } from "@/lib/directory/needs-work"
import { createCategory } from "@/server/directory/categories"
import {
  categoriesForListing,
  createListing,
  findListing,
  listingStatusCounts,
  listListings,
  setListingCategories,
  updateListing,
} from "@/server/directory/listings"
import { createTestDatabase, insertWorkspace, type TestDatabase } from "@/server/test-support"

/**
 * Needs work in Listings' Filter: published listings missing a photo, opening hours, a
 * write-up or a category, each named, and nothing from another site.
 */

let client: PGlite
let database: TestDatabase
let site: string

beforeEach(async () => {
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  site = (await insertWorkspace(database)).id
})

afterEach(async () => {
  await client.close()
})

const HOURS = { monday: { open: "11:30", close: "22:00" } }
const WRITE_UP = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Pancakes all day." }] }] }

async function published(title: string, on = site) {
  const listing = await createListing(on, { title }, database)
  await updateListing(on, listing.id, { status: "published" }, database)
  return listing
}

/** The published listings that miss something, or one thing. */
const missing = (gap: "any" | "photo" | "hours" = "any", search?: string) => listListings(site, { status: "published", gap, search }, database)

/** The open listing's own answer, from the same fields its panel holds. */
async function gapsOnThePanel(id: string) {
  const listing = (await findListing(site, id, database))!
  const links = await categoriesForListing(site, id, database)
  return listingGaps({ ...listing, categories: links.length })
}

describe("the open listing's amber lines", () => {
  it("name the same gaps as the row, one at a time, and none on a draft", async () => {
    const listing = await published("Bare Cafe")
    const category = await createCategory(site, { name: "Brunch" }, database)
    const steps: (() => Promise<unknown>)[] = [
      () => Promise.resolve(),
      // A half-filled day and an empty paragraph still count as missing.
      () =>
        updateListing(
          site,
          listing.id,
          { hours: { monday: { open: "09:00", close: "" } }, body: { type: "doc", content: [{ type: "paragraph" }] } },
          database
        ),
      () => updateListing(site, listing.id, { featuredImage: "https://example.test/a.jpg" }, database),
      () => updateListing(site, listing.id, { hours: HOURS }, database),
      () => updateListing(site, listing.id, { body: WRITE_UP }, database),
      () => setListingCategories(site, listing.id, [category.id], null, database),
    ]
    const counts: number[] = []
    for (const step of steps) {
      await step()
      const row = (await missing()).listings.find((each) => each.id === listing.id)
      const panel = await gapsOnThePanel(listing.id)
      expect(panel).toEqual(row?.gaps ?? [])
      // The owner's "no opening hours yet" line on the business dashboard goes by the row's rule too.
      expect(hasNoHours((await findListing(site, listing.id, database))!)).toBe((row?.gaps ?? []).includes("hours"))
      counts.push(panel.length)
    }
    expect(counts).toEqual([4, 4, 3, 2, 1, 0])

    const draft = await createListing(site, { title: "Draft Cafe" }, database)
    expect(await gapsOnThePanel(draft.id)).toEqual([])
  })
})

describe("the Needs work filter", () => {
  it("names each gap of a published listing, leaves out drafts and complete listings, and lets a fixed gap go", async () => {
    const bare = await published("Bare Cafe")
    const complete = await published("Complete Cafe")
    const category = await createCategory(site, { name: "Brunch" }, database)
    await updateListing(
      site,
      complete.id,
      { featuredImage: "https://example.test/photo.jpg", hours: HOURS, body: WRITE_UP },
      database
    )
    await setListingCategories(site, complete.id, [category.id], category.id, database)
    await createListing(site, { title: "Draft Cafe" }, database)
    const elsewhere = (await insertWorkspace(database, { name: "Beta" })).id
    await published("Beta Cafe", elsewhere)

    const page = await missing()
    expect(page.listings.map((row) => row.title)).toEqual(["Bare Cafe"])
    expect(page.listings[0]!.gaps).toEqual(["photo", "hours", "writeUp", "category"])
    expect((await listingStatusCounts(site, { gap: "any" }, database)).published).toBe(1)

    // An empty paragraph is still no write-up, and a half-filled day is still no hours.
    await updateListing(
      site,
      bare.id,
      {
        featuredImage: "https://example.test/bare.jpg",
        hours: { monday: { open: "09:00", close: "" } },
        body: { type: "doc", content: [{ type: "paragraph" }] },
      },
      database
    )
    const after = await missing()
    expect(after.listings[0]!.gaps).toEqual(["hours", "writeUp", "category"])
    expect((await missing("photo")).total).toBe(0)
    expect((await missing("hours")).total).toBe(1)
    expect((await missing("any", "complete")).total).toBe(0)
  })
})
