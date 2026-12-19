import { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import type { CustomShellDb } from "@/server/db"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { addSavedPlaceToTrip, changeSavedPlaces, listSavedPlaces, saveActivitiesAsPlaces, saveActivityAsPlace, updateSavedPlace } from "@/server/travel/saved-places"
import { createActivity, createTrip, loadTripPage } from "@/server/travel/trips"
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
