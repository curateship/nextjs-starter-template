import { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import type { CustomShellDb } from "@/server/db"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { removeDays } from "@/server/travel/days"
import { travelTripNotes } from "@/server/travel/schema"
import { listBin, restoreAllFromBin } from "@/server/travel/trip-admin"
import { createTripNote, deleteTripNote, listNoteBin } from "@/server/travel/trip-notes"
import { binActivities, binTrip, createActivity, createTrip, loadTripPage, updateTrip } from "@/server/travel/trips"

/** Travel polish 4 (Tyler's picks of 22 Dec 2026): the two parts with new work on the server. */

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

const trip = async (owner: CustomShellUser, name = "Tokyo", days = 3) =>
  (await createTrip(owner.id, { name, days, currency: "JPY", startDate: null, destination: "Tokyo" }, database)).id
const add = async (tripId: string, day: number | null, title: string) =>
  (await createActivity(anna.id, { tripId, day, title }, database)).id

async function titlesOn(tripId: string, day: number | null) {
  const page = await loadTripPage(anna.id, tripId, database)
  return page.activities
    .filter((activity) => activity.day === day)
    .sort((a, b) => a.position - b.position)
    .map((activity) => activity.title)
}

describe("Put all back (part 26)", () => {
  it("returns every activity to the end of its day in the order it had, to Ideas when the day is gone, and every note", async () => {
    const tripId = await trip(anna)
    const kept = await add(tripId, 1, "Kept")
    const first = await add(tripId, 1, "First")
    const second = await add(tripId, 1, "Second")
    const late = await add(tripId, 3, "Late")
    const idea = await add(tripId, null, "Idea")
    const note = (await createTripNote(anna.id, tripId, database)).id
    await binActivities(anna.id, [second, first, late, idea], database)
    await deleteTripNote(anna.id, note, database)
    await removeDays(anna.id, { tripId, days: [3], activities: "ideas" }, database)

    await restoreAllFromBin(anna.id, tripId, database)

    expect(await titlesOn(tripId, 1)).toEqual(["Kept", "First", "Second"])
    expect(await titlesOn(tripId, null)).toEqual(["Idea", "Late"])
    expect(await listBin(anna.id, tripId, database)).toEqual([])
    expect(await listNoteBin(anna.id, tripId, database)).toEqual([])
    const page = await loadTripPage(anna.id, tripId, database)
    expect(page.notes.map((each) => each.id)).toEqual([note])
    expect(page.binCount).toBe(0)
    expect(page.activities.map((activity) => activity.id)).toContain(kept)
  })

  it("answers another person's trip like one that doesn't exist, and moves nothing", async () => {
    const tripId = await trip(anna)
    const a = await add(tripId, 1, "Senso-ji")
    await binActivities(anna.id, [a], database)
    await expect(restoreAllFromBin(ben.id, tripId, database)).rejects.toThrow(TRAVEL_ERRORS.tripNotFound)
    expect((await listBin(anna.id, tripId, database)).map((entry) => entry.title)).toEqual(["Senso-ji"])
    expect(await titlesOn(tripId, 1)).toEqual([])
  })

  it("puts back all of them or none: past the trip's 200 notes the activities stay in the bin too", async () => {
    const tripId = await trip(anna)
    const a = await add(tripId, 1, "Senso-ji")
    await binActivities(anna.id, [a], database)
    const at = new Date()
    await database.insert(travelTripNotes).values(
      Array.from({ length: 201 }, (_, index) => ({
        id: `note-${index}`,
        tripId,
        body: "",
        // The last two are in the bin, and 199 live ones leave room for one.
        deletedAt: index >= 199 ? at : null,
        createdAt: at,
        updatedAt: at,
      }))
    )
    await expect(restoreAllFromBin(anna.id, tripId, database)).rejects.toThrow(TRAVEL_ERRORS.tooManyNotes)
    expect((await listBin(anna.id, tripId, database)).map((entry) => entry.title)).toEqual(["Senso-ji"])
    expect(await listNoteBin(anna.id, tripId, database)).toHaveLength(2)
  })

  it("does nothing on an empty bin", async () => {
    const tripId = await trip(anna)
    await add(tripId, 1, "Senso-ji")
    await restoreAllFromBin(anna.id, tripId, database)
    expect(await titlesOn(tripId, 1)).toEqual(["Senso-ji"])
  })
})

describe("the tags a person already uses (part 16)", () => {
  it("come from their own trips outside the bin, A to Z, once each, and never from anyone else's", async () => {
    const tokyo = await trip(anna, "Tokyo")
    const seoul = await trip(anna, "Seoul")
    const gone = await trip(anna, "Gone")
    const bens = await trip(ben, "Lisbon")
    await updateTrip(anna.id, { tripId: tokyo, tags: ["Food", "Family"] }, database)
    await updateTrip(anna.id, { tripId: seoul, tags: ["Family", "Beach"] }, database)
    await updateTrip(anna.id, { tripId: gone, tags: ["Binned"] }, database)
    await binTrip(anna.id, gone, database)
    await updateTrip(ben.id, { tripId: bens, tags: ["Secret"] }, database)

    expect((await loadTripPage(anna.id, tokyo, database)).tagsInUse).toEqual(["Beach", "Family", "Food"])
    expect((await loadTripPage(ben.id, bens, database)).tagsInUse).toEqual(["Secret"])
  })

  it("is empty for someone with no tags", async () => {
    const tripId = await trip(anna)
    expect((await loadTripPage(anna.id, tripId, database)).tagsInUse).toEqual([])
  })
})
