import { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import type { CustomShellDb } from "@/server/db"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import {
  addPlacesToTrip,
  addSavedPlaceToTrip,
  changeSavedPlaces,
  createSavedPlace,
  listSavedPlaces,
  saveActivitiesAsPlaces,
  saveActivityAsPlace,
  setSavedPlacesType,
  updateSavedPlace,
} from "@/server/travel/saved-places"
import { citiesAreDue, fillPlaceCities } from "@/server/travel/place-cities"
import { travelActivities, travelSavedPlaces } from "@/server/travel/schema"
import { blankActivity, createActivity, createTrip, loadTripPage, updateActivity } from "@/server/travel/trips"
import { listTypes } from "@/server/travel/types"

let client: PGlite
let database: CustomShellDb
let anna: CustomShellUser
let ben: CustomShellUser
let tripId: string
let savedId: string

beforeEach(async () => {
  ;({ client, db: database } = await createTestDatabase())
  anna = await insertUser(database)
  ben = await insertUser(database)
  ;({ id: tripId } = await createTrip(anna.id, { name: "Kyoto", days: 2, currency: "JPY", startDate: null }, database))
  const { id } = await createActivity(anna.id, { tripId, day: 1, title: "Okutan" }, database)
  ;({ id: savedId } = await saveActivityAsPlace(anna.id, id, database))
})

afterEach(async () => {
  await client.close()
})

const saved = async () => (await listSavedPlaces(anna.id, database)).find((place) => place.id === savedId)!

describe("saving an activity as a place (Travel polish 3, part 22)", () => {
  it("adds one place however often it is pressed, and the trip page says it is saved", async () => {
    const page = await loadTripPage(anna.id, tripId, database)
    const okutan = page.activities[0]
    expect(page.savedIds).toEqual([okutan.id])
    expect(await saveActivityAsPlace(anna.id, okutan.id, database)).toEqual({ id: savedId })
    expect(await listSavedPlaces(anna.id, database)).toHaveLength(1)
  })

  it("can be saved again once the place is in the Bin, and never counts someone else's place", async () => {
    const [okutan] = (await loadTripPage(anna.id, tripId, database)).activities
    await changeSavedPlaces(anna.id, { ids: [savedId], change: "bin" }, database)
    expect((await loadTripPage(anna.id, tripId, database)).savedIds).toEqual([])
    const bens = await createTrip(ben.id, { name: "Kyoto", days: 1, currency: "JPY", startDate: null }, database)
    const { id } = await createActivity(ben.id, { tripId: bens.id, day: 1, title: "Okutan" }, database)
    await saveActivityAsPlace(ben.id, id, database)
    expect((await loadTripPage(anna.id, tripId, database)).savedIds).toEqual([])
    expect((await saveActivityAsPlace(anna.id, okutan.id, database)).id).not.toBe(savedId)
    expect((await loadTripPage(anna.id, tripId, database)).savedIds).toEqual([okutan.id])
  })
})

describe("saving many at once (Travel features 6, part 8)", () => {
  it("adds only the places not held yet, once each, done or not, and skips someone else's", async () => {
    const make = (title: string, day: number | null) => createActivity(anna.id, { tripId, day, title }, database).then((made) => made.id)
    const [okutan] = (await loadTripPage(anna.id, tripId, database)).activities
    const ids = [okutan.id, await make("Nishiki Market", null), await make("Fushimi Inari", 2), await make("nishiki market", 1)]
    const bens = await createTrip(ben.id, { name: "Kyoto", days: 1, currency: "JPY", startDate: null }, database)
    const { id: notHers } = await createActivity(ben.id, { tripId: bens.id, day: 1, title: "Ben's bar" }, database)
    expect(await saveActivitiesAsPlaces(anna.id, [...ids, notHers], database)).toEqual({ added: 2 })
    const titles = (await listSavedPlaces(anna.id, database)).map((place) => place.title.toLowerCase()).sort()
    expect(titles).toEqual(["fushimi inari", "nishiki market", "okutan"])
    expect((await loadTripPage(anna.id, tripId, database)).savedIds.sort()).toEqual([...ids].sort())
    expect(await saveActivitiesAsPlaces(anna.id, ids, database)).toEqual({ added: 0 })
    // One with no address is in the city of its day (Travel features 11, shared rule 4).
    const bar = await make("Standing bar", 2)
    await saveActivitiesAsPlaces(anna.id, [bar], database, { [bar]: { name: "Kyoto", country: "JP" } })
    expect((await listSavedPlaces(anna.id, database)).find((place) => place.title === "Standing bar")).toMatchObject({ city: "Kyoto", cityCountry: "JP" })
  })
})

describe("editing a saved place (Travel features 4, part 11)", () => {
  it("changes its name, type and notes, and leaves a copy already on a trip as it was", async () => {
    const { id: osaka } = await createTrip(anna.id, { name: "Osaka", days: 2, currency: "JPY", startDate: null }, database)
    const copy = await addSavedPlaceToTrip(anna.id, { tripId: osaka, savedPlaceId: savedId }, database)
    const food = (await listTypes(anna.id, database)).find((type) => type.builtin === "food")!
    const notes = JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Tofu, book ahead" }] }] })
    await updateSavedPlace(anna.id, { savedPlaceId: savedId, title: "Okutan, Nanzen-ji", typeId: food.id, notes }, database)
    const place = await saved()
    expect(place).toMatchObject({ title: "Okutan, Nanzen-ji", typeId: food.id })
    expect(place.notes).toContain("Tofu, book ahead")
    const card = (await loadTripPage(anna.id, osaka, database)).activities.find((activity) => activity.id === copy.id)
    expect(card?.title).toBe("Okutan")
  })

  it("drops Place and Map blocks from its notes, since it belongs to no trip", async () => {
    const notes = JSON.stringify({
      type: "doc",
      content: [
        { type: "notePlace", attrs: { activityId: "00000000-0000-4000-8000-000000000000" } },
        { type: "paragraph", content: [{ type: "text", text: "Kept" }] },
      ],
    })
    await updateSavedPlace(anna.id, { savedPlaceId: savedId, notes }, database)
    const place = await saved()
    expect(place.notes).not.toContain("notePlace")
    expect(place.notes).toContain("Kept")
  })

  it("clears the credit when the picture goes, and refuses a picture that isn't the person's", async () => {
    await expect(
      updateSavedPlace(anna.id, { savedPlaceId: savedId, photoUrl: "https://elsewhere.example/a.jpg", photoCredit: null }, database)
    ).rejects.toThrow(TRAVEL_ERRORS.pictureNotYours)
    await expect(
      updateSavedPlace(anna.id, { savedPlaceId: savedId, photoUrl: "https://images.unsplash.com/photo-1", photoCredit: null }, database)
    ).rejects.toThrow(TRAVEL_ERRORS.pictureNeedsCredit)
    await updateSavedPlace(anna.id, { savedPlaceId: savedId, photoUrl: null }, database)
    expect(await saved()).toMatchObject({ photoUrl: null, photoCredit: null })
  })

  it("never lets someone else change it, or give it a type that isn't theirs", async () => {
    await expect(updateSavedPlace(ben.id, { savedPlaceId: savedId, title: "Mine now" }, database)).rejects.toThrow(
      TRAVEL_ERRORS.savedPlaceNotFound
    )
    const bensType = (await listTypes(ben.id, database))[0]
    await expect(updateSavedPlace(anna.id, { savedPlaceId: savedId, typeId: bensType.id }, database)).rejects.toThrow(
      TRAVEL_ERRORS.typeNotFound
    )
    expect((await saved()).title).toBe("Okutan")
  })
})

const fuunji = { name: "Fuunji", address: "2-14-3 Yoyogi, Shibuya, Tokyo, Japan", lat: 35.6866, lng: 139.6983, placeId: "g-1", rating: 4.2 }
const make = (title: string, place: typeof fuunji | null = null, userId = anna.id) =>
  createSavedPlace(userId, { title, typeId: null, place, website: null, phone: null }, database).then((made) => made.id)

describe("a saved place's address, links and phone (Travel features 7, part 3)", () => {
  it("changes each, replaces the old place whole, and clears it", async () => {
    await updateSavedPlace(anna.id, { savedPlaceId: savedId, place: fuunji }, database)
    await updateSavedPlace(anna.id, { savedPlaceId: savedId, website: "https://a.example/", menuUrl: "https://b.example/", phone: "+81 3" }, database)
    expect(await saved()).toMatchObject({ place: fuunji, website: "https://a.example/", menuUrl: "https://b.example/", phone: "+81 3" })
    const typed = { name: "By the station", address: "By the station", lat: null, lng: null, placeId: null }
    await updateSavedPlace(anna.id, { savedPlaceId: savedId, place: typed }, database)
    // Google's stars belonged to the old place.
    expect((await saved()).place).toEqual(typed)
    await updateSavedPlace(anna.id, { savedPlaceId: savedId, place: null, phone: null }, database)
    expect(await saved()).toMatchObject({ place: null, phone: null, website: "https://a.example/" })
  })

  it("refuses a place already saved, but not its own, and not one in the Bin", async () => {
    const other = await make("Ramen", fuunji)
    await expect(updateSavedPlace(anna.id, { savedPlaceId: savedId, place: fuunji }, database)).rejects.toThrow(
      "Fuunji is already in Places."
    )
    await updateSavedPlace(anna.id, { savedPlaceId: other, place: { ...fuunji, address: "Yoyogi, Tokyo, Japan" } }, database)
    await changeSavedPlaces(anna.id, { ids: [other], change: "bin" }, database)
    await expect(updateSavedPlace(anna.id, { savedPlaceId: other, phone: "1" }, database)).rejects.toThrow(TRAVEL_ERRORS.savedPlaceNotFound)
    await updateSavedPlace(anna.id, { savedPlaceId: savedId, place: fuunji }, database)
    expect((await saved()).place?.placeId).toBe("g-1")
  })
})

describe("Been here (Travel features 7, part 4)", () => {
  it("starts off, ticks and unticks, and is nobody else's to tick", async () => {
    expect((await saved()).been).toBe(false)
    await updateSavedPlace(anna.id, { savedPlaceId: savedId, been: true }, database)
    expect((await saved()).been).toBe(true)
    await expect(updateSavedPlace(ben.id, { savedPlaceId: savedId, been: false }, database)).rejects.toThrow(
      TRAVEL_ERRORS.savedPlaceNotFound
    )
    await updateSavedPlace(anna.id, { savedPlaceId: savedId, been: false }, database)
    expect((await saved()).been).toBe(false)
  })
})

describe("adding many saved places to a trip (Travel features 7, part 2)", () => {
  let osaka: string
  beforeEach(async () => {
    ;({ id: osaka } = await createTrip(anna.id, { name: "Osaka", days: 2, currency: "JPY", startDate: null }, database))
  })
  const add = (savedPlaceIds: string[], day: number | null = null, userId = anna.id) =>
    addPlacesToTrip(userId, { tripId: osaka, places: savedPlaceIds.map((id) => ({ id, from: "saved" })), day }, database)
  const onDay = async (day: number | null) =>
    (await loadTripPage(anna.id, osaka, database)).activities
      .filter((card) => card.day === day)
      .sort((a, b) => a.position - b.position)
      .map((card) => card.title)

  it("puts them at the end of the day, in the order given", async () => {
    await createActivity(anna.id, { tripId: osaka, day: 2, title: "Breakfast" }, database)
    const [a, b, c] = [await make("A"), await make("B"), await make("C")]
    const result = await add([c, a, b], 2)
    expect(result).toMatchObject({ added: 3, already: 0, gone: 0 })
    expect(await onDay(2)).toEqual(["Breakfast", "C", "A", "B"])
    const first = (await loadTripPage(anna.id, osaka, database)).activities.find((card) => card.id === result.firstId)
    expect(first?.title).toBe("C")
  })

  it("start at the time each was given, and at none in Ideas (Travel features 9, part 44)", async () => {
    const times = async () =>
      new Map((await loadTripPage(anna.id, osaka, database)).activities.map((card) => [card.title, card.startTime]))
    const at = async (day: number | null, ...times: [string, string | null][]) =>
      addPlacesToTrip(
        anna.id,
        { tripId: osaka, places: await Promise.all(times.map(async ([title, startTime]) => ({ id: await make(title), from: "saved" as const, startTime }))), day },
        database
      )
    await at(1, ["A", "22:30"], ["B", "23:30"], ["C", null])
    await at(null, ["D", "09:00"])
    await addSavedPlaceToTrip(anna.id, { tripId: osaka, savedPlaceId: await make("E"), day: 2, startTime: "09:15" }, database)
    expect([...(await times())].sort()).toEqual([["A", "22:30"], ["B", "23:30"], ["C", null], ["D", null], ["E", "09:15"]])
  })

  it("skips the ones already there and twins among the ones picked, and says when all are", async () => {
    const [a, twin, b] = [await make("Ramen", fuunji), await make("Noodles", fuunji), await make("B")]
    await add([b])
    expect(await add([a, twin, b])).toMatchObject({ added: 1, already: 2 })
    expect(await onDay(null)).toEqual(["B", "Ramen"])
    expect(await add([a, b])).toEqual({ firstId: null, added: 0, already: 2, gone: 0 })
  })

  it("leaves out one in the Bin or someone else's, and refuses someone else's trip or a day it hasn't got", async () => {
    const [a, binned, bens] = [await make("A"), await make("Binned"), await make("Ben's", null, ben.id)]
    await changeSavedPlaces(anna.id, { ids: [binned], change: "bin" }, database)
    expect(await add([a, binned, bens])).toMatchObject({ added: 1, already: 0, gone: 2 })
    await expect(add([bens], null, ben.id)).rejects.toThrow(TRAVEL_ERRORS.tripNotFound)
    await expect(add([a], 3)).rejects.toThrow(TRAVEL_ERRORS.dayOutOfRange)
  })

  it("adds none past the trip's 500 activities", async () => {
    await database.insert(travelActivities).values(
      Array.from({ length: 499 }, (_, index) => ({ ...blankActivity(osaka, new Date()), id: `card-${index}`, day: null, position: index, title: `Card ${index}` }))
    )
    const [a, b] = [await make("A"), await make("B")]
    await expect(add([a, b])).rejects.toThrow(TRAVEL_ERRORS.tooManyActivities)
    expect((await onDay(null)).length).toBe(499)
    expect(await add([a])).toMatchObject({ added: 1 })
  })
})

describe("Change type for many saved places (Travel features 11, part 4)", () => {
  it("changes the person's own places alone, and refuses somebody else's type", async () => {
    const cafe = (await listTypes(anna.id, database)).find((type) => type.builtin === "cafe")!
    expect(await setSavedPlacesType(anna.id, { ids: [savedId, "gone"], typeId: cafe.id }, database)).toEqual({ done: [savedId], skipped: ["gone"] })
    expect((await saved()).typeId).toBe(cafe.id)
    expect((await setSavedPlacesType(ben.id, { ids: [savedId], typeId: null }, database)).done).toEqual([])
    const [bens] = await listTypes(ben.id, database)
    await expect(setSavedPlacesType(anna.id, { ids: [savedId], typeId: bens.id }, database)).rejects.toThrow(TRAVEL_ERRORS.typeNotFound)
    expect((await saved()).typeId).toBe(cafe.id)
  })
})

describe("a place's city (Travel features 11, part 2)", () => {
  const at = (address: string) => ({ name: "Tea house", address, lat: null, lng: null, placeId: null })
  const KYOTO = "Nanzen-ji, Kyoto 606-8435, Japan"
  const NIKKO = "2301 Sannai, Nikko, Tochigi 321-1431, Japan"

  it("follows the address, keeps one typed by hand, and reads the address again once it is emptied", async () => {
    expect(await updateSavedPlace(anna.id, { savedPlaceId: savedId, place: at(NIKKO) }, database)).toMatchObject({ city: "Nikko", cityCountry: "JP" })
    // Google's own answer wins over the address.
    await updateSavedPlace(anna.id, { savedPlaceId: savedId, place: at(KYOTO), foundCity: { name: "Uji", country: "JP" } }, database)
    expect((await saved()).city).toBe("Uji")
    await updateSavedPlace(anna.id, { savedPlaceId: savedId, city: "Osaka" }, database)
    expect(await updateSavedPlace(anna.id, { savedPlaceId: savedId, place: at(NIKKO) }, database)).toMatchObject({ city: "Osaka", cityByHand: true })
    expect(await updateSavedPlace(anna.id, { savedPlaceId: savedId, city: "" }, database)).toMatchObject({ city: "Nikko", cityByHand: false })
  })

  it("goes with it onto a trip, and from a card into Saved places", async () => {
    await updateSavedPlace(anna.id, { savedPlaceId: savedId, city: "Osaka, Japan" }, database)
    const trip = await createTrip(anna.id, { name: "Osaka", days: 1, currency: "JPY", startDate: null }, database)
    const { id } = await addSavedPlaceToTrip(anna.id, { tripId: trip.id, savedPlaceId: savedId }, database)
    const card = async () => (await loadTripPage(anna.id, trip.id, database)).activities.find((each) => each.id === id)!
    expect(await card()).toMatchObject({ city: "Osaka", cityCountry: "JP", cityByHand: true })
    // The card has no City line, so a new place brings its own.
    await updateActivity(anna.id, { activityId: id, place: at(NIKKO) }, database)
    expect(await card()).toMatchObject({ city: "Nikko", cityByHand: false })
    await changeSavedPlaces(anna.id, { ids: [savedId], change: "bin" }, database)
    const again = await saveActivityAsPlace(anna.id, id, database)
    expect((await listSavedPlaces(anna.id, database)).find((place) => place.id === again.id)?.city).toBe("Nikko")
  })

  it("is recorded once for places saved before cities were, and never over one typed by hand", async () => {
    await updateSavedPlace(anna.id, { savedPlaceId: savedId, place: at(KYOTO) }, database)
    const { id } = await createActivity(anna.id, { tripId, day: 1, title: "Shrine" }, database)
    await updateActivity(anna.id, { activityId: id, place: at(NIKKO) }, database)
    await database.update(travelActivities).set({ city: null, cityFor: null })
    await database.update(travelSavedPlaces).set({ city: "Uji", cityFor: null, cityByHand: true })
    expect(await citiesAreDue(anna.id, database)).toBe(true)
    expect(await citiesAreDue(ben.id, database)).toBe(false)
    await fillPlaceCities(anna.id, database)
    expect(await citiesAreDue(anna.id, database)).toBe(false)
    expect((await loadTripPage(anna.id, tripId, database)).activities.find((each) => each.id === id)?.city).toBe("Nikko")
    expect((await saved()).city).toBe("Uji")
  })
})
