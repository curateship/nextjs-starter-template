import { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import { newRule, repeatRuleSchema, type RepeatRule } from "@/lib/travel/repeat-rules"
import type { RepeatCardInput, RepeatDayPatch } from "@/lib/travel/repeat-schemas"
import { addDays, todayIn } from "@/lib/travel/dates"
import type { CustomShellDb } from "@/server/db"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { cardFromRepeat, repeatFromCard, repeatFromCopies } from "@/server/travel/repeat-swap"
import { createRepeat, setRepeatDays, switchRepeat, updateRepeat } from "@/server/travel/repeats"
import { lastTripRepeats } from "@/server/travel/repeats-from-last-trip"
import { travelActivities, travelRepeatDays, travelRepeats } from "@/server/travel/schema"
import { listTodaysRepeats } from "@/server/travel/todays-repeats"
import { copyTrip } from "@/server/travel/trip-admin"
import { createActivity, createTrip, loadTripPage, updateActivity } from "@/server/travel/trips"

/** Travel features 9, stage 7: cards and repeats made from each other, the switch, Overview's list and a new trip's repeats. */

let client: PGlite
let database: CustomShellDb
let anna: CustomShellUser
let ben: CustomShellUser
let tripId: string

const DAYS: RepeatCardInput["rule"] = { kind: "daily", weekdays: [], everyOther: false, every: 2, perWeek: 3, from: null, to: null, after: null }
const { part: _part, ...DAILY } = repeatRuleSchema.parse(newRule({ startTime: "13:00", durationMinutes: 120 }, {}))

beforeEach(async () => {
  ;({ client, db: database } = await createTestDatabase())
  anna = await insertUser(database)
  ben = await insertUser(database)
  tripId = (await createTrip(anna.id, { name: "Canada", days: 30, currency: "CAD", startDate: "2026-12-17" }, database)).id
})
afterEach(async () => {
  await client.close()
})

const page = (id = tripId) => loadTripPage(anna.id, id, database)
const addCard = async (day: number | null, more: Record<string, unknown> = {}) => {
  const { id } = await createActivity(anna.id, { tripId, day, title: "Video", startTime: "13:00", durationMinutes: 120 }, database)
  if (Object.keys(more).length) await updateActivity(anna.id, { activityId: id, ...more }, database)
  return id
}
const addRepeat = async (rule: Partial<RepeatRule> = {}, title = "Video", trip = tripId) =>
  (await createRepeat(anna.id, { tripId: trip, title, rule: { ...DAILY, ...rule } }, database)).id
const mark = (repeatId: string, day: number, patch: RepeatDayPatch) => setRepeatDays(anna.id, { repeatId, days: [{ day, slot: 0 }], patch }, database)
const cards = () => database.select().from(travelActivities)
const dayRows = () => database.select().from(travelRepeatDays)

describe("Repeat on a card (part 108)", () => {
  it("is on every day with everything the card had, one card fewer, and keeps the card's id and its Done", async () => {
    const id = await addCard(4, { costCents: 1200, rating: 4, website: "https://a.test", done: true })
    expect(await repeatFromCard(anna.id, { activityId: id, rule: DAYS, shown: false }, database)).toEqual({ id })
    const { activities, repeats } = await page()
    expect(activities).toEqual([])
    expect(await cards()).toEqual([])
    expect(repeats![0]).toMatchObject({ id, title: "Video", costCents: 1200, rating: 4, website: "https://a.test", rule: { times: [{ slot: 0, startTime: "13:00", durationMinutes: 120 }] } })
    expect(repeats![0].days).toMatchObject([{ day: 4, slot: 0, done: true }])
  })

  it("is on the card's day alone for so many times a week, and shown on a day the picked ones leave out", async () => {
    const weekly = await addCard(4)
    await repeatFromCard(anna.id, { activityId: weekly, rule: { ...DAYS, kind: "weekly" }, shown: false }, database)
    const other = await addCard(5)
    await repeatFromCard(anna.id, { activityId: other, rule: { ...DAYS, from: 10 }, shown: true }, database)
    expect((await dayRows()).map((row) => [row.day, row.added, row.shown])).toEqual([[4, true, false], [5, false, true]])
  })

  it("refuses a stay and another person's card", async () => {
    const stay = await addCard(2, { nights: 2 })
    await expect(repeatFromCard(anna.id, { activityId: stay, rule: DAYS, shown: false }, database)).rejects.toThrow(TRAVEL_ERRORS.stayCantRepeat)
    const id = await addCard(3)
    await expect(repeatFromCard(ben.id, { activityId: id, rule: DAYS, shown: false }, database)).rejects.toThrow()
    expect(await cards()).toHaveLength(2)
  })
})

describe("Make one repeat (part 109)", () => {
  it("joins 94 copies' worth into one, on their days, without one of them left", async () => {
    const ids = [await addCard(2), await addCard(5, { startTime: "16:00" }), await addCard(9, { done: true })]
    const { id } = await repeatFromCopies(anna.id, ids, database)
    expect(id).toBe(ids[0])
    expect(await cards()).toEqual([])
    const [repeat] = (await page()).repeats!
    expect(repeat.rule.kind).toBe("days")
    expect(repeat.days.map((row) => [row.day, row.added, row.ownTime?.startTime ?? null, row.done])).toEqual([[2, true, null, false], [5, true, "16:00", false], [9, true, null, true]])
  })

  it("refuses two names, one card twice and another person's, changing nothing", async () => {
    const one = await addCard(2)
    const { id: lunch } = await createActivity(anna.id, { tripId, day: 3, title: "Lunch" }, database)
    await expect(repeatFromCopies(anna.id, [one, lunch], database)).rejects.toThrow(TRAVEL_ERRORS.notCopies)
    await expect(repeatFromCopies(anna.id, [one, one], database)).rejects.toThrow(TRAVEL_ERRORS.notCopies)
    await expect(repeatFromCopies(ben.id, [one, lunch], database)).rejects.toThrow()
    expect(await cards()).toHaveLength(2)
    expect(await database.select().from(travelRepeats)).toEqual([])
  })
})

describe("Make this day its own card (part 110)", () => {
  it("has the day's own time, notes and Done, and the day has the repeat no more until it is put back", async () => {
    const id = await addRepeat()
    await updateRepeat(anna.id, { repeatId: id, fromDay: null, patch: { costCents: 500 } }, database)
    await mark(id, 9, { ownTime: { startTime: "16:00", durationMinutes: 60 }, done: true })
    const made = await cardFromRepeat(anna.id, { repeatId: id, day: 9, slot: 0 }, database)
    const [card] = await cards()
    expect(card).toMatchObject({ id: made.id, day: 9, title: "Video", startTime: "16:00", durationMinutes: 60, done: true, costCents: 500 })
    expect(await dayRows()).toMatchObject([{ day: 9, skip: "card", done: false, ownTime: null }])
    await mark(id, 9, { skip: null })
    expect(await dayRows()).toEqual([])
    await expect(cardFromRepeat(ben.id, { repeatId: id, day: 3, slot: 0 }, database)).rejects.toThrow(TRAVEL_ERRORS.repeatNotFound)
  })

  it("leaves a cost counted once with the repeat", async () => {
    const id = await addRepeat()
    await updateRepeat(anna.id, { repeatId: id, fromDay: null, patch: { costCents: 6000, costOnce: true } }, database)
    await cardFromRepeat(anna.id, { repeatId: id, day: 9, slot: 0 }, database)
    expect((await cards())[0].costCents).toBeNull()
  })
})

describe("the switch (part 119)", () => {
  it("goes off and on over both halves, and nobody else's", async () => {
    const id = await addRepeat()
    await updateRepeat(anna.id, { repeatId: id, fromDay: 10, patch: { title: "Later" } }, database)
    await switchRepeat(anna.id, { repeatId: id, on: false }, database)
    const off = await database.select({ offDays: travelRepeats.offDays }).from(travelRepeats)
    expect(off.map((row) => row.offDays.at(-1)?.to)).toEqual([null, null])
    await switchRepeat(anna.id, { repeatId: id, on: true }, database)
    expect((await page()).repeats!.map((repeat) => repeat.offDays.filter((each) => each.to === null))).toEqual([[], []])
    await expect(switchRepeat(ben.id, { repeatId: id, on: false }, database)).rejects.toThrow(TRAVEL_ERRORS.repeatNotFound)
  })
})

describe("Today's repeats on Overview (part 134)", () => {
  it("lists what repeats today, in its day's order, with the tick the Board shows", async () => {
    expect(await listTodaysRepeats(anna.id, database, new Date("2026-06-01T12:00:00Z"))).toEqual({ onTrip: false, repeats: [] })
    const today = todayIn(null)
    const { id: now } = await createTrip(anna.id, { name: "Now", days: 5, currency: "CAD", startDate: addDays(today, -1) }, database)
    const late = await addRepeat({}, "Late", now)
    const early = await addRepeat({ times: [{ slot: 0, startTime: "09:00", durationMinutes: 30 }] }, "Early", now)
    await mark(early, 2, { done: true })
    await mark(late, 3, { done: true })
    const { onTrip, repeats } = await listTodaysRepeats(anna.id, database)
    expect(onTrip).toBe(true)
    expect(repeats.map((each) => [each.title, each.done, each.day, each.tripName])).toEqual([["Early", true, 2, "Now"], ["Late", false, 2, "Now"]])
    expect((await listTodaysRepeats(ben.id, database)).onTrip).toBe(false)
  })
})

describe("a new trip brings your repeats (part 135)", () => {
  const place = { name: "Studio", address: "Toronto", lat: 43.6, lng: -79.4 }
  const lastOf = (user = anna) => lastTripRepeats(user.id, database)

  it("lists the last trip's, and starts the ticked ones on the first day without its place, changed days or Done", async () => {
    const id = await addRepeat({ from: 3, to: 9 })
    await addRepeat({ kind: "weekly" }, "Gym")
    await updateRepeat(anna.id, { repeatId: id, fromDay: null, patch: { place: place as never, website: "https://a.test", costCents: 900, rating: 5, onlyCity: { name: "Toronto", lat: 43.6, lng: -79.4 } } }, database)
    await mark(id, 5, { done: true })
    const listed = await lastOf()
    expect(listed.map((each) => [each.title, each.line])).toEqual([["Video", "Every day · 1:00 PM"], ["Gym", "3 times a week · 1:00 PM"]])
    const made = await createTrip(anna.id, { name: "Next", days: 8, currency: "CAD", startDate: null, repeatIds: [listed[0].id] }, database)
    const { repeats } = await page(made.id)
    expect(repeats).toHaveLength(1)
    expect(repeats![0]).toMatchObject({ title: "Video", place: null, website: null, onlyCity: null, rating: null, costCents: 900, days: [], rule: { from: null, to: null, kind: "daily" } })
    // The old trip keeps its own.
    expect((await page()).repeats!.find((each) => each.id === id)!.place).toMatchObject({ name: "Studio" })
  })

  it("has no list after a trip with none, or for somebody else, whose repeats can't be brought", async () => {
    const id = await addRepeat()
    expect(await lastOf(ben)).toEqual([])
    const { id: bens } = await createTrip(ben.id, { name: "Ben's", days: 3, currency: "CAD", startDate: null, repeatIds: [id] }, database)
    expect((await loadTripPage(ben.id, bens, database)).repeats).toEqual([])
    await createTrip(anna.id, { name: "Empty", days: 3, currency: "CAD", startDate: null }, database)
    expect(await lastOf()).toEqual([])
  })

  it("leaves a cost in another currency behind", async () => {
    const id = await addRepeat()
    await updateRepeat(anna.id, { repeatId: id, fromDay: null, patch: { costCents: 900 } }, database)
    const made = await createTrip(anna.id, { name: "Tokyo", days: 8, currency: "JPY", startDate: null, repeatIds: [id] }, database)
    expect((await page(made.id)).repeats![0].costCents).toBeNull()
  })
})

describe("Copy trip with a repeat on days of its own", () => {
  it("keeps the days it was put on, without their Done", async () => {
    const ids = [await addCard(2), await addCard(5, { done: true })]
    const { id } = await repeatFromCopies(anna.id, ids, database)
    const copy = await copyTrip(anna.id, { tripId, name: "Again" }, database)
    const [repeat] = (await page(copy.id)).repeats!
    expect(repeat.id).not.toBe(id)
    expect(repeat.days.map((row) => [row.day, row.added, row.done])).toEqual([[2, true, false], [5, true, false]])
    expect(await database.select().from(travelRepeatDays).where(eq(travelRepeatDays.repeatId, id))).toHaveLength(2)
  })
})
