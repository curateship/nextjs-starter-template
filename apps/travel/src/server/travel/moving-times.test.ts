import { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { sortColumn } from "@/lib/travel/board"
import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import type { UpdateActivityInput } from "@/lib/travel/schemas"
import type { CustomShellDb } from "@/server/db"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { uuid } from "@/server/auth/security"
import {
  clearDayTimes, copyToDays, duplicateActivity, lockDayTimes, moveActivities, removeDays, setCardTimes, splitActivity,
} from "@/server/travel/days"
import { travelActivities, travelActivityPhotos } from "@/server/travel/schema"
import { blankActivity, createActivity, createTrip, loadTripPage, MAX_ACTIVITIES, moveActivity, updateActivity } from "@/server/travel/trips"

/** Travel features 9, stage 4: times that move on the server. */

let client: PGlite
let database: CustomShellDb
let anna: CustomShellUser
let ben: CustomShellUser
let tripId: string

beforeEach(async () => {
  ;({ client, db: database } = await createTestDatabase())
  anna = await insertUser(database)
  ben = await insertUser(database)
  tripId = (await createTrip(anna.id, { name: "Tokyo", days: 5, currency: "JPY", startDate: null }, database)).id
})
afterEach(async () => {
  await client.close()
})

const add = async (title: string, day: number | null, patch: Partial<Omit<UpdateActivityInput, "activityId">> = {}) => {
  const { id } = await createActivity(anna.id, { tripId, title, day }, database)
  if (Object.keys(patch).length) await updateActivity(anna.id, { activityId: id, ...patch }, database)
  return id
}
const cards = async () => (await loadTripPage(anna.id, tripId, database)).activities
const one = async (id: string) => (await cards()).find((card) => card.id === id)!
/** A day from the top, as "Lunch 12:00". */
const onDay = async (day: number | null) =>
  sortColumn((await cards()).filter((card) => card.day === day)).map((card) => [card.title, card.startTime].filter(Boolean).join(" "))
/** The trip filled to one card short of its limit, the cards already there included. */
const fillTo = async (count: number) => {
  const now = new Date()
  const have = (await cards()).length
  await database.insert(travelActivities).values(
    Array.from({ length: count - have }, (_, index) => ({ ...blankActivity(tripId, now), id: uuid(), title: `Card ${index}`, day: 5, position: index }))
  )
}

describe("a drop on a time (parts 49, 52 and 62)", () => {
  it("saves the day, the order and the time together, over a part of the day", async () => {
    const [walk, tea] = [await add("Walk", null, { durationMinutes: 45 }), await add("Tea", 2, { startTime: "09:00" })]
    await updateActivity(anna.id, { activityId: walk, dayPart: "evening" }, database).catch(() => {})
    await moveActivity(anna.id, { activityId: walk, day: 2, order: [tea, walk], times: [{ activityId: walk, startTime: "10:00" }] }, database)
    expect(await one(walk)).toMatchObject({ day: 2, startTime: "10:00", durationMinutes: 45, dayPart: null })
    expect(await onDay(2)).toEqual(["Tea 09:00", "Walk 10:00"])
  })

  it("moves a locked card and keeps its time, and gives none to a card that wasn't dragged", async () => {
    const [show, tea] = [await add("Show", 1, { startTime: "20:00", locked: true }), await add("Tea", 2, { startTime: "09:00" })]
    const times = [{ activityId: show, startTime: "10:00" }, { activityId: tea, startTime: "10:00" }]
    await moveActivity(anna.id, { activityId: show, day: 2, order: [], times }, database)
    expect(await onDay(2)).toEqual(["Tea 09:00", "Show 20:00"])
  })
})

describe("times of several cards (parts 57, 63 and 73)", () => {
  it("swaps two, and leaves a locked one and another trip's as they are", async () => {
    const [a, b, held] = [await add("A", 1, { startTime: "09:00" }), await add("B", 3), await add("Held", 1, { startTime: "12:00", locked: true })]
    const other = (await createTrip(anna.id, { name: "Rome", days: 2, currency: "EUR", startDate: null }, database)).id
    const rome = (await createActivity(anna.id, { tripId: other, title: "Pantheon", day: 1 }, database)).id
    await setCardTimes(anna.id, { tripId, times: [
      { activityId: a, startTime: null }, { activityId: b, startTime: "09:00" }, { activityId: held, startTime: "08:00" }, { activityId: rome, startTime: "08:00" },
    ] }, database)
    expect([(await one(a)).startTime, (await one(b)).startTime, (await one(held)).startTime]).toEqual([null, "09:00", "12:00"])
    expect((await loadTripPage(anna.id, other, database)).activities[0].startTime).toBeNull()
  })

  it("locks and unlocks every timed card of one day, and none added later", async () => {
    const [timed, loose, next] = [await add("Timed", 1, { startTime: "09:00" }), await add("Loose", 1), await add("Next", 2, { startTime: "09:00" })]
    await lockDayTimes(anna.id, { tripId, day: 1, locked: true }, database)
    const later = await add("Later", 1, { startTime: "11:00" })
    expect(await Promise.all([timed, loose, next, later].map(async (id) => (await one(id)).locked))).toEqual([true, false, false, false])
    await lockDayTimes(anna.id, { tripId, day: 1, locked: false }, database)
    expect((await one(timed)).locked).toBe(false)
  })

  it("clears a day's times but a locked one's, and keeps its order", async () => {
    await add("Dinner", 1, { startTime: "19:00" })
    await add("Walk", 1)
    await add("Breakfast", 1, { startTime: "08:00" })
    await add("Lunch", 1, { startTime: "12:30" })
    await add("Gallery", 1, { startTime: "11:00" })
    await add("Tea", 2, { startTime: "15:00" })
    const names = async () => (await onDay(1)).map((line) => line.split(" ")[0])
    const before = await names()
    await clearDayTimes(anna.id, { tripId, day: 1 }, database)
    expect(await names()).toEqual(before)
    expect((await cards()).filter((card) => card.day === 1 && card.startTime)).toEqual([])
    expect(await onDay(2)).toEqual(["Tea 15:00"])
  })

  it("keeps a locked card's time through Clear times", async () => {
    await add("Show", 1, { startTime: "20:00", locked: true })
    await add("Tea", 1, { startTime: "09:00" })
    await clearDayTimes(anna.id, { tripId, day: 1 }, database)
    expect(await onDay(1)).toEqual(["Tea", "Show 20:00"])
  })
})

describe("Split in two, Duplicate and Copy to days (parts 66 to 68)", () => {
  const halves = { firstMinutes: 60, second: { startTime: "13:00", durationMinutes: 120 } }

  it("splits a card, and the first keeps the cost, notes, photos and Done", async () => {
    const notes = JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Tickets" }] }] })
    const museum = await add("Museum", 1, { startTime: "11:00", durationMinutes: 240, costCents: 2000, notes, done: true, website: "https://museum.example" })
    await add("Tea", 1)
    await database.insert(travelActivityPhotos).values({ id: uuid(), activityId: museum, url: "/a.jpg", position: 0, createdAt: new Date() })
    const { id } = await splitActivity(anna.id, { activityId: museum, ...halves }, database)
    expect(await one(museum)).toMatchObject({ startTime: "11:00", durationMinutes: 60, costCents: 2000, notes: expect.stringContaining("Tickets"), done: true })
    expect(await one(id)).toMatchObject({
      title: "Museum", day: 1, startTime: "13:00", durationMinutes: 120, costCents: null, notes: "", done: false, website: "https://museum.example",
    })
    expect((await database.select().from(travelActivityPhotos)).map((photo) => photo.activityId)).toEqual([museum])
    expect(await onDay(1)).toEqual(["Museum 11:00", "Museum 13:00", "Tea"])
  })

  it("puts a duplicate on the time asked for, or on the card's own", async () => {
    const tour = await add("Tour", 1, { startTime: "13:00", durationMinutes: 60, locked: true })
    const { id } = await duplicateActivity(anna.id, { activityId: tour, startTime: "14:00" }, database)
    expect((await one(id)).startTime).toBe("14:00")
    expect((await one((await duplicateActivity(anna.id, { activityId: tour }, database)).id)).startTime).toBe("13:00")
  })

  it("copies a card to the end of each day ticked, once each, at its time", async () => {
    const tea = await add("Tea", 1, { startTime: "09:00", done: true })
    await add("Walk", 3)
    await copyToDays(anna.id, { activityId: tea, days: [3, 2, 3] }, database)
    expect([await onDay(2), await onDay(3)]).toEqual([["Tea 09:00"], ["Tea 09:00", "Walk"]])
    expect((await cards()).filter((card) => card.title === "Tea").map((card) => card.done)).toEqual([true, false, false])
    await expect(copyToDays(anna.id, { activityId: tea, days: [2, 6] }, database)).rejects.toThrow(TRAVEL_ERRORS.dayOutOfRange)
    expect(await onDay(2)).toHaveLength(1)
  })

  it("refuses all three at the 500 limit, before anything is made", async () => {
    const tour = await add("Tour", 1, { startTime: "13:00", durationMinutes: 240 })
    await fillTo(MAX_ACTIVITIES - 1)
    await expect(copyToDays(anna.id, { activityId: tour, days: [2, 3] }, database)).rejects.toThrow(TRAVEL_ERRORS.tooManyActivities)
    expect(await cards()).toHaveLength(MAX_ACTIVITIES - 1)
    await fillTo(MAX_ACTIVITIES)
    await expect(splitActivity(anna.id, { activityId: tour, ...halves }, database)).rejects.toThrow(TRAVEL_ERRORS.tooManyActivities)
    await expect(duplicateActivity(anna.id, { activityId: tour }, database)).rejects.toThrow(TRAVEL_ERRORS.tooManyActivities)
    expect((await one(tour)).durationMinutes).toBe(240)
  })
})

describe("an idea's time (part 64)", () => {
  it("stays on a card moved to Ideas, on one of a removed day, and goes with it to a day", async () => {
    const [show, tea] = [await add("Show", 5, { startTime: "20:00" }), await add("Tea", 1, { startTime: "09:00" })]
    await removeDays(anna.id, { tripId, days: [5], activities: "ideas" }, database)
    await moveActivities(anna.id, { activityIds: [tea], day: null }, database)
    expect(await onDay(null)).toEqual(["Show 20:00", "Tea 09:00"])
    await moveActivity(anna.id, { activityId: show, day: 2, order: [] }, database)
    expect(await onDay(2)).toEqual(["Show 20:00"])
  })
})

it("lets nobody else change any of it", async () => {
  const tour = await add("Tour", 1, { startTime: "13:00", durationMinutes: 240 })
  const before = await cards()
  const tries = [
    setCardTimes(ben.id, { tripId, times: [{ activityId: tour, startTime: null }] }, database),
    lockDayTimes(ben.id, { tripId, day: 1, locked: true }, database),
    clearDayTimes(ben.id, { tripId, day: 1 }, database),
    splitActivity(ben.id, { activityId: tour, firstMinutes: 60, second: { startTime: "14:00", durationMinutes: 60 } }, database),
    copyToDays(ben.id, { activityId: tour, days: [2] }, database),
    duplicateActivity(ben.id, { activityId: tour }, database),
  ]
  expect((await Promise.allSettled(tries)).map((each) => each.status)).toEqual(tries.map(() => "rejected"))
  expect(await cards()).toEqual(before)
})
