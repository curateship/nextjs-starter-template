import { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, expect, it } from "vitest"

import type { CustomShellDb } from "@/server/db"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { binTrip, createTrip, loadTripPage, updateTrip } from "@/server/travel/trips"

/** Travel polish 5, part 27 (Tyler's picks of 22 Dec 2026): a tag takes the spelling on the person's other trips. */

let client: PGlite
let database: CustomShellDb
let anna: CustomShellUser
let ben: CustomShellUser

beforeEach(async () => {
  ;({ client, db: database } = await createTestDatabase())
  anna = await insertUser(database, { name: "Anna" })
  ben = await insertUser(database, { name: "Ben" })
})

afterEach(async () => {
  await client.close()
})

const trip = async (owner: CustomShellUser) =>
  (await createTrip(owner.id, { name: "Trip", days: 3, currency: "JPY", startDate: null, destination: null }, database)).id
async function tag(owner: CustomShellUser, tripId: string, tags: string[]) {
  await updateTrip(owner.id, { tripId, tags }, database)
  return (await loadTripPage(owner.id, tripId, database)).trip.tags
}

it("spells a tag as the person's other trips do, never as a binned trip or another person's does", async () => {
  const [tokyo, seoul, gone, bens] = [await trip(anna), await trip(anna), await trip(anna), await trip(ben)]
  await tag(anna, tokyo, ["Beach"])
  await tag(ben, bens, ["FOOD"])
  await tag(anna, gone, ["HIKING"])
  await binTrip(anna.id, gone, database)
  expect(await tag(anna, seoul, ["beach", "food", "hiking", "BEACH"])).toEqual(["Beach", "food", "hiking"])
})

it("still changes the capitals of a tag on this trip alone", async () => {
  const tokyo = await trip(anna)
  await tag(anna, tokyo, ["beach"])
  expect(await tag(anna, tokyo, ["Beach"])).toEqual(["Beach"])
})
