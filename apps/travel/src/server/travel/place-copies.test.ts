import { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import type { CustomShellDb } from "@/server/db"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { changeSavedCopy, changeTripCopies } from "@/server/travel/change-copies"
import { createTripWithPlaces } from "@/server/travel/new-trip"
import {
  addSavedPlaceToTrip, changeSavedPlaces, createSavedPlace, getSavedPlace, listSavedPlaces, saveActivityAsPlace, takeOffTrip, updateSavedPlace,
} from "@/server/travel/saved-places"
import { setTripArchived } from "@/server/travel/trip-admin"
import { createActivity, createTrip, loadTripPage, updateActivity } from "@/server/travel/trips"
import { loadYourPlaces } from "@/server/travel/your-places"

/** Travel features 11, stages 4 and 5: a place that is on a trip and in Places too. */

let client: PGlite
let database: CustomShellDb
let anna: CustomShellUser
let ben: CustomShellUser

beforeEach(async () => {
  ;({ client, db: database } = await createTestDatabase())
  anna = await insertUser(database)
  ben = await insertUser(database)
})
afterEach(async () => void (await client.close()))

const at = (name: string, city = "Kyoto") => ({ name, address: `1 Street, ${city} 605-0862, Japan`, lat: null, lng: null, placeId: null })
const trip = async (name: string, patch: object = {}, user = anna) =>
  (await createTrip(user.id, { name, days: 4, currency: "JPY", startDate: null, ...patch }, database)).id
const save = async (title: string, patch: object = {}, user = anna) =>
  (await createSavedPlace(user.id, { title, typeId: null, place: at(title), website: null, phone: null, ...patch }, database)).id
const cards = async (tripId: string) => (await loadTripPage(anna.id, tripId, database)).activities
const held = async (id: string) => getSavedPlace(anna.id, id, database)
/** A saved place with a copy on a trip. */
async function both(title: string, tripPatch: object = {}) {
  const [tripId, savedPlaceId] = [await trip("Japan, 4 days", tripPatch), await save(title, { phone: "+81 1" })]
  const { id: activityId } = await addSavedPlaceToTrip(anna.id, { tripId, savedPlaceId, day: 1 }, database)
  return { tripId, savedPlaceId, activityId }
}

describe("a change on a trip's activity (part 29)", () => {
  it("says the saved one has another phone, and gives it that phone and nothing else", async () => {
    const { activityId, savedPlaceId } = await both("Omen")
    await updateSavedPlace(anna.id, { savedPlaceId, notes: JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Mine" }] }] }) }, database)
    await updateActivity(anna.id, { activityId, notes: "The trip's", rating: 4, website: "https://omen.example/" }, database)
    const { inPlaces } = await updateActivity(anna.id, { activityId, phone: "+81 2" }, database)
    expect(inPlaces).toEqual({ savedPlaceId, fields: ["phone"] })
    expect((await held(savedPlaceId)).phone).toBe("+81 1")
    await changeSavedCopy(anna.id, { activityId, savedPlaceId, fields: ["phone"] }, database)
    const saved = await held(savedPlaceId)
    expect(saved).toMatchObject({ phone: "+81 2", website: null })
    expect(saved.notes).toContain("Mine")
  })

  it("finds the saved one before a new name stops them matching, and they are two places from then on", async () => {
    const { activityId, savedPlaceId } = await both("Omen")
    // Only the title differs from the saved one's: a place's own name is what tells them apart.
    const first = await updateActivity(anna.id, { activityId, title: "Omen Nabe", place: at("Omen Nabe") }, database)
    expect(first.inPlaces).toEqual({ savedPlaceId, fields: ["title", "place"] })
    expect((await updateActivity(anna.id, { activityId, phone: "+81 9" }, database)).inPlaces).toBeNull()
  })

  it("asks nothing for notes, stars, Must do or a time, and stops asking once both say the same", async () => {
    const { activityId, savedPlaceId } = await both("Omen")
    expect((await updateActivity(anna.id, { activityId, notes: "x", rating: 5, mustDo: true, startTime: "12:00" }, database)).inPlaces).toBeNull()
    await updateActivity(anna.id, { activityId, phone: "+81 2" }, database)
    expect((await updateActivity(anna.id, { activityId, phone: "+81 1" }, database)).inPlaces).toEqual({ savedPlaceId, fields: [] })
  })

  it("never changes somebody else's place, or reads from somebody else's trip", async () => {
    const { activityId } = await both("Omen")
    const bens = await save("Omen", {}, ben)
    await expect(changeSavedCopy(anna.id, { activityId, savedPlaceId: bens, fields: ["phone"] }, database)).rejects.toThrow(TRAVEL_ERRORS.savedPlaceNotFound)
    await expect(changeSavedCopy(ben.id, { activityId, savedPlaceId: bens, fields: ["phone"] }, database)).rejects.toThrow(TRAVEL_ERRORS.activityNotFound)
  })
})

describe("a change in Places (part 29)", () => {
  it("names the trips it is on, leaving out the ones that are over or archived, and changes them all", async () => {
    const { tripId, savedPlaceId, activityId } = await both("Omen")
    const second = await trip("Kyoto again")
    const over = await trip("Long ago", { startDate: "2020-01-01" })
    const away = await trip("Archived")
    const ids: string[] = []
    for (const each of [second, over, away]) ids.push((await addSavedPlaceToTrip(anna.id, { tripId: each, savedPlaceId, day: 1 }, database)).id)
    await setTripArchived(anna.id, away, true, database)
    const { onTrips } = await updateSavedPlace(anna.id, { savedPlaceId, phone: "+81 7" }, database)
    expect(onTrips!.fields).toEqual(["phone"])
    expect(new Set(onTrips!.copies.map((copy) => copy.tripId))).toEqual(new Set([tripId, second]))
    await changeTripCopies(anna.id, { savedPlaceId, activityIds: onTrips!.copies.map((copy) => copy.activityId), fields: onTrips!.fields }, database)
    expect([(await cards(tripId))[0].phone, (await cards(second))[0].phone, (await cards(over))[0].phone]).toEqual(["+81 7", "+81 7", "+81 1"])
    expect((await cards(tripId))[0].id).toBe(activityId)
  })

  it("a new address takes its city along", async () => {
    const { tripId, savedPlaceId, activityId } = await both("Omen")
    const { onTrips } = await updateSavedPlace(anna.id, { savedPlaceId, place: at("Omen", "Osaka"), foundCity: { name: "Osaka", country: "JP" } }, database)
    await changeTripCopies(anna.id, { savedPlaceId, activityIds: [activityId], fields: onTrips!.fields }, database)
    expect((await cards(tripId))[0]).toMatchObject({ city: "Osaka", place: { address: "1 Street, Osaka 605-0862, Japan" } })
  })

  it("changes none of the trips when one is refused", async () => {
    const { tripId, savedPlaceId, activityId } = await both("Omen")
    const { id: bens } = await createActivity(ben.id, { tripId: await trip("Ben's", {}, ben), day: 1, title: "Omen" }, database)
    await updateSavedPlace(anna.id, { savedPlaceId, phone: "+81 7" }, database)
    await expect(changeTripCopies(anna.id, { savedPlaceId, activityIds: [activityId, bens], fields: ["phone"] }, database)).rejects.toThrow()
    expect((await cards(tripId))[0].phone).toBe("+81 1")
  })
})

describe("Take it off the trip (part 14)", () => {
  it("keeps it in Places and puts the activity in the trip's bin", async () => {
    const tripId = await trip("Japan")
    const { id } = await createActivity(anna.id, { tripId, day: 1, title: "Tea" }, database)
    await takeOffTrip(anna.id, { activityId: id, city: { name: "Kyoto", country: "JP" } }, database)
    expect(await listSavedPlaces(anna.id, database)).toMatchObject([{ title: "Tea", city: "Kyoto" }])
    const page = await loadTripPage(anna.id, tripId, database)
    expect([page.activities.length, page.binCount]).toEqual([0, 1])
  })

  it("saves no second one, and does neither for somebody else's", async () => {
    const { tripId, activityId } = await both("Omen")
    await expect(takeOffTrip(ben.id, { activityId }, database)).rejects.toThrow(TRAVEL_ERRORS.activityNotFound)
    expect([(await cards(tripId)).length, (await listSavedPlaces(ben.id, database)).length]).toEqual([1, 0])
    await takeOffTrip(anna.id, { activityId }, database)
    expect([(await cards(tripId)).length, (await listSavedPlaces(anna.id, database)).length]).toEqual([0, 1])
  })
})

it("one saved place with all its notes is his alone, and not in the Bin", async () => {
  const id = await save("Omen")
  expect(await getSavedPlace(anna.id, id, database)).toMatchObject({ title: "Omen" })
  await expect(getSavedPlace(ben.id, id, database)).rejects.toThrow(TRAVEL_ERRORS.savedPlaceNotFound)
  await changeSavedPlaces(anna.id, { ids: [id], change: "bin" }, database)
  await expect(getSavedPlace(anna.id, id, database)).rejects.toThrow(TRAVEL_ERRORS.savedPlaceNotFound)
})

it("a trip knows whether there is another one to add a place to (part 31)", async () => {
  const first = await trip("First")
  await trip("Ben's", {}, ben)
  expect((await loadYourPlaces(anna.id, first, database)).otherTrips).toBe(false)
  const second = await trip("Second")
  expect((await loadYourPlaces(anna.id, first, database)).otherTrips).toBe(true)
  await setTripArchived(anna.id, second, true, database)
  expect((await loadYourPlaces(anna.id, first, database)).otherTrips).toBe(false)
})

describe("New trip with your places (part 33)", () => {
  const input = { name: "Kyoto", days: 3, currency: "JPY" as const, startDate: null }

  it("puts the ticked ones in Ideas, in the order listed", async () => {
    const [tea, omen] = [await save("Tea"), await save("Omen")]
    const { id, placesFailed } = await createTripWithPlaces(anna.id, { ...input, placeIds: [omen, tea] }, database)
    expect(placesFailed).toBe(false)
    expect((await cards(id)).map((card) => [card.title, card.day])).toEqual([["Omen", null], ["Tea", null]])
  })

  it("makes the trip whatever happens to the places, and says when none came", async () => {
    const bens = await save("Ben's", {}, ben)
    const { id, placesFailed } = await createTripWithPlaces(anna.id, { ...input, placeIds: [bens] }, database)
    expect([placesFailed, (await cards(id)).length]).toEqual([true, 0])
    const tea = await save("Tea")
    const second = await createTripWithPlaces(anna.id, { ...input, placeIds: [bens, tea] }, database)
    expect([second.placesFailed, (await cards(second.id)).map((card) => card.title)]).toEqual([false, ["Tea"]])
  })
})

it("Save to Places saves it once", async () => {
  const tripId = await trip("Japan")
  const { id } = await createActivity(anna.id, { tripId, day: 1, title: "Tea" }, database)
  await saveActivityAsPlace(anna.id, id, database)
  await saveActivityAsPlace(anna.id, id, database)
  expect(await listSavedPlaces(anna.id, database)).toHaveLength(1)
})
