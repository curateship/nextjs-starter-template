import { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, expect, it } from "vitest"

import { SAVED_VIEW_ERRORS } from "@/lib/saved-views"
import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import { ALL_TRIPS_VIEW_SCREEN, describeTripView, tripViewScreen } from "@/lib/travel/trip-views"
import type { CustomShellDb } from "@/server/db"
import { deleteSavedView, saveSavedView, updateSavedView } from "@/server/saved-views"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { travelSavedViewScreens } from "@/server/travel/saved-views"
import { binTrip, createTrip, loadTripPage, purgeTrip } from "@/server/travel/trips"
import { listTypes } from "@/server/travel/types"

let client: PGlite
let database: CustomShellDb

beforeEach(async () => {
  ;({ client, db: database } = await createTestDatabase())
})
afterEach(async () => {
  await client.close()
})

const trip = async (userId: string, name: string) =>
  (await createTrip(userId, { name, days: 2, currency: "JPY", startDate: null, destination: null }, database)).id

// Travel features 6, part 10.
it("opens a saved view on every trip of its person, and keeps an older one on its own trip", async () => {
  const [anna, ben] = [await insertUser(database), await insertUser(database)]
  const [tokyo, paris, bens] = [await trip(anna.id, "Tokyo"), await trip(anna.id, "Paris"), await trip(ben.id, "Rome")]
  const food = (await listTypes(anna.id, database)).find((type) => type.builtin === "food")!
  const save = (userId: string, screen: string, name: string, filters: Record<string, string>) =>
    saveSavedView(userId, { screen, name, filters }, database, travelSavedViewScreens)
  await save(anna.id, tripViewScreen(tokyo), "Old", { done: "todo" })
  const { id } = await save(anna.id, ALL_TRIPS_VIEW_SCREEN, "Food, not done", { type: food.id, done: "todo" })

  const views = async (userId: string, tripId: string) =>
    (await loadTripPage(userId, tripId, database)).views.map((view) => [view.name, describeTripView(view.filters, view.names)])
  expect(await views(anna.id, paris)).toEqual([["Food, not done", `${food.name} · Not done`]])
  expect(await views(anna.id, tokyo)).toEqual([
    ["Food, not done", `${food.name} · Not done`],
    ["Old", "This trip only · Not done"],
  ])
  // Nobody else sees, changes or deletes it, or keeps one on someone else's trip.
  expect(await views(ben.id, bens)).toEqual([])
  await expect(
    updateSavedView(ben.id, { viewId: id, name: "Mine", filters: { done: "todo" } }, database, travelSavedViewScreens)
  ).rejects.toThrow(SAVED_VIEW_ERRORS.notFound)
  await expect(deleteSavedView(ben.id, id, database)).rejects.toThrow(SAVED_VIEW_ERRORS.notFound)
  await expect(save(ben.id, tripViewScreen(tokyo), "x", { done: "todo" })).rejects.toThrow(TRAVEL_ERRORS.tripNotFound)
  await expect(save(anna.id, "trips:other", "x", { done: "todo" })).rejects.toThrow(SAVED_VIEW_ERRORS.unknownScreen)

  await binTrip(anna.id, tokyo, database)
  await purgeTrip(anna.id, tokyo, database)
  expect(await views(anna.id, paris)).toEqual([["Food, not done", `${food.name} · Not done`]])
})
