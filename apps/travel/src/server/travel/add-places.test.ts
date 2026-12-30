import { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import type { CustomShellDb } from "@/server/db"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { addGoAgainToTrip, addPlacesToTrip, addSavedPlaceToTrip, copyActivityToTrip, createSavedPlace, listSavedPlaces, saveActivityAsPlace } from "@/server/travel/saved-places"
import { createActivity, createTrip, loadTripPage, loadTripsPage, updateActivity } from "@/server/travel/trips"
import { listTypes } from "@/server/travel/types"
import { loadYourPlaces } from "@/server/travel/your-places"

/** Travel features 11, stage 3: his places on their way to a trip. */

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

const KYOTO = { name: "Kiyomizu", address: "Kiyomizu, Higashiyama Ward, Kyoto 605-0862, Japan", lat: null, lng: null, placeId: null }
const trip = async (name: string, patch: object = {}, user = anna) =>
  (await createTrip(user.id, { name, days: 4, currency: "JPY", startDate: null, ...patch }, database)).id
const save = async (title: string, patch: object = {}, user = anna) =>
  (await createSavedPlace(user.id, { title, typeId: null, place: null, website: null, phone: null, ...patch }, database)).id
/** An activity in Kyoto. Its place is saved after it is made, as in the app. */
const placed = async (tripId: string, day: number, title: string) => {
  const made = await createActivity(anna.id, { tripId, day, title }, database)
  await updateActivity(anna.id, { activityId: made.id, place: { ...KYOTO, name: title } }, database)
  return made
}
const cards = async (tripId: string) => (await loadTripPage(anna.id, tripId, database)).activities

describe("a saved place added to a trip", () => {
  it("keeps its nights up to the trip's last night, and is a must do from the start", async () => {
    const japan = await trip("Japan")
    const hotel = await save("Hotel Shibuya")
    await addSavedPlaceToTrip(anna.id, { tripId: japan, savedPlaceId: hotel, day: 2, nights: 2, mustDo: true }, database)
    expect(await cards(japan)).toMatchObject([{ title: "Hotel Shibuya", day: 2, nights: 2, mustDo: true, startTime: null }])
    const inn = await save("Inn")
    await addSavedPlaceToTrip(anna.id, { tripId: japan, savedPlaceId: inn, day: 3, nights: 3 }, database)
    expect((await cards(japan))[1]).toMatchObject({ title: "Inn", nights: 1 })
  })

  it("learns the city of the day it goes on when it has none, and never changes one it has", async () => {
    const japan = await trip("Japan")
    const [bare, temple] = [await save("Bare"), await save("Temple", { place: KYOTO })]
    const city = { name: "Tokyo", country: "JP" }
    await addPlacesToTrip(anna.id, { tripId: japan, day: 1, city, places: [{ id: bare, from: "saved" }, { id: temple, from: "saved" }] }, database)
    const held = new Map((await listSavedPlaces(anna.id, database)).map((place) => [place.title, place.city]))
    expect([held.get("Bare"), held.get("Temple")]).toEqual(["Tokyo", "Kyoto"])
  })

  it("takes a name, a type and a length given in place of its own", async () => {
    const japan = await trip("Japan")
    const [type] = await listTypes(anna.id, database)
    const tea = await save("Tea")
    await addSavedPlaceToTrip(anna.id, { tripId: japan, savedPlaceId: tea, day: 1, title: "Tea with Mo", typeId: type.id, durationMinutes: 45 }, database)
    expect(await cards(japan)).toMatchObject([{ title: "Tea with Mo", typeId: type.id, durationMinutes: 45 }])
    const [bens] = await listTypes(ben.id, database)
    const cake = await save("Cake")
    await expect(addSavedPlaceToTrip(anna.id, { tripId: japan, savedPlaceId: cake, typeId: bens.id }, database)).rejects.toThrow()
  })

  it("gives each of several its own time, and leaves out somebody else's", async () => {
    const japan = await trip("Japan")
    const [lunch, dinner, bens] = [await save("Lunch place"), await save("Dinner place"), await save("Ben's", {}, ben)]
    const result = await addPlacesToTrip(
      anna.id,
      { tripId: japan, day: 1, mustDo: true, places: [{ id: lunch, from: "saved", startTime: "12:00" }, { id: dinner, from: "saved", startTime: "18:00" }, { id: bens, from: "saved" }] },
      database
    )
    expect(result).toMatchObject({ added: 2, already: 0, gone: 1 })
    expect((await cards(japan)).map(({ title, startTime, mustDo }) => [title, startTime, mustDo])).toEqual([["Lunch place", "12:00", true], ["Dinner place", "18:00", true]])
  })
})

describe("a place from another trip", () => {
  it("can be added once it was done there, and never before", async () => {
    const [old, japan] = [await trip("Old"), await trip("Japan")]
    const { id } = await createActivity(anna.id, { tripId: old, day: 1, title: "Ramen" }, database)
    await expect(addGoAgainToTrip(anna.id, { tripId: japan, activityId: id }, database)).rejects.toThrow(TRAVEL_ERRORS.activityNotFound)
    await updateActivity(anna.id, { activityId: id, done: true }, database)
    await addGoAgainToTrip(anna.id, { tripId: japan, activityId: id, day: 2 }, database)
    expect(await cards(japan)).toMatchObject([{ title: "Ramen", day: 2, done: false }])
  })

  it("is copied by Add to another trip whatever it is, with no stars, cost or Done, and nobody else can", async () => {
    const [old, japan] = [await trip("Old"), await trip("Japan")]
    const { id } = await createActivity(anna.id, { tripId: old, day: 1, title: "Ramen", costCents: 1200 }, database)
    await updateActivity(anna.id, { activityId: id, rating: 5, notes: "" }, database)
    await copyActivityToTrip(anna.id, { tripId: japan, activityId: id, day: 2, startTime: "18:00" }, database)
    expect(await cards(japan)).toMatchObject([{ title: "Ramen", day: 2, startTime: "18:00", rating: null, costCents: null, done: false }])
    expect(await cards(old)).toMatchObject([{ title: "Ramen", rating: 5, costCents: 1200 }])
    await expect(copyActivityToTrip(anna.id, { tripId: japan, activityId: id }, database)).rejects.toThrow("Ramen is already on Day 2.")
    const bens = await trip("Ben's", {}, ben)
    await expect(copyActivityToTrip(ben.id, { tripId: bens, activityId: id }, database)).rejects.toThrow(TRAVEL_ERRORS.activityNotFound)
  })
})

it("saving one from a day gives it that day's city, unless its address says another", async () => {
  const japan = await trip("Japan")
  const city = { name: "Tokyo", country: "JP" }
  const [walk, temple] = [
    await createActivity(anna.id, { tripId: japan, day: 1, title: "Walk" }, database),
    await placed(japan, 1, "Temple"),
  ]
  await saveActivityAsPlace(anna.id, walk.id, database, city)
  await saveActivityAsPlace(anna.id, temple.id, database, city)
  const held = new Map((await listSavedPlaces(anna.id, database)).map((place) => [place.title, place.city]))
  expect([held.get("Walk"), held.get("Temple")]).toEqual(["Tokyo", "Kyoto"])
})

it("a trip's own places come beside it: his alone, with the other trips' done ones and the first line of the notes", async () => {
  const [old, japan] = [await trip("Old"), await trip("Japan")]
  for (const [title, tripId] of [["Done there", old], ["Done here", japan]] as const) {
    const { id } = await placed(tripId, 1, title)
    await updateActivity(anna.id, { activityId: id, done: true }, database)
  }
  await save("Mine")
  await save("Ben's", {}, ben)
  const yours = await loadYourPlaces(anna.id, japan, database)
  expect(yours.saved.map((place) => place.title)).toEqual(["Mine"])
  expect(yours.saved[0]).not.toHaveProperty("notes")
  expect(yours.past.map((place) => place.title)).toEqual(["Done there"])
  await expect(loadYourPlaces(ben.id, japan, database)).rejects.toThrow(TRAVEL_ERRORS.tripNotFound)
})

it("the Trips dashboard says which cities each trip goes to", async () => {
  const japan = await trip("Japan", { destination: "Tokyo, Japan" })
  await placed(japan, 2, "Temple")
  const bare = await trip("Bare")
  const { trips } = await loadTripsPage(anna.id, database)
  const cities = (id: string) => trips.find((each) => each.id === id)!.cities!.map((city) => city.name)
  expect(cities(japan)).toEqual(["Tokyo", "Kyoto"])
  expect(cities(bare)).toEqual([])
})
