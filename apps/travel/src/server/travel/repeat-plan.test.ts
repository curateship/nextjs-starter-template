import { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import { newRule, repeatRuleSchema, type RepeatRule } from "@/lib/travel/repeat-rules"
import type { RepeatDayPatch, RepeatPatch } from "@/lib/travel/repeat-schemas"
import type { CustomShellDb } from "@/server/db"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import type { AskAi } from "@/server/travel/ai"
import { loadCalendarFeed, makeCalendarLink } from "@/server/travel/calendar"
import { listRepeatVisits } from "@/server/travel/repeat-visits"
import { binRepeat, createRepeat, setRepeatDays, updateRepeat } from "@/server/travel/repeats"
import { addGoAgainToTrip } from "@/server/travel/saved-places"
import { travelTrips } from "@/server/travel/schema"
import { loadVisitedPins } from "@/server/travel/trip-admin"
import { draftTripPlan, fillTripDay, suggestTripIdeas } from "@/server/travel/trip-draft"
import { forgetOutlook } from "@/server/travel/trip-outlook"
import { listTripPlaces, loadTripsOverview } from "@/server/travel/trips-dashboard"
import { createActivity, createTrip, loadTripPage, loadTripsPage, updateActivity, updateTrip } from "@/server/travel/trips"

/** Travel features 9, stage 2: what the rest of the server does with a trip's repeats. */

let client: PGlite
let database: CustomShellDb
let anna: CustomShellUser
let tripId: string

const AT = new Date("2026-12-01T12:00:00Z")
const GYM = { name: "Gym Central", address: "1 Main St, Vancouver, BC, Canada", lat: 49.2827, lng: -123.1207, placeId: "gym" }
const { part: _part, ...DAILY } = repeatRuleSchema.parse(newRule({ startTime: "13:00", durationMinutes: 120 }, {}))

beforeEach(async () => {
  ;({ client, db: database } = await createTestDatabase())
  anna = await insertUser(database)
  tripId = (await createTrip(anna.id, { name: "Canada", days: 20, currency: "CAD", startDate: "2026-12-17" }, database)).id
  forgetOutlook()
  // Nothing outside answers unless a test says what does.
  vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 500 })))
})

afterEach(async () => {
  vi.unstubAllGlobals()
  await client.close()
})

const make = async (patch: RepeatPatch = {}, rule: Partial<Omit<RepeatRule, "part">> = {}, trip = tripId) => {
  const { id } = await createRepeat(anna.id, { tripId: trip, title: "Gym", rule: { ...DAILY, ...rule } }, database)
  if (Object.keys(patch).length) await updateRepeat(anna.id, { repeatId: id, fromDay: null, patch }, database)
  return id
}
const mark = (repeatId: string, day: number, patch: RepeatDayPatch) =>
  setRepeatDays(anna.id, { repeatId, days: [{ day, slot: 0 }], patch }, database)
const elsewhere = async (name = "Later") => (await createTrip(anna.id, { name, days: 3, currency: "CAD", startDate: null }, database)).id

describe("the phone calendar's file (part 24)", () => {
  /** The file as events, each a map from a line's name to its lines, folded ones joined up. */
  async function events() {
    const { url } = await makeCalendarLink(anna.id, tripId, database)
    const file = (await loadCalendarFeed(url.split("/").at(-1)!, database, AT))!
    return file.replace(/\r\n /g, "").split("BEGIN:VEVENT\r\n").slice(1).map((event) => event.split("END:VEVENT")[0].trim().split("\r\n"))
  }
  const named = (event: string[], name: string) => event.filter((line) => line.startsWith(name))

  it("has one series, with Christmas Day left out and Day 12 at 4:00 PM", async () => {
    await updateTrip(anna.id, { tripId, timeZone: "America/Vancouver" }, database)
    vi.mocked(fetch).mockImplementation(async (url) =>
      Response.json(String(url).includes("PublicHolidays/2026/CA") ? [{ date: "2026-12-25", name: "Christmas Day", global: true }] : [])
    )
    // The hotel says the country, so Day 9 is a holiday.
    const hotel = await createActivity(anna.id, { tripId, day: 1, title: "Hotel" }, database)
    await updateActivity(anna.id, { activityId: hotel.id, place: { ...GYM, name: "Hotel", placeId: "hotel" }, nights: 19 }, database)
    const id = await make()
    await mark(id, 12, { ownTime: { startTime: "16:00", durationMinutes: 60 } })
    const [series, changed, ...rest] = await events()
    expect(rest).toEqual([])
    expect(named(series, "DTSTART")).toEqual(["DTSTART;TZID=America/Vancouver:20261217T130000"])
    expect(named(series, "RRULE")).toEqual(["RRULE:FREQ=DAILY;COUNT=20"])
    expect(named(series, "EXDATE")).toEqual(["EXDATE;TZID=America/Vancouver:20261225T130000"])
    expect(named(series, "DURATION")).toEqual(["DURATION:PT120M"])
    expect(named(changed, "UID")).toEqual(named(series, "UID"))
    expect(named(changed, "RECURRENCE-ID")).toEqual(["RECURRENCE-ID;TZID=America/Vancouver:20261228T130000"])
    expect(named(changed, "DTSTART")).toEqual(["DTSTART;TZID=America/Vancouver:20261228T160000"])
    // A changed day is an event in the series, never one that repeats itself.
    expect(named(changed, "RRULE")).toEqual([])
  })

  it("puts a day spent in another time zone on that zone's clock, and never moves a card's", async () => {
    const at = (day: number, place: { lat: number; lng: number }, title: string) =>
      createActivity(anna.id, { tripId, day, title, startTime: "09:00" }, database).then(({ id }) =>
        updateActivity(anna.id, { activityId: id, place: { name: title, address: "", placeId: null, ...place } }, database)
      )
    await at(1, { lat: 49.2827, lng: -123.1207 }, "Vancouver")
    await at(2, { lat: 49.2827, lng: -123.1207 }, "Vancouver again")
    await at(3, { lat: 43.6532, lng: -79.3832 }, "Toronto")
    await make({}, { to: 3 })
    const [series, toronto] = (await events()).filter((event) => event.includes("SUMMARY:Gym"))
    expect(named(series, "DTSTART")).toEqual(["DTSTART;TZID=America/Vancouver:20261217T130000"])
    expect(named(toronto, "RECURRENCE-ID")).toEqual(["RECURRENCE-ID;TZID=America/Vancouver:20261219T130000"])
    expect(named(toronto, "DTSTART")).toEqual(["DTSTART;TZID=America/Toronto:20261219T130000"])
    // A repeat with a place in Toronto on Day 1 leaves the card after it on the trip's clock.
    await make({ place: { ...GYM, lat: 43.6532, lng: -79.3832 } }, { to: 1, times: [{ slot: 0, startTime: "08:00", durationMinutes: 30 }] })
    await createActivity(anna.id, { tripId, day: 5, title: "Typed", startTime: "10:00" }, database)
    const typed = (await events()).find((event) => event.includes("SUMMARY:Vancouver"))!
    expect(named(typed, "DTSTART")).toEqual(["DTSTART;TZID=America/Vancouver:20261217T090000"])
  })

  it("is a plain event at that day's own time when it runs on one day only", async () => {
    const id = await make({}, { to: 1 })
    await mark(id, 1, { ownTime: { startTime: "16:00", durationMinutes: 60 } })
    const [only, ...rest] = await events()
    expect(rest).toEqual([])
    expect(named(only, "DTSTART")).toEqual(["DTSTART:20261217T160000"])
    expect(named(only, "DURATION")).toEqual(["DURATION:PT60M"])
    expect([...named(only, "RRULE"), ...named(only, "RECURRENCE-ID")]).toEqual([])
  })

  it("leaves it out with Repeats off for the trip, or its own switch off", async () => {
    const id = await make()
    expect(await events()).toHaveLength(1)
    await updateTrip(anna.id, { tripId, repeatsOnPhone: false }, database)
    expect(await events()).toEqual([])
    await updateTrip(anna.id, { tripId, repeatsOnPhone: true }, database)
    await updateRepeat(anna.id, { repeatId: id, fromDay: null, patch: { onPhone: false } }, database)
    expect(await events()).toEqual([])
  })

  // Travel features 9, part 145: the phone reads the file with nobody signed in, so the trip keeps the choice.
  it("leaves out a type that is off for the trip's calendar, at the same link", async () => {
    await make()
    expect(await events()).toHaveLength(1)
    await updateTrip(anna.id, { tripId, phoneTypesOff: ["none"] }, database)
    expect(await events()).toEqual([])
    await updateTrip(anna.id, { tripId, phoneTypesOff: [] }, database)
    expect(await events()).toHaveLength(1)
  })
})

describe("the AI plans round a repeat", () => {
  const answering = (activities: { title: string; startTime: string; minutes: number }[], day = 1) => {
    const asked: string[] = []
    const ask: AskAi = async (_system, prompt) => {
      asked.push(prompt)
      return JSON.stringify({ days: [{ day, activities: activities.map((each) => ({ kind: "sight", ...each })) }] })
    }
    return { ask, asked }
  }
  const ideas = [
    { title: "Stanley Park", startTime: "09:00", minutes: 90 },
    { title: "Aquarium", startTime: "13:30", minutes: 60 },
    { title: "Dinner", startTime: "18:00", minutes: 60 },
  ]
  beforeEach(() => updateTrip(anna.id, { tripId, destination: "Vancouver" }, database))

  it("fills a day around its time, unless it can be booked over", async () => {
    const id = await make()
    const { ask, asked } = answering(ideas)
    const filled = await fillTripDay(anna.id, { tripId, day: 1, count: null }, { database, ask })
    expect(filled.items.map((item) => item.title)).toEqual(["Stanley Park", "Dinner"])
    expect(asked[0]).toContain("Gym at 1:00 PM for 120 minutes")
    expect(asked[0]).toContain("8:00 to 13:00".replace("8:00", "08:00"))
    await updateRepeat(anna.id, { repeatId: id, fromDay: null, patch: { bookOver: true } }, database)
    expect((await fillTripDay(anna.id, { tripId, day: 1, count: null }, { database, ask })).items).toHaveLength(3)
  })

  it("drafts a day that has only repeats, and drops what lands on one", async () => {
    await make()
    const { ask, asked } = answering(ideas)
    const draft = await draftTripPlan(anna.id, { tripId, days: [1] }, { database, ask })
    expect(draft.items.map((item) => item.title)).toEqual(["Stanley Park", "Dinner"])
    expect(asked[0]).toContain("free 08:00 to 13:00 and 15:00 to 20:00")
  })

  it("never suggests a place that is already a repeat", async () => {
    await make({ place: GYM })
    const ask: AskAi = async (_system, prompt) => {
      expect(prompt).toContain("never plan these again: Gym")
      return JSON.stringify({ ideas: ["Gym Central", "Stanley Park"].map((title) => ({ title, kind: "sight", reason: "Good" })) })
    }
    expect((await suggestTripIdeas(anna.id, { tripId }, { database, ask })).items.map((item) => item.title)).toEqual(["Stanley Park"])
  })
})

describe("places been to, a repeat once", () => {
  it("counts once however many days are done, on the last of them, and not at all with none", async () => {
    const id = await make({ place: GYM, rating: 4 })
    expect(await listTripPlaces(anna.id, database)).toEqual([])
    expect(await loadVisitedPins(anna.id, database)).toEqual([])
    for (const day of [2, 5, 3]) await mark(id, day, { done: true })
    expect(await listTripPlaces(anna.id, database)).toMatchObject([{ id, title: "Gym", day: 5, done: true, rating: 4, repeat: true }])
    expect(await loadVisitedPins(anna.id, database)).toMatchObject([{ activityId: id, title: "Gym", lat: GYM.lat }])
    // Its card on another trip says Been here.
    const later = await elsewhere()
    const card = await createActivity(anna.id, { tripId: later, day: 1, title: "Workout" }, database)
    await updateActivity(anna.id, { activityId: card.id, place: GYM }, database)
    expect((await loadTripPage(anna.id, later, database)).beenHere).toMatchObject([{ activityId: card.id, visitId: id, date: "2026-12-21", more: 0 }])
  })

  it("is one place over both halves, and none once it or its trip is in the bin", async () => {
    const id = await make({ place: GYM })
    await mark(id, 2, { done: true })
    await updateRepeat(anna.id, { repeatId: id, fromDay: 10, patch: { rule: { times: [{ slot: 0, startTime: "16:00", durationMinutes: 60 }] } } }, database)
    await mark(id, 12, { done: true })
    expect((await listRepeatVisits(anna.id, database)).map((visit) => visit.day)).toEqual([12])
    const ben = await insertUser(database)
    expect(await listRepeatVisits(ben.id, database)).toEqual([])
    await database.update(travelTrips).set({ deletedAt: AT }).where(eq(travelTrips.id, tripId))
    expect(await listRepeatVisits(anna.id, database)).toEqual([])
    await database.update(travelTrips).set({ deletedAt: null }).where(eq(travelTrips.id, tripId))
    await binRepeat(anna.id, { repeatId: id, fromDay: null }, database)
    expect(await listRepeatVisits(anna.id, database)).toEqual([])
  })

  it("is in Go again once ticked, and is copied to a trip as a card", async () => {
    const id = await make({ place: GYM, goAgain: true })
    expect((await listRepeatVisits(anna.id, database)).map(({ id: visit, goAgain }) => ({ visit, goAgain }))).toEqual([{ visit: id, goAgain: true }])
    const later = await elsewhere()
    await addGoAgainToTrip(anna.id, { tripId: later, activityId: id, day: 2 }, database)
    expect((await loadTripPage(anna.id, later, database)).activities).toMatchObject([{ title: "Gym", day: 2, place: GYM }])
    const ben = await insertUser(database)
    const bens = (await createTrip(ben.id, { name: "Ben's", days: 2, currency: "CAD", startDate: null }, database)).id
    await expect(addGoAgainToTrip(ben.id, { tripId: bens, activityId: id }, database)).rejects.toThrow(TRAVEL_ERRORS.activityNotFound)
  })
})

describe("the Trips dashboard", () => {
  it("adds a repeat's cost to the trip's money for the days it runs, as the Budget block does", async () => {
    await createActivity(anna.id, { tripId, day: 1, title: "Museum", costCents: 5000 }, database)
    const id = await make({ costCents: 1200 })
    const planned = async () => (await loadTripsOverview(anna.id, database)).money[0].plannedCents
    expect(await planned()).toBe(5000 + 20 * 1200)
    await mark(id, 4, { skip: "hand" })
    expect(await planned()).toBe(5000 + 19 * 1200)
    await updateRepeat(anna.id, { repeatId: id, fromDay: null, patch: { costOnce: true } }, database)
    expect(await planned()).toBe(5000 + 1200)
  })

  it("says which trips have repeats, for Copy trip to ask (part 34)", async () => {
    const plain = await elsewhere()
    const id = await make()
    const asks = async () => Object.fromEntries((await loadTripsPage(anna.id, database)).trips.map((trip) => [trip.id, trip.hasRepeats]))
    expect(await asks()).toEqual({ [plain]: false, [tripId]: true })
    await binRepeat(anna.id, { repeatId: id, fromDay: null }, database)
    expect(await asks()).toEqual({ [plain]: false, [tripId]: false })
  })
})
