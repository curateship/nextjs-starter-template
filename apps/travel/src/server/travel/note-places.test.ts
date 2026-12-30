import { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, expect, it } from "vitest"

import { readNotes } from "@/lib/travel/notes"
import { newRule, repeatRuleSchema } from "@/lib/travel/repeat-rules"
import type { CustomShellDb } from "@/server/db"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { createRepeat, setRepeatDays, updateRepeat } from "@/server/travel/repeats"
import { changeSavedPlaces, createSavedPlace, getSavedPlace, unsaveActivity, updateSavedPlace, saveActivityAsPlace, listSavedPlaces } from "@/server/travel/saved-places"
import { copyTrip } from "@/server/travel/trip-admin"
import { createTripNote, saveTripNote } from "@/server/travel/trip-notes"
import { createActivity, createTrip, loadTripPage, updateActivity, updateTrip } from "@/server/travel/trips"

/** Travel features 11, stage 6: a saved place in a trip's notes, and Rate the trip's Save to Places. */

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

const { part: _part, ...DAILY } = repeatRuleSchema.parse(newRule({ startTime: "13:00", durationMinutes: 60 }, {}))

const save = async (title: string, user = anna) =>
  (await createSavedPlace(user.id, { title, typeId: null, place: null, website: null, phone: null }, database)).id
const note = (...ids: string[]) =>
  JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Go" }] }, ...ids.map((savedPlaceId) => ({ type: "notePlace", attrs: { savedPlaceId } }))] })
/** The saved places a stored note points at. */
const inNote = (stored: string) => (readNotes(stored).content ?? []).flatMap((block) => (block.type === "notePlace" ? [block.attrs!.savedPlaceId] : []))

it("every note of a trip keeps his own saved places and drops somebody else's", async () => {
  const [mine, bens] = [await save("Mine"), await save("Ben's", ben)]
  const tripId = (await createTrip(anna.id, { name: "Japan", days: 3, currency: "JPY", startDate: null }, database)).id
  const body = note(mine, bens)
  await updateTrip(anna.id, { tripId, description: body }, database)
  const { id: activityId } = await createActivity(anna.id, { tripId, day: 1, title: "Tea" }, database)
  await updateActivity(anna.id, { activityId, notes: body }, database)
  const { id: noteId } = await createTripNote(anna.id, tripId, database)
  await saveTripNote(anna.id, { noteId, body }, database)
  const repeat = await createRepeat(anna.id, { tripId, title: "Gym", typeId: null, rule: DAILY }, database)
  await updateRepeat(anna.id, { repeatId: repeat.id, fromDay: null, patch: { notes: body } }, database)
  await setRepeatDays(anna.id, { repeatId: repeat.id, days: [{ day: 1, slot: 0 }], patch: { notes: body } }, database)
  const page = await loadTripPage(anna.id, tripId, database)
  const stored = [page.trip.description, page.activities[0].notes, page.notes[0].body, page.repeats![0].notes, page.repeats![0].days[0].notes]
  expect(stored.map(inNote)).toEqual(Array.from({ length: 5 }, () => [mine]))

  const copy = await loadTripPage(anna.id, (await copyTrip(anna.id, { tripId, name: "Copy" }, database)).id, database)
  expect([copy.trip.description, copy.activities[0].notes].map(inNote)).toEqual([[mine], [mine]])
})

it("one in the Bin or deleted for good stays in the note, and a saved place's own notes have none", async () => {
  const [mine, other] = [await save("Mine"), await save("Other")]
  const tripId = (await createTrip(anna.id, { name: "Japan", days: 3, currency: "JPY", startDate: null }, database)).id
  await changeSavedPlaces(anna.id, { ids: [mine], change: "bin" }, database)
  await changeSavedPlaces(anna.id, { ids: [mine], change: "purge" }, database)
  await updateTrip(anna.id, { tripId, description: note(mine) }, database)
  expect(inNote((await loadTripPage(anna.id, tripId, database)).trip.description)).toEqual([mine])
  await updateSavedPlace(anna.id, { savedPlaceId: other, notes: note(mine) }, database)
  expect(inNote((await getSavedPlace(anna.id, other, database)).notes)).toEqual([])
})

it("unticking Save to Places bins every saved twin of the place, and nobody else's", async () => {
  const tripId = (await createTrip(anna.id, { name: "Japan", days: 3, currency: "JPY", startDate: null }, database)).id
  const { id } = await createActivity(anna.id, { tripId, day: 1, title: "Tea" }, database)
  await saveActivityAsPlace(anna.id, id, database)
  await save("Tea")
  await save("Tea", ben)
  await save("Cake")
  expect((await loadTripPage(anna.id, tripId, database)).savedIds).toEqual([id])
  await unsaveActivity(anna.id, id, database)
  expect((await loadTripPage(anna.id, tripId, database)).savedIds).toEqual([])
  expect((await listSavedPlaces(anna.id, database)).map((place) => place.title)).toEqual(["Cake"])
  expect(await listSavedPlaces(anna.id, database, { inBin: true })).toHaveLength(2)
  expect(await listSavedPlaces(ben.id, database)).toHaveLength(1)
})
