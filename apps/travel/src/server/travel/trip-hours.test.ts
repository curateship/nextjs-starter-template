import type { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import { DEFAULT_TRIP_HOURS } from "@/lib/travel/rules"
import type { CustomShellDb } from "@/server/db"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { copyDays, moveDay, swapDays } from "@/server/travel/days"
import { copyTrip } from "@/server/travel/trip-admin"
import { giveSampleTrip } from "@/server/travel/sample"
import { createActivity, createTrip, loadTripPage, setDayHours, setDayInfo, updateActivity, updateTrip } from "@/server/travel/trips"

/** Travel features 9, part 2: a trip's Available time. */

let client: PGlite
let database: CustomShellDb
let anna: CustomShellUser
let ben: CustomShellUser
let tripId: string

beforeEach(async () => {
  ;({ client, db: database } = await createTestDatabase())
  anna = await insertUser(database, { name: "Anna" })
  ben = await insertUser(database, { name: "Ben" })
  tripId = (await createTrip(anna.id, { name: "Tokyo", days: 3, currency: "JPY", startDate: null }, database)).id
})
afterEach(async () => await client.close())

const hoursOfOwner = async (who: CustomShellUser, id: string) => (await loadTripPage(who.id, id, database)).trip.hours
const hoursOf = (id = tripId) => hoursOfOwner(anna, id)
const dayInfo = async () => (await loadTripPage(anna.id, tripId, database)).trip.dayInfo

describe("a trip's available time", () => {
  it("starts at 8:00 AM to 8:00 PM, and saves only what changed", async () => {
    expect(await hoursOf()).toEqual(DEFAULT_TRIP_HOURS)
    await Promise.all([
      updateTrip(anna.id, { tripId, hours: { from: "09:00" } }, database),
      updateTrip(anna.id, { tripId, hours: { to: "17:00" } }, database),
    ])
    expect(await hoursOf()).toEqual({ ...DEFAULT_TRIP_HOURS, from: "09:00", to: "17:00" })
  })

  it("takes 12:00 AM as midnight and an end up to 6:00 AM as the next morning's, and refuses a later one", async () => {
    for (const to of ["00:00", "01:00", "06:00"]) {
      await updateTrip(anna.id, { tripId, hours: { from: "10:00", to } }, database)
      expect(await hoursOf()).toMatchObject({ from: "10:00", to })
    }
    await expect(updateTrip(anna.id, { tripId, hours: { to: "06:30" } }, database)).rejects.toThrow(TRAVEL_ERRORS.hoursEndFirst)
    await expect(updateTrip(anna.id, { tripId, hours: { weekend: { from: "10:00", to: "09:00" } } }, database)).rejects.toThrow(TRAVEL_ERRORS.hoursEndFirst)
    expect(await hoursOf()).toMatchObject({ from: "10:00", to: "06:00", weekend: null })
  })

  it("starts a new trip with the last one's hours, never the sample's or another person's", async () => {
    const make = async (who = anna) => hoursOfOwner(who, (await createTrip(who.id, { name: "Next", days: 2, currency: "JPY", startDate: null }, database)).id)
    const mine = { from: "10:00", to: "01:00", weekend: { from: "11:00", to: "18:00" }, step: 15 as const, gap: 30 as const }
    await updateTrip(anna.id, { tripId, hours: mine }, database)
    await giveSampleTrip(anna.id, database)
    expect(await make()).toEqual(mine)
    expect(await make(ben)).toEqual(DEFAULT_TRIP_HOURS)
  })

  it("goes with a copy of the trip, and nobody else can change it", async () => {
    await updateTrip(anna.id, { tripId, hours: { from: "10:00" } }, database)
    const copy = await copyTrip(anna.id, { tripId, name: "Again" }, database)
    expect(await hoursOf(copy.id)).toMatchObject({ from: "10:00", to: "20:00" })
    await expect(updateTrip(ben.id, { tripId, hours: { from: "07:00" } }, database)).rejects.toThrow(TRAVEL_ERRORS.tripNotFound)
  })
})

describe("a day's own hours (parts 74 and 76)", () => {
  const EARLY = { from: "06:00", to: "20:00" }
  const set = (first: number, last: number, hours: Partial<typeof EARLY> | null, who = anna) => setDayHours(who.id, { tripId, first, last, hours }, database)

  it("sets From or To alone, two at once, and leaves the day's description", async () => {
    await Promise.all([set(2, 2, { from: "06:00" }), setDayInfo(anna.id, { tripId, day: 2, note: "Early train" }, database), set(2, 2, { to: "22:00" })])
    expect(await dayInfo()).toEqual([{ note: "" }, { note: "Early train", hours: { from: "06:00", to: "22:00" } }, { note: "" }])
    await set(2, 2, null)
    expect((await dayInfo())[1]).toEqual({ note: "Early train" })
  })

  it("writes the same hours on a stretch, each its own, and none where they are the trip's", async () => {
    await set(1, 3, EARLY)
    await set(3, 3, { to: "18:00" })
    expect((await dayInfo()).map((day) => day.hours)).toEqual([EARLY, EARLY, { from: "06:00", to: "18:00" }])
    await set(1, 1, { from: "08:00" })
    expect((await dayInfo())[0]).toEqual({ note: "" })
  })

  it("goes with a day that is moved or swapped, and not with one that is copied", async () => {
    await set(1, 1, EARLY)
    await createActivity(anna.id, { tripId, day: 1, title: "Tea" }, database)
    const on = async () => (await dayInfo()).map((day) => day.hours?.from ?? null)
    await copyDays(anna.id, { tripId, copies: [{ from: 1, to: 2 }] }, database)
    expect(await on()).toEqual(["06:00", null, null])
    await moveDay(anna.id, { tripId, from: 1, to: 3 }, database)
    expect(await on()).toEqual([null, null, "06:00"])
    await swapDays(anna.id, { tripId, from: 3, to: 2 }, database)
    expect(await on()).toEqual([null, "06:00", null])
  })

  it("refuses a day past the end, hours that end first, and anybody else", async () => {
    await expect(set(2, 4, EARLY)).rejects.toThrow(TRAVEL_ERRORS.dayOutOfRange)
    await expect(set(3, 2, EARLY)).rejects.toThrow(TRAVEL_ERRORS.dayOutOfRange)
    await expect(set(1, 1, { from: "21:00" })).rejects.toThrow(TRAVEL_ERRORS.hoursEndFirst)
    await expect(set(1, 1, EARLY, ben)).rejects.toThrow(TRAVEL_ERRORS.tripNotFound)
    expect(await dayInfo()).toEqual([{ note: "" }, { note: "" }, { note: "" }])
  })
})

describe("a time after midnight (part 77)", () => {
  it("is kept on its day, and nothing past 29:59 is a time", async () => {
    const { id } = await createActivity(anna.id, { tripId, day: 1, title: "Bar", startTime: "24:30" }, database)
    expect((await loadTripPage(anna.id, tripId, database)).activities[0]).toMatchObject({ day: 1, startTime: "24:30" })
    await updateActivity(anna.id, { activityId: id, startTime: "00:30" }, database)
    await expect(updateActivity(anna.id, { activityId: id, startTime: "31:00" }, database)).rejects.toThrow()
  })
})
