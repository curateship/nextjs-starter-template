import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import { newRule, repeatRuleSchema } from "@/lib/travel/repeat-rules"
import type { CustomShellDb } from "@/server/db"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { addDays, copyDays, moveDays, removeDays } from "@/server/travel/days"
import { createRepeat } from "@/server/travel/repeats"
import { travelActivities, travelRepeats } from "@/server/travel/schema"
import { createActivity, createTrip, loadTripPage, MAX_ACTIVITIES, setDayHours, setDayInfo, updateActivity } from "@/server/travel/trips"

/** Travel features 9, stage 9: whole days, several in one save. */

let client: PGlite
let database: CustomShellDb
let anna: CustomShellUser
let ben: CustomShellUser
let tripId: string

beforeEach(async () => {
  ;({ client, db: database } = await createTestDatabase())
  anna = await insertUser(database, { name: "Anna" })
  ben = await insertUser(database, { name: "Ben" })
  tripId = (await createTrip(anna.id, { name: "Canada", days: 45, currency: "CAD", startDate: null }, database)).id
})
afterEach(async () => await client.close())

const add = async (day: number | null, title: string) => (await createActivity(anna.id, { tripId, day, title }, database)).id
const page = () => loadTripPage(anna.id, tripId, database)
/** Every day with cards on it, "9: Tea, Lunch". */
async function planned() {
  const { activities } = await page()
  const days = [...new Set(activities.map((activity) => activity.day))].sort((a, b) => (a ?? 0) - (b ?? 0))
  return days.map(
    (day) => `${day ?? "Ideas"}: ${activities.filter((each) => each.day === day).sort((a, b) => a.position - b.position).map((each) => each.title).join(", ")}`
  )
}

describe("Copy day to, for several days (part 148)", () => {
  it("copies onto each in one go, after what is there, and leaves repeats", async () => {
    await add(1, "Tea")
    await add(1, "Temple")
    await add(4, "Lunch")
    const { part: _part, ...rule } = repeatRuleSchema.parse(newRule({ startTime: "13:00", durationMinutes: 120 }, {}))
    await createRepeat(anna.id, { tripId, title: "Working on video editing", rule }, database)
    expect((await copyDays(anna.id, { tripId, copies: [2, 4, 9].map((to) => ({ from: 1, to })) }, database)).created).toHaveLength(6)
    expect(await planned()).toEqual(["1: Tea, Temple", "2: Tea, Temple", "4: Lunch, Tea, Temple", "9: Tea, Temple"])
    expect(await database.select().from(travelRepeats)).toHaveLength(1)
  })

  it("adds nothing at all when the last of them would pass the 500", async () => {
    const id = await add(1, "Tea")
    const [row] = await database.select().from(travelActivities).where(eq(travelActivities.id, id))
    await database.insert(travelActivities).values(Array.from({ length: MAX_ACTIVITIES - 3 }, (_, index) => ({ ...row, id: `more-${index}`, day: null, position: index })))
    // 498 are on the trip, so two more fit and three don't.
    await expect(copyDays(anna.id, { tripId, copies: [2, 3, 4].map((to) => ({ from: 1, to })) }, database)).rejects.toThrow(TRAVEL_ERRORS.tooManyActivities)
    expect((await page()).activities).toHaveLength(MAX_ACTIVITIES - 2)
    await copyDays(anna.id, { tripId, copies: [2, 3].map((to) => ({ from: 1, to })) }, database)
    expect((await page()).activities).toHaveLength(MAX_ACTIVITIES)
  })

  it("is refused past the trip's end, and for someone else's trip", async () => {
    await expect(copyDays(anna.id, { tripId, copies: [{ from: 1, to: 46 }] }, database)).rejects.toThrow(TRAVEL_ERRORS.dayOutOfRange)
    await expect(copyDays(ben.id, { tripId, copies: [{ from: 1, to: 2 }] }, database)).rejects.toThrow(TRAVEL_ERRORS.tripNotFound)
  })
})

describe("days that are ticked (part 149)", () => {
  it("moves Days 20 to 26 after Day 40 in order, with their hours, descriptions and hotel", async () => {
    for (const day of [19, 20, 23, 26, 27, 40, 41]) await add(day, `Was ${day}`)
    const hotel = await add(21, "Hotel")
    await updateActivity(anna.id, { activityId: hotel, nights: 5 }, database)
    await setDayInfo(anna.id, { tripId, day: 26, note: "Last day here" }, database)
    await setDayHours(anna.id, { tripId, first: 20, last: 20, hours: { from: "06:00" } }, database)
    await moveDays(anna.id, { tripId, days: [26, 20, 21, 22, 23, 24, 25], after: 40 }, database)
    expect(await planned()).toEqual(["19: Was 19", "20: Was 27", "33: Was 40", "34: Was 20", "35: Hotel", "37: Was 23", "40: Was 26", "41: Was 41"])
    const { trip } = await page()
    expect(trip.days).toBe(45)
    expect(trip.dayInfo[33].hours?.from).toBe("06:00")
    expect(trip.dayInfo[39].note).toBe("Last day here")
    expect(trip.dayInfo.filter((day) => day.note || day.hours)).toHaveLength(2)
  })

  it("moves them to the start, and refuses a day the trip doesn't have", async () => {
    await add(1, "Tea")
    await add(3, "Lunch")
    await moveDays(anna.id, { tripId, days: [3], after: 0 }, database)
    expect(await planned()).toEqual(["1: Lunch", "2: Tea"])
    await expect(moveDays(anna.id, { tripId, days: [3, 46], after: 0 }, database)).rejects.toThrow(TRAVEL_ERRORS.dayOutOfRange)
    await expect(moveDays(ben.id, { tripId, days: [3], after: 0 }, database)).rejects.toThrow(TRAVEL_ERRORS.tripNotFound)
  })

  it.each(["ideas", "bin"] as const)("removes them together, with their cards to %s", async (activities) => {
    await add(null, "Idea")
    for (const day of [1, 2, 4, 5]) await add(day, `Was ${day}`)
    const binned = await removeDays(anna.id, { tripId, days: [4, 2], activities }, database)
    expect(binned).toHaveLength(activities === "bin" ? 2 : 0)
    expect(await planned()).toEqual([activities === "bin" ? "Ideas: Idea" : "Ideas: Idea, Was 2, Was 4", "1: Was 1", "3: Was 5"])
    expect((await page()).trip.days).toBe(43)
  })

  it("keeps at least one day", async () => {
    const all = Array.from({ length: 45 }, (_, index) => index + 1)
    await expect(removeDays(anna.id, { tripId, days: all, activities: "bin" }, database)).rejects.toThrow(TRAVEL_ERRORS.lastDay)
    await removeDays(anna.id, { tripId, days: all.slice(1), activities: "bin" }, database)
    expect((await page()).trip.days).toBe(1)
  })
})

describe("several days added at once (part 150)", () => {
  it("opens room for all of them in one save, and stops at 365", async () => {
    await add(2, "Tea")
    await add(3, "Lunch")
    await addDays(anna.id, { tripId, after: 2, count: 3 }, database)
    expect(await planned()).toEqual(["2: Tea", "6: Lunch"])
    expect((await page()).trip.days).toBe(48)
    await expect(addDays(anna.id, { tripId, after: 2, count: 318 }, database)).rejects.toThrow(TRAVEL_ERRORS.tooManyDays)
    expect((await page()).trip.days).toBe(48)
    await addDays(anna.id, { tripId, after: 2, count: 317 }, database)
    expect((await page()).trip.days).toBe(365)
  })
})
