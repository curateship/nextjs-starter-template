import { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import { readNotes } from "@/lib/travel/notes"
import { uuid } from "@/server/auth/security"
import type { CustomShellDb } from "@/server/db"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import type { AskAi } from "@/server/travel/ai"
import { addSavedPlaceTips } from "@/server/travel/place-tips"
import { addSavedPlaceToTrip, changeSavedPlaces, createSavedPlace, listSavedPlaces, updateSavedPlace } from "@/server/travel/saved-places"
import { travelSavedPlaces } from "@/server/travel/schema"
import { saveSuggestedPlaces, suggestPlaces } from "@/server/travel/suggest-places"
import { createDraftActivities, draftTripPlan, fillTripDay, fillTripGaps } from "@/server/travel/trip-draft"
import { createActivity, createTrip, loadTripPage, updateActivity } from "@/server/travel/trips"
import { listTypes } from "@/server/travel/types"

/** Travel features 11, stage 7: AI that knows his Places. */

let client: PGlite
let database: CustomShellDb
let anna: CustomShellUser
let ben: CustomShellUser
let types: Record<string, string>

beforeEach(async () => {
  ;({ client, db: database } = await createTestDatabase())
  anna = await insertUser(database)
  ben = await insertUser(database)
  types = Object.fromEntries((await listTypes(anna.id, database)).map((type) => [type.builtin, type.id]))
})
afterEach(async () => void (await client.close()))

function aiAnswering(answer: unknown) {
  const asked: string[] = []
  const ask: AskAi = async (_system, prompt) => {
    asked.push(prompt)
    return typeof answer === "string" ? answer : JSON.stringify(answer)
  }
  return { ask, asked }
}
const at = (name: string, city: string) => ({ name, address: `1 Street, ${city} 605-0862, Japan`, lat: 35, lng: 135, placeId: null })
const save = async (title: string, city: string | null, patch: object = {}, user = anna) =>
  (await createSavedPlace(user.id, { title, typeId: null, place: city ? at(title, city) : null, website: null, phone: null, ...patch }, database)).id
const words = (text: string) => JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] })
/** Two nights in Tokyo, then Kyoto. */
async function japan(days = 4) {
  const tripId = (await createTrip(anna.id, { name: "Japan", days, currency: "JPY", startDate: null, destination: "Japan" }, database)).id
  for (const [title, city, day] of [["Hotel Shibuya", "Tokyo", 1], ["Hotel Nishi", "Kyoto", 3]] as const) {
    const { id } = await createActivity(anna.id, { tripId, day, title, typeId: types.hotel, nights: 2 }, database)
    await updateActivity(anna.id, { activityId: id, place: at(title, city) }, database)
  }
  return tripId
}
const idea = (title: string, startTime: string, kind = "food") => ({ title, kind, startTime, minutes: 60 })
const live = async (tripId: string) => (await loadTripPage(anna.id, tripId, database)).activities

describe("AI plans use his Places first (part 37)", () => {
  it("is told the names, types and cities of the ones not on the trip, never the notes, and copies the one it names whole", async () => {
    const tripId = await japan()
    const fuunji = await save("Fuunji", "Tokyo", { typeId: types.food, website: "https://fuunji.example/", phone: "+81 1", photoUrl: "https://example.com/a.jpg" })
    await updateSavedPlace(anna.id, { savedPlaceId: fuunji, notes: words("Secret: Mo says go early") }, database)
    await save("Omen", "Kyoto", { typeId: types.food })
    await save("Pastel", "Lisbon")
    await save("Ben's ramen", "Tokyo", {}, ben)
    await save("Hotel Shibuya", "Tokyo", { typeId: types.hotel })
    const { ask, asked } = aiAnswering({ days: [{ day: 2, activities: [idea("fuunji", "12:00", "sight"), idea("Meiji Shrine", "15:00", "sight")] }] })
    const { items } = await fillTripDay(anna.id, { tripId, day: 2, count: null }, { database, ask })
    expect(asked[0]).toContain("in Tokyo: Fuunji (")
    for (const never of ["Secret", "Omen", "Pastel", "Ben's", "Hotel Shibuya ("]) expect(asked[0]).not.toContain(never)
    expect(items).toMatchObject([
      { title: "Fuunji", typeId: types.food, savedPlaceId: fuunji, startTime: "12:00" },
      { title: "Meiji Shrine", savedPlaceId: null },
    ])
    const looked: string[] = []
    await createDraftActivities(anna.id, { tripId, items }, { database, findPlace: async (name) => (looked.push(name), null), fetchPhoto: null })
    expect(looked).toEqual(["Meiji Shrine"])
    const card = (await live(tripId)).find((each) => each.title === "Fuunji")!
    expect(card).toMatchObject({ day: 2, startTime: "12:00", durationMinutes: 60, website: "https://fuunji.example/", phone: "+81 1", photoUrl: "https://example.com/a.jpg", city: "Tokyo" })
    expect(card.place).toMatchObject({ address: at("", "Tokyo").address })
    expect(card.notes).toContain("Mo says go early")
  })

  it("keeps each to a day in its own city, and uses none twice", async () => {
    const tripId = await japan()
    await save("Fuunji", "Tokyo")
    const omen = await save("Omen", "Kyoto")
    const { ask, asked } = aiAnswering({
      days: [
        { day: 1, activities: [idea("Omen", "12:00"), idea("Sensoji", "14:00")] },
        { day: 3, activities: [idea("Omen", "12:00"), idea("Fuunji", "14:00")] },
        { day: 4, activities: [idea("Omen", "12:00"), idea("Nijo Castle", "14:00")] },
      ],
    })
    // Days 1 and 3 have their hotels, so they are the ones with gaps, and Day 4 has none.
    const { items } = await fillTripGaps(anna.id, { tripId, days: [1, 3], count: null }, { database, ask })
    expect(items.map((item) => [item.day, item.title, item.savedPlaceId])).toEqual([[1, "Sensoji", null], [3, "Omen", omen]])
    expect(asked[0]).toContain("Day 1 is in Tokyo. Day 3 is in Kyoto.")
    const draft = await draftTripPlan(anna.id, { tripId, days: [4] }, { database, ask })
    expect(draft.items.map((item) => [item.title, item.savedPlaceId])).toEqual([["Omen", omen], ["Nijo Castle", null]])
  })

  it("says nothing of them with none there, and makes a deleted one or somebody else's by its name alone", async () => {
    const tripId = await japan()
    const { ask, asked } = aiAnswering({ days: [{ day: 2, activities: [idea("Tea", "12:00")] }] })
    await fillTripDay(anna.id, { tripId, day: 2, count: null }, { database, ask })
    expect(asked[0]).not.toContain("saved")
    const [gone, bens] = [await save("Gone", "Tokyo", { phone: "+81 1" }), await save("Ben's", "Tokyo", { phone: "+81 1" }, ben)]
    await changeSavedPlaces(anna.id, { ids: [gone], change: "bin" }, database)
    const item = { day: 2, typeId: null, startTime: null, durationMinutes: null }
    await createDraftActivities(anna.id, { tripId, items: [{ ...item, title: "Gone", savedPlaceId: gone }, { ...item, title: "Ben's", savedPlaceId: bens }] }, { database, findPlace: null })
    const made = (await live(tripId)).filter((card) => card.typeId === null)
    expect(made.map((card) => [card.title, card.phone])).toEqual([["Gone", null], ["Ben's", null]])
  })

  it("tells at most 60, some from each city", async () => {
    const tripId = await japan()
    for (let index = 0; index < 62; index += 1) await save(`Tokyo ${index}`, "Tokyo")
    await save("Omen", "Kyoto")
    const { ask, asked } = aiAnswering({ days: [{ day: 1, activities: [idea("Tea", "12:00")] }] })
    await fillTripGaps(anna.id, { tripId, days: [1, 3], count: null }, { database, ask })
    expect(asked[0].match(/Tokyo \d+/g)).toHaveLength(59)
    expect(asked[0]).toContain("in Kyoto: Omen")
  })
})

describe("Suggest more with AI (part 38)", () => {
  const kyoto = { name: "Kyoto", country: "JP" }
  const ideas = (...titles: string[]) => ({ ideas: titles.map((title) => ({ title, reason: `${title} is good.` })) })

  it("offers up to five he doesn't have, and never one saved, on the trip or visited", async () => {
    const tripId = await japan()
    const old = (await createTrip(anna.id, { name: "Old", days: 2, currency: "JPY", startDate: null }, database)).id
    const { id } = await createActivity(anna.id, { tripId: old, day: 1, title: "Visited", typeId: types.cafe }, database)
    await updateActivity(anna.id, { activityId: id, place: at("Visited", "Kyoto"), done: true }, database)
    await save("Blue Bottle", "Kyoto", { typeId: types.cafe })
    const { ask, asked } = aiAnswering(ideas("Blue bottle", "Visited", "Hotel Nishi", "A", "B", "A", "C", "D", "E", "F"))
    const { items } = await suggestPlaces(anna.id, { tripId, typeId: types.cafe, city: kyoto }, { database, ask })
    expect(items.map((item) => item.title)).toEqual(["A", "B", "C", "D", "E"])
    expect(items[0].reason).toBe("A is good.")
    expect(asked[0]).toContain("in Kyoto")
    expect(asked[0]).toMatch(/never name one of them: .*Blue Bottle/)
    expect(await listSavedPlaces(anna.id, database)).toHaveLength(1)
  })

  it("a branch in another city is another place", async () => {
    const tripId = await japan()
    await save("Blue Bottle", "Tokyo", { typeId: types.cafe })
    const { items } = await suggestPlaces(anna.id, { tripId, typeId: types.cafe, city: kyoto }, { database, ask: aiAnswering(ideas("Blue Bottle")).ask })
    expect(items).toHaveLength(1)
  })

  it("saves the ticked ones once, with the type and the city, and none past the limit", async () => {
    await saveSuggestedPlaces(anna.id, { typeId: types.cafe, city: kyoto, titles: ["A", "B", "a"] }, database)
    await saveSuggestedPlaces(anna.id, { typeId: types.cafe, city: kyoto, titles: ["B"] }, database)
    const held = await listSavedPlaces(anna.id, database)
    expect(held.map((place) => [place.title, place.typeId, place.city]).sort()).toEqual([["A", types.cafe, "Kyoto"], ["B", types.cafe, "Kyoto"]])
    const [bens] = await listTypes(ben.id, database)
    await expect(saveSuggestedPlaces(anna.id, { typeId: bens.id, city: kyoto, titles: ["C"] }, database)).rejects.toThrow()

    const more = Array.from({ length: 497 }, (_, index) => ({ id: uuid(), ownerUserId: anna.id, title: `Place ${index}`, notes: "", createdAt: new Date() }))
    await database.insert(travelSavedPlaces).values(more)
    await expect(saveSuggestedPlaces(anna.id, { typeId: types.cafe, city: kyoto, titles: ["C", "D"] }, database)).rejects.toThrow(TRAVEL_ERRORS.tooManySavedPlaces)
    expect(await listSavedPlaces(anna.id, database)).toHaveLength(499)
    await saveSuggestedPlaces(anna.id, { typeId: types.cafe, city: kyoto, titles: ["C"] }, database)
    expect(await listSavedPlaces(anna.id, database)).toHaveLength(500)
  })

  it("fails on an answer it can't read, on nothing new, and on somebody else's trip", async () => {
    const tripId = await japan()
    await save("Blue Bottle", "Kyoto")
    const ask = (answer: unknown) => suggestPlaces(anna.id, { tripId, typeId: types.cafe, city: kyoto }, { database, ask: aiAnswering(answer).ask })
    await expect(ask("no idea")).rejects.toThrow(TRAVEL_ERRORS.ideasFailed)
    await expect(ask(ideas("Blue Bottle"))).rejects.toThrow(TRAVEL_ERRORS.suggestedNoneNew)
    await expect(suggestPlaces(ben.id, { tripId, typeId: types.cafe, city: kyoto }, { database, ask: aiAnswering(ideas("A")).ask })).rejects.toThrow(TRAVEL_ERRORS.tripNotFound)
    expect(await listSavedPlaces(anna.id, database)).toHaveLength(1)
  })
})

describe("Tips on a saved place (part 39)", () => {
  const tips = { tips: ["Go early.", "Order the soba.", "Bring cash."] }
  const lines = (notes: string) => JSON.stringify(readNotes(notes))

  it("go after the notes under a heading, keep what was typed meanwhile, and come along to a trip", async () => {
    const id = await save("Omen", "Kyoto")
    await updateSavedPlace(anna.id, { savedPlaceId: id, notes: words("Before") }, database)
    const ask: AskAi = async (_system, prompt) => {
      expect(prompt).toContain("The place is Omen.")
      await updateSavedPlace(anna.id, { savedPlaceId: id, notes: words("Before and during") }, database)
      return JSON.stringify(tips)
    }
    const { notes } = await addSavedPlaceTips(anna.id, { savedPlaceId: id }, { database, ask })
    expect(lines(notes)).toMatch(/Before and during.*"Tips".*Go early.*Bring cash/)
    const tripId = await japan()
    await addSavedPlaceToTrip(anna.id, { tripId, savedPlaceId: id, day: 3 }, database)
    expect((await live(tripId)).find((card) => card.title === "Omen")!.notes).toContain("Order the soba.")
  })

  it("aren't written for somebody else's place, or from an answer it can't read", async () => {
    const id = await save("Omen", "Kyoto")
    await expect(addSavedPlaceTips(ben.id, { savedPlaceId: id }, { database, ask: aiAnswering(tips).ask })).rejects.toThrow(TRAVEL_ERRORS.savedPlaceNotFound)
    await expect(addSavedPlaceTips(anna.id, { savedPlaceId: id }, { database, ask: aiAnswering("sorry").ask })).rejects.toThrow(TRAVEL_ERRORS.tipsFailed)
    expect((await listSavedPlaces(anna.id, database))[0].notes).toBe("")
  })
})
