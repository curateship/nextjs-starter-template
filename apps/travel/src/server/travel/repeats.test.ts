import { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import { MAX_REPEATS, newRule, repeatRuleSchema, WORKDAYS, type RepeatRule } from "@/lib/travel/repeat-rules"
import type { CreateRepeatInput, RepeatDayPatch, RepeatPatch } from "@/lib/travel/repeat-schemas"
import { planRepeats, type RepeatFacts } from "@/lib/travel/repeats"
import type { CustomShellDb } from "@/server/db"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { addDays, removeDays, swapDays } from "@/server/travel/days"
import {
  binRepeat,
  createRepeat,
  listRepeatBin,
  purgeRepeat,
  restoreRepeat,
  setRepeatDays,
  setRepeatPhotos,
  skipRepeatsOn,
  updateRepeat,
} from "@/server/travel/repeats"
import { travelActivityPhotos, travelRepeatDays, travelRepeats, travelTrips } from "@/server/travel/schema"
import { copyTrip, listBin, restoreAllFromBin } from "@/server/travel/trip-admin"
import { createActivity, createTrip, loadTripPage } from "@/server/travel/trips"
import { countTypeUse, deleteType, listTypes } from "@/server/travel/types"

/** Travel features 9, stage 2: repeats on the server. */

let client: PGlite
let database: CustomShellDb
let anna: CustomShellUser
let ben: CustomShellUser
let tripId: string

const { part: _part, ...DAILY } = repeatRuleSchema.parse(newRule({ startTime: "13:00", durationMinutes: 120 }, {}))
const rule = (more: Partial<RepeatRule> = {}): CreateRepeatInput["rule"] => ({ ...DAILY, ...more })

beforeEach(async () => {
  ;({ client, db: database } = await createTestDatabase())
  anna = await insertUser(database)
  ben = await insertUser(database)
  tripId = (await createTrip(anna.id, { name: "Canada", days: 105, currency: "CAD", startDate: "2026-12-17" }, database)).id
})

afterEach(async () => {
  await client.close()
})

const make = async (more: Partial<CreateRepeatInput> = {}) =>
  (await createRepeat(anna.id, { tripId, title: "Working on video editing", rule: rule(), ...more }, database)).id
const page = (id = tripId, user = anna) => loadTripPage(user.id, id, database)
const change = (repeatId: string, patch: RepeatPatch, fromDay: number | null = null) => updateRepeat(anna.id, { repeatId, fromDay, patch }, database)
const mark = (repeatId: string, day: number, patch: RepeatDayPatch, slot = 0) => setRepeatDays(anna.id, { repeatId, days: [{ day, slot }], patch }, database)
const facts = (days = 105): RepeatFacts => ({
  days, startDate: "2026-12-17", firstOpenDay: 1, flightDays: new Set(), holidays: new Set(), rain: new Map(), spots: Array.from({ length: days }, () => null), taken: new Map(),
})
/** Every run of every repeat of the trip, by its day. */
const runs = async () => [...planRepeats((await page()).repeats!, facts()).values()].flatMap((plan) => plan.runs).sort((a, b) => a.day - b.day)

describe("a repeat on the trip (part 11)", () => {
  it("is one row for all 105 days and none of the 500 activities, with its four switches on", async () => {
    await make()
    const { repeats, activities } = await page()
    expect(activities).toEqual([])
    expect(await database.select().from(travelRepeats)).toHaveLength(1)
    expect(await database.select().from(travelRepeatDays)).toHaveLength(0)
    expect(repeats![0]).toMatchObject({ skipHolidays: true, skipFlights: true, skipClosed: true, onPhone: true, skipRain: false })
    expect(await runs()).toHaveLength(105)
  })

  it("keeps Done on Day 9 to Day 9, and no row for a day unticked again", async () => {
    const id = await make()
    await mark(id, 9, { done: true })
    expect((await runs()).filter((run) => run.done).map((run) => run.day)).toEqual([9])
    await mark(id, 9, { done: false })
    expect(await database.select().from(travelRepeatDays)).toHaveLength(0)
  })

  it("never lets another person see, change, bin, put back or purge it", async () => {
    const id = await make()
    const refused = expect.objectContaining({ message: TRAVEL_ERRORS.repeatNotFound })
    const noTrip = expect.objectContaining({ message: TRAVEL_ERRORS.tripNotFound })
    await expect(createRepeat(ben.id, { tripId, title: "Mine", rule: rule() }, database)).rejects.toEqual(noTrip)
    await expect(updateRepeat(ben.id, { repeatId: id, fromDay: null, patch: { title: "Mine" } }, database)).rejects.toEqual(refused)
    await expect(setRepeatDays(ben.id, { repeatId: id, days: [{ day: 1, slot: 0 }], patch: { done: true } }, database)).rejects.toEqual(refused)
    await expect(setRepeatPhotos(ben.id, { repeatId: id, photos: [] }, database)).rejects.toEqual(refused)
    await expect(skipRepeatsOn(ben.id, { tripId, day: 1, skip: true }, database)).rejects.toEqual(noTrip)
    await expect(binRepeat(ben.id, { repeatId: id, fromDay: null }, database)).rejects.toEqual(refused)
    await expect(listRepeatBin(ben.id, tripId, database)).rejects.toEqual(noTrip)
    await binRepeat(anna.id, { repeatId: id, fromDay: null }, database)
    await expect(restoreRepeat(ben.id, id, database)).rejects.toEqual(refused)
    await expect(purgeRepeat(ben.id, id, database)).rejects.toEqual(refused)
    expect(await listRepeatBin(anna.id, tripId, database)).toHaveLength(1)
  })

  it("refuses another person's type and picture, a day off the trip, and the 51st repeat", async () => {
    const [type] = await listTypes(ben.id, database)
    await expect(make({ typeId: type.id })).rejects.toThrow(TRAVEL_ERRORS.typeNotFound)
    const id = await make()
    await expect(change(id, { typeId: type.id })).rejects.toThrow(TRAVEL_ERRORS.typeNotFound)
    await expect(setRepeatPhotos(anna.id, { repeatId: id, photos: [{ url: "/media/ben.png", credit: null }] }, database)).rejects.toThrow(TRAVEL_ERRORS.pictureNotYours)
    await expect(mark(id, 106, { done: true })).rejects.toThrow(TRAVEL_ERRORS.dayOutOfRange)
    await expect(change(id, { title: "Later" }, 106)).rejects.toThrow(TRAVEL_ERRORS.dayOutOfRange)
    for (let made = 1; made < MAX_REPEATS; made++) await make()
    await expect(make()).rejects.toThrow(TRAVEL_ERRORS.tooManyRepeats)
  })

  it("moves the trip's own last change, so another device reads it again", async () => {
    const id = await make()
    const old = new Date("2026-01-01T00:00:00Z")
    const touched = async (act: () => Promise<unknown>) => {
      await database.update(travelTrips).set({ updatedAt: old }).where(eq(travelTrips.id, tripId))
      await act()
      const [trip] = await database.select({ at: travelTrips.updatedAt }).from(travelTrips).where(eq(travelTrips.id, tripId))
      return trip.at > old
    }
    expect(await touched(() => make())).toBe(true)
    expect(await touched(() => change(id, { title: "Gym" }))).toBe(true)
    expect(await touched(() => mark(id, 2, { done: true }))).toBe(true)
    expect(await touched(() => skipRepeatsOn(anna.id, { tripId, day: 3, skip: true }, database))).toBe(true)
    expect(await touched(() => setRepeatPhotos(anna.id, { repeatId: id, photos: [] }, database))).toBe(true)
    expect(await touched(() => binRepeat(anna.id, { repeatId: id, fromDay: null }, database))).toBe(true)
    expect(await touched(() => restoreRepeat(anna.id, id, database))).toBe(true)
  })

  it("refuses weekdays with none picked and a last day before its first", async () => {
    await expect(make({ rule: rule({ kind: "weekdays" }) })).rejects.toThrow(TRAVEL_ERRORS.repeatNoWeekday)
    const id = await make({ rule: rule({ kind: "weekdays", weekdays: [...WORKDAYS], from: 3, to: 20 }) })
    await expect(change(id, { rule: { to: 2 } })).rejects.toThrow(TRAVEL_ERRORS.repeatEndsFirst)
    await change(id, { rule: { to: 9 } })
    expect((await runs()).map((run) => run.day)).toEqual([5, 6, 7, 8, 9])
  })

  it("keeps every tick when its time changes for every day", async () => {
    const id = await make()
    await mark(id, 9, { done: true })
    await change(id, { rule: { times: [{ slot: 0, startTime: "14:00", durationMinutes: 120 }] } })
    expect((await runs()).filter((run) => run.done)).toMatchObject([{ day: 9, startTime: "14:00" }])
  })
})

describe("one day only (parts 13, 15, 19 and 20)", () => {
  it("moves Day 9 alone to 4:00 PM, and back", async () => {
    const id = await make()
    await mark(id, 9, { ownTime: { startTime: "16:00", durationMinutes: 60 } })
    expect((await runs()).slice(7, 10).map((run) => run.startTime)).toEqual(["13:00", "16:00", "13:00"])
    await mark(id, 9, { ownTime: null })
    expect((await runs())[8].startTime).toBe("13:00")
  })

  it("takes every repeat off a day, and brings back a changed time and a Done tick", async () => {
    const [work, gym] = [await make(), await make({ title: "Gym", rule: rule({ from: 20 }) })]
    await mark(work, 9, { done: true, ownTime: { startTime: "16:00", durationMinutes: null } })
    await skipRepeatsOn(anna.id, { tripId, day: 9, skip: true }, database)
    expect((await runs()).some((run) => run.day === 9)).toBe(false)
    await skipRepeatsOn(anna.id, { tripId, day: 9, skip: false }, database)
    expect((await runs()).filter((run) => run.day === 9)).toMatchObject([{ startTime: "16:00", done: true }])
    expect((await page()).repeats!.find((repeat) => repeat.id === gym)!.days).toEqual([])
  })

  it("is made with the clash question's answer on it", async () => {
    await make({ days: [{ day: 9, slot: 0, skip: "hand" }, { day: 12, slot: 0, ownTime: { startTime: "15:00", durationMinutes: 120 } }] })
    const all = await runs()
    expect(all.some((run) => run.day === 9)).toBe(false)
    expect(all.find((run) => run.day === 12)!.startTime).toBe("15:00")
  })

  it("stays on its days when days move, and keeps the ones cut off", async () => {
    const id = await make()
    await mark(id, 9, { done: true })
    await swapDays(anna.id, { tripId, from: 9, to: 10 }, database)
    await addDays(anna.id, { tripId, after: 1 }, database)
    await removeDays(anna.id, { tripId, days: [2], activities: "bin" }, database)
    expect((await runs()).filter((run) => run.done).map((run) => run.day)).toEqual([9])
  })
})

describe("from this day on (part 14)", () => {
  it("leaves Days 1 to 29 as they were, and takes later changed days with it", async () => {
    const id = await make()
    await mark(id, 5, { done: true })
    await mark(id, 40, { done: true, ownTime: { startTime: "18:00", durationMinutes: 120 } })
    await change(id, { rule: { times: [{ slot: 0, startTime: "14:00", durationMinutes: 120 }] } }, 30)
    const all = await runs()
    expect(all).toHaveLength(105)
    expect([all[28].startTime, all[29].startTime, all[39].startTime]).toEqual(["13:00", "14:00", "18:00"])
    expect(all.filter((run) => run.done).map((run) => run.day)).toEqual([5, 40])
    const { repeats } = await page()
    expect(repeats).toHaveLength(2)
    expect(new Set(repeats!.map((repeat) => repeat.seriesId)).size).toBe(1)
    // The half from Day 30 on keeps the id, so the open repeat stays open.
    expect(repeats!.find((repeat) => repeat.id === id)!.rule.part).toEqual({ from: 30, to: null })
  })

  it("makes no second repeat from the first day, or from a day it is already cut at", async () => {
    const id = await make({ rule: rule({ from: 3 }) })
    await change(id, { title: "Gym" }, 3)
    expect((await page()).repeats).toHaveLength(1)
    // Weekdays from Day 5 on, since Day 1 is a Thursday and only Mondays are picked.
    const mondays = await make({ rule: rule({ kind: "weekdays", weekdays: [1] }) })
    await change(mondays, { title: "Class" }, 5)
    expect((await page()).repeats).toHaveLength(2)
    await binRepeat(anna.id, { repeatId: mondays, fromDay: null }, database)
    await change(id, { title: "Run" }, 30)
    await change(id, { title: "Swim" }, 30)
    expect((await page()).repeats).toHaveLength(2)
  })

  it("changes only the name of both halves for every day, whichever is open", async () => {
    const id = await make()
    await change(id, { rule: { times: [{ slot: 0, startTime: "14:00", durationMinutes: 120 }] } }, 30)
    const before = (await page()).repeats!.find((repeat) => repeat.id !== id)!
    await change(before.id, { title: "Editing" })
    const { repeats } = await page()
    expect(repeats!.map((repeat) => repeat.title)).toEqual(["Editing", "Editing"])
    const all = await runs()
    expect([all[0].startTime, all[104].startTime]).toEqual(["13:00", "14:00"])
  })

  it("keeps counting every 3 days across the cut, and counts anew when the days change", async () => {
    const id = await make({ rule: rule({ kind: "every", every: 3, from: 2 }) })
    await change(id, { title: "Laundry" }, 10)
    expect((await runs()).slice(0, 5).map((run) => run.day)).toEqual([2, 5, 8, 11, 14])
    await change(id, { rule: { every: 2 } }, 10)
    expect((await runs()).slice(0, 6).map((run) => run.day)).toEqual([2, 5, 8, 10, 12, 14])
  })

  it("puts its photos on both halves", async () => {
    const id = await make()
    const credit = { name: "Ana", profileUrl: "https://unsplash.com/@ana", photoPageUrl: "https://unsplash.com/photos/a" }
    const photo = (name: string) => ({ url: `https://images.unsplash.com/photo-${name}`, credit })
    await setRepeatPhotos(anna.id, { repeatId: id, photos: [photo("a"), photo("b")] }, database)
    await change(id, { title: "Gym" }, 30)
    const { repeats, photos } = await page()
    expect(repeats!.map((repeat) => [repeat.photoUrl, repeat.photos.map((each) => each.url)])).toEqual([
      [photo("a").url, [photo("b").url]],
      [photo("a").url, [photo("b").url]],
    ])
    expect(photos).toEqual([])
  })

  it("deletes the later days alone, puts them back, and lets the first half run on again", async () => {
    const id = await make()
    await mark(id, 40, { done: true })
    await binRepeat(anna.id, { repeatId: id, fromDay: 30 }, database)
    expect((await runs()).at(-1)!.day).toBe(29)
    expect((await page()).binCount).toBe(1)
    await restoreRepeat(anna.id, id, database)
    expect((await runs()).map((run) => run.day)).toHaveLength(105)
    expect((await runs()).filter((run) => run.done).map((run) => run.day)).toEqual([40])

    await binRepeat(anna.id, { repeatId: id, fromDay: 30 }, database)
    const [left] = (await page()).repeats!
    await change(left.id, { rule: { to: null } })
    expect(await runs()).toHaveLength(105)
    await restoreRepeat(anna.id, id, database)
    const back = await runs()
    expect(back).toHaveLength(105)
    expect(new Set(back.map((run) => run.day)).size).toBe(105)
  })
})

describe("the bin, types and Copy trip", () => {
  it("is one row in the bin whether whole or in two, back with its ticks, or gone for good", async () => {
    const id = await make()
    await mark(id, 9, { done: true })
    await change(id, { title: "Gym" }, 30)
    await binRepeat(anna.id, { repeatId: id, fromDay: null }, database)
    expect(await listRepeatBin(anna.id, tripId, database)).toMatchObject([{ id, title: "Gym" }])
    expect(await page()).toMatchObject({ repeats: [], binCount: 1 })
    await restoreAllFromBin(anna.id, tripId, database)
    expect((await runs()).filter((run) => run.done).map((run) => run.day)).toEqual([9])
    await binRepeat(anna.id, { repeatId: id, fromDay: null }, database)
    const [binned] = await listRepeatBin(anna.id, tripId, database)
    await purgeRepeat(anna.id, binned.id, database)
    expect(await database.select().from(travelRepeats)).toHaveLength(0)
  })

  it("goes for good after 30 days", async () => {
    const id = await make()
    await binRepeat(anna.id, { repeatId: id, fromDay: null }, database)
    await listBin(anna.id, tripId, database, new Date(Date.now() + 29 * 86400_000))
    expect(await database.select().from(travelRepeats)).toHaveLength(1)
    await listBin(anna.id, tripId, database, new Date(Date.now() + 31 * 86400_000))
    expect(await database.select().from(travelRepeats)).toHaveLength(0)
  })

  it("counts once for its type, and goes to Other with it", async () => {
    const types = await listTypes(anna.id, database)
    const [work, other] = [types.find((type) => type.builtin === "work")!, types.find((type) => type.builtin === "other")!]
    const id = await make({ typeId: work.id })
    await change(id, { title: "Gym" }, 30)
    await createActivity(anna.id, { tripId, day: 1, title: "Call", typeId: work.id }, database)
    expect(await countTypeUse(anna.id, work.id, database)).toEqual({ activities: 2, places: 0 })
    await deleteType(anna.id, work.id, database)
    expect((await page()).repeats!.map((repeat) => repeat.typeId)).toEqual([other.id, other.id])
  })

  it("comes with Copy trip, without Done, rating or changed days, or stays behind", async () => {
    const id = await make()
    await change(id, { rating: 5 })
    await mark(id, 9, { done: true, ownTime: { startTime: "16:00", durationMinutes: null } })
    await change(id, { title: "Gym" }, 30)
    const copy = await copyTrip(anna.id, { tripId, name: "Copy" }, database)
    const copied = (await page(copy.id)).repeats!
    expect(copied).toHaveLength(2)
    expect(new Set(copied.map((repeat) => repeat.seriesId)).size).toBe(1)
    expect(copied.every((repeat) => repeat.rating === null && repeat.days.length === 0)).toBe(true)
    await updateRepeat(anna.id, { repeatId: copied[0].id, fromDay: null, patch: { title: "Changed" } }, database)
    expect((await page()).repeats!.some((repeat) => repeat.title === "Changed")).toBe(false)
    const without = await copyTrip(anna.id, { tripId, name: "Bare", repeats: false }, database)
    expect((await page(without.id)).repeats).toEqual([])
    expect(await database.select().from(travelActivityPhotos)).toEqual([])
  })
})
