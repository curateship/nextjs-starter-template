import { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, expect, it } from "vitest"

import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import type { CustomShellDb } from "@/server/db"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { travelTrips } from "@/server/travel/schema"
import { setTripArchived } from "@/server/travel/trip-admin"
import { deleteTag, renameTag } from "@/server/travel/trip-tags"
import { binTrip, createTrip, restoreTrip } from "@/server/travel/trips"

/** A tag renamed or deleted on every trip (Travel features 8, part 9). */
let client: PGlite
let database: CustomShellDb
let anna: CustomShellUser
let ben: CustomShellUser

beforeEach(async () => {
  ;({ client, db: database } = await createTestDatabase())
  anna = await insertUser(database)
  ben = await insertUser(database)
})

afterEach(async () => {
  await client.close()
})

/** A trip with these tags as they are, older spellings included. */
async function trip(owner: CustomShellUser, name: string, tags: string[]) {
  const { id } = await createTrip(owner.id, { name, days: 2, currency: "EUR", startDate: null }, database)
  await database.update(travelTrips).set({ tags }).where(eq(travelTrips.id, id))
  return id
}
async function tagsOf(owner: CustomShellUser) {
  const rows = await database.select().from(travelTrips).where(eq(travelTrips.ownerUserId, owner.id))
  return Object.fromEntries(rows.map((row) => [row.name, row.tags]))
}

it("renames on every trip of the person's own, Archived and the Bin included", async () => {
  await trip(anna, "Goa", ["Food", "Beach"])
  await setTripArchived(anna.id, await trip(anna, "Bali", ["Beach"]), true, database)
  const binned = await trip(anna, "Old", ["beach"])
  await binTrip(anna.id, binned, database)
  await trip(anna, "Rome", ["Food"])
  await trip(ben, "Ben's", ["Beach"])
  expect(await renameTag(anna.id, { from: "Beach", to: "Sand" }, database)).toEqual({ tag: "Sand" })
  await restoreTrip(anna.id, binned, database)
  expect(await tagsOf(anna)).toEqual({ Goa: ["Food", "Sand"], Bali: ["Sand"], Old: ["Sand"], Rome: ["Food"] })
  expect(await tagsOf(ben)).toEqual({ "Ben's": ["Beach"] })
})

it("joins a tag already there under its own spelling, one on each trip", async () => {
  await trip(anna, "Goa", ["Beach", "Food", "Seaside"])
  await trip(anna, "Bali", ["Beach"])
  expect(await renameTag(anna.id, { from: "Beach", to: "seaside" }, database)).toEqual({ tag: "Seaside" })
  expect(await tagsOf(anna)).toEqual({ Goa: ["Seaside", "Food"], Bali: ["Seaside"] })
})

it("changes only the capitals", async () => {
  await trip(anna, "Goa", ["beach"])
  await trip(anna, "Bali", ["Beach"])
  expect(await renameTag(anna.id, { from: "beach", to: "BEACH" }, database)).toEqual({ tag: "BEACH" })
  expect(await tagsOf(anna)).toEqual({ Goa: ["BEACH"], Bali: ["BEACH"] })
})

it("deletes a tag and no trip, and says when it has gone already", async () => {
  await trip(anna, "Goa", ["Beach", "Food"])
  await trip(ben, "Ben's", ["Beach"])
  await deleteTag(anna.id, "beach", database)
  expect(await tagsOf(anna)).toEqual({ Goa: ["Food"] })
  expect(await tagsOf(ben)).toEqual({ "Ben's": ["Beach"] })
  await expect(deleteTag(anna.id, "Beach", database)).rejects.toThrow(TRAVEL_ERRORS.tagNotFound)
  await expect(renameTag(anna.id, { from: "Beach", to: "Sand" }, database)).rejects.toThrow(TRAVEL_ERRORS.tagNotFound)
})
