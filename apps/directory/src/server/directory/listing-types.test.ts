import { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { LISTING_TYPE_NAME_MAX } from "@/lib/directory/listing-types"
import { mergeListings } from "@/server/directory/duplicates"
import {
  createListingType,
  deleteListingType,
  duplicateListingType,
  listListingTypes,
  updateListingType,
} from "@/server/directory/listing-types"
import { createListing, duplicateListing, findListing, setListingsType, updateListing } from "@/server/directory/listings"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { createTestDatabase, insertUser, insertWorkspace, type TestDatabase } from "@/server/test-support"

/**
 * Types: each site's own list, the listings that have one, and Select's Set a
 * type. Two sites, because a type must never be seen, used or changed from
 * another one.
 */

let client: PGlite
let database: TestDatabase
let site: string
let other: string

beforeEach(async () => {
  resetPublicDirectoryCacheForTests()
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  site = (await insertWorkspace(database, { name: "Alpha" })).id
  other = (await insertWorkspace(database, { name: "Beta" })).id
})

afterEach(async () => {
  await client.close()
})

const typeOf = async (id: string) => (await findListing(site, id, database))!.typeId

describe("a site's list of types", () => {
  it("keeps the order they were made in, counts listings, and refuses a name taken on that site only", async () => {
    const restaurant = await createListingType(site, { name: " Restaurant ", color: "red" }, database)
    const dentist = await createListingType(site, { name: "Dentist", color: "blue" }, database)
    await createListingType(other, { name: "Dentist", color: "green" }, database)
    const listing = await createListing(site, { title: "Stop BBQ" }, database)
    expect(listing.typeId).toBeNull()
    await updateListing(site, listing.id, { typeId: restaurant.id }, database)

    expect(await listListingTypes(site, database)).toEqual([
      { id: restaurant.id, name: "Restaurant", color: "red", listingCount: 1 },
      { id: dentist.id, name: "Dentist", color: "blue", listingCount: 0 },
    ])
    await expect(createListingType(site, { name: "dentist", color: "red" }, database)).rejects.toThrow(
      "This site already has a type called dentist."
    )
    await expect(updateListingType(site, restaurant.id, { name: "DENTIST" }, database)).rejects.toThrow("already has a type")
    await expect(createListingType(site, { name: "  ", color: "red" }, database)).rejects.toThrow("needs a name")
    // Its own name in other letters is not a clash.
    await updateListingType(site, dentist.id, { name: "DENTIST", color: "teal" }, database)
    expect((await listListingTypes(site, database))[1]).toMatchObject({ name: "DENTIST", color: "teal" })
  })

  it("answers two admins naming a type alike at once in words", async () => {
    const made = await Promise.allSettled(
      ["Bakery", "bakery"].map((name) => createListingType(site, { name, color: "red" }, database))
    )
    const refused = made.find((each) => each.status === "rejected")
    expect(made.filter((each) => each.status === "fulfilled")).toHaveLength(1)
    expect(String(refused?.reason)).toContain("already has a type called")
  })

  it("copies a type under a free name that still fits", async () => {
    const long = "x".repeat(LISTING_TYPE_NAME_MAX)
    const source = await createListingType(site, { name: long, color: "pink" }, database)
    await duplicateListingType(site, source.id, database)
    await duplicateListingType(site, source.id, database)
    const names = (await listListingTypes(site, database)).map((type) => type.name)
    expect(names.slice(1).map((name) => name.slice(-7))).toEqual(["xx copy", " copy 2"])
    expect(names.every((name) => name.length <= LISTING_TYPE_NAME_MAX)).toBe(true)
  })

  it("puts a deleted type's listings back to none and leaves another site's type alone", async () => {
    const type = await createListingType(site, { name: "Restaurant", color: "red" }, database)
    const listing = await createListing(site, { title: "Stop BBQ" }, database)
    await updateListing(site, listing.id, { typeId: type.id }, database)

    await expect(deleteListingType(other, type.id, database)).rejects.toThrow("no longer exists")
    await expect(updateListingType(other, type.id, { color: "blue" }, database)).rejects.toThrow("no longer exists")
    await expect(duplicateListingType(other, type.id, database)).rejects.toThrow("no longer exists")
    await deleteListingType(site, type.id, database)
    expect(await typeOf(listing.id)).toBeNull()
  })
})

describe("a listing's type", () => {
  it("refuses another site's type and leaves the listing as it was", async () => {
    const theirs = await createListingType(other, { name: "Dentist", color: "blue" }, database)
    const listing = await createListing(site, { title: "Stop BBQ" }, database)
    await expect(updateListing(site, listing.id, { typeId: theirs.id }, database)).rejects.toThrow("no longer exists")
    await expect(setListingsType(site, [listing.id], theirs.id, database)).rejects.toThrow("no longer exists")
    expect(await typeOf(listing.id)).toBeNull()
  })

  it("goes with a copy, and a merge keeps the kept listing's", async () => {
    const restaurant = await createListingType(site, { name: "Restaurant", color: "red" }, database)
    const bar = await createListingType(site, { name: "Bar", color: "blue" }, database)
    const kept = await createListing(site, { title: "Stop BBQ" }, database)
    const gone = await createListing(site, { title: "Stop BBQ 2" }, database)
    await updateListing(site, kept.id, { typeId: restaurant.id }, database)
    await updateListing(site, gone.id, { typeId: bar.id }, database)

    expect((await duplicateListing(site, kept.id, database)).typeId).toBe(restaurant.id)
    const admin = await insertUser(database)
    await mergeListings(site, { keepId: kept.id, mergeId: gone.id }, admin.id, database)
    expect(await typeOf(kept.id)).toBe(restaurant.id)
  })

  it("is set on a whole selection, counting what changed, what already had it and what is gone", async () => {
    const type = await createListingType(site, { name: "Restaurant", color: "red" }, database)
    const one = await createListing(site, { title: "One" }, database)
    const two = await createListing(site, { title: "Two" }, database)
    const theirs = await createListing(other, { title: "Theirs" }, database)
    await updateListing(site, two.id, { typeId: type.id }, database)

    const set = await setListingsType(site, [one.id, two.id, theirs.id], type.id, database)
    expect(set.done).toEqual([one.id])
    expect(set.same).toEqual([two.id])
    expect(set.kept.map((refusal) => refusal.id)).toEqual([theirs.id])

    const cleared = await setListingsType(site, [one.id, two.id], null, database)
    expect([...cleared.done].sort()).toEqual([one.id, two.id].sort())
    expect(await typeOf(two.id)).toBeNull()
    expect((await setListingsType(site, [one.id], null, database)).same).toEqual([one.id])
  })
})
