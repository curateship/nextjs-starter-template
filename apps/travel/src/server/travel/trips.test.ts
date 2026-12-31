import { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import type { CustomShellDb } from "@/server/db"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { addDays, copyDays, duplicateActivity, moveActivities, moveDay, removeDays, setTripEnd, swapDays } from "@/server/travel/days"
import { createTripNote, deleteTripNote, duplicateTripNote, saveTripNote } from "@/server/travel/trip-notes"
import { giveSampleTrip } from "@/server/travel/sample"
import { addSavedPlaceToTrip, saveActivityAsPlace } from "@/server/travel/saved-places"
import { travelActivities, travelSavedPlaces, travelTrips } from "@/server/travel/schema"
import { copyTrip, listBin, markEndedTripsDone, restoreFromBin, setTripArchived } from "@/server/travel/trip-admin"
import { loadCalendarFeed, makeCalendarLink } from "@/server/travel/calendar"
import {
  binActivities,
  binTrip,
  createActivity,
  createTrip,
  loadTripPage,
  loadTripsPage,
  emptyTripBin,
  moveActivity,
  purgeTrip,
  restoreTrip,
  setDayInfo,
  updateActivity,
  updateTrip,
} from "@/server/travel/trips"
import { countTypeUse, deleteType, listTypes } from "@/server/travel/types"

let client: PGlite
let database: CustomShellDb
let anna: CustomShellUser
let ben: CustomShellUser

beforeEach(async () => {
  ;({ client, db: database } = await createTestDatabase())
  anna = await insertUser(database, { name: "Anna" })
  ben = await insertUser(database, { name: "Ben" })
})

afterEach(async () => {
  await client.close()
})

async function trip(days = 4, startDate: string | null = null) {
  return (await createTrip(anna.id, { name: "Tokyo", days, currency: "JPY", startDate, destination: "Tokyo" }, database)).id
}

async function add(tripId: string, day: number | null, title: string) {
  return (await createActivity(anna.id, { tripId, day, title }, database)).id
}

async function titlesOn(tripId: string, day: number | null) {
  const page = await loadTripPage(anna.id, tripId, database)
  return page.activities
    .filter((activity) => activity.day === day)
    .sort((a, b) => a.position - b.position)
    .map((activity) => activity.title)
}

describe("who sees a trip", () => {
  it("answers someone else's trip and activity like ones that don't exist", async () => {
    const tripId = await trip()
    const activityId = await add(tripId, 1, "Senso-ji")
    await expect(loadTripPage(ben.id, tripId, database)).rejects.toThrow(TRAVEL_ERRORS.tripNotFound)
    await expect(updateActivity(ben.id, { activityId, title: "Mine now" }, database)).rejects.toThrow(
      TRAVEL_ERRORS.activityNotFound
    )
    await expect(moveActivity(ben.id, { activityId, day: 2, order: [] }, database)).rejects.toThrow(
      TRAVEL_ERRORS.activityNotFound
    )
    expect((await loadTripsPage(ben.id, database)).trips).toEqual([])
  })

  it("refuses a day past the trip's last", async () => {
    const tripId = await trip(3)
    await expect(add(tripId, 4, "Too far")).rejects.toThrow(TRAVEL_ERRORS.dayOutOfRange)
  })

  it("refuses a type another person owns", async () => {
    const tripId = await trip()
    const bensType = (await listTypes(ben.id, database))[0]
    await expect(
      createActivity(anna.id, { tripId, day: 1, title: "x", typeId: bensType.id }, database)
    ).rejects.toThrow(TRAVEL_ERRORS.typeNotFound)
  })
})

describe("moving cards (parts 3 and 5)", () => {
  it("saves the dropped order and closes the gap in the column it left", async () => {
    const tripId = await trip()
    const a = await add(tripId, 1, "A")
    const b = await add(tripId, 1, "B")
    const c = await add(tripId, 2, "C")
    await moveActivity(anna.id, { activityId: a, day: 2, order: [c, a] }, database)
    expect(await titlesOn(tripId, 2)).toEqual(["C", "A"])
    expect(await titlesOn(tripId, 1)).toEqual(["B"])
    const page = await loadTripPage(anna.id, tripId, database)
    expect(page.activities.find((activity) => activity.id === b)?.position).toBe(0)
  })

  it("never loses a card the screen forgot to send, nor moves one from another column", async () => {
    const tripId = await trip()
    await add(tripId, 1, "A")
    const b = await add(tripId, 1, "B")
    const other = await add(tripId, 3, "Other")
    await moveActivity(anna.id, { activityId: b, day: 1, order: [b, other] }, database)
    // A wasn't sent, so it keeps its place (Travel polish 3, part 3).
    expect(await titlesOn(tripId, 1)).toEqual(["A", "B"])
    expect(await titlesOn(tripId, 3)).toEqual(["Other"])
  })

  it("keeps a card the filter hides in its place when the others are dragged (Travel polish 3, part 3)", async () => {
    const tripId = await trip()
    const a = await add(tripId, 1, "A")
    await add(tripId, 1, "B")
    const c = await add(tripId, 1, "C")
    const d = await add(tripId, 1, "D")
    // B is hidden, and D is dropped above A.
    await moveActivity(anna.id, { activityId: d, day: 1, order: [d, a, c] }, database)
    expect(await titlesOn(tripId, 1)).toEqual(["D", "B", "A", "C"])
  })

  it("puts a card from another day straight after the shown card above it, or first when there is none", async () => {
    const tripId = await trip()
    const a = await add(tripId, 1, "A")
    await add(tripId, 1, "B")
    const c = await add(tripId, 1, "C")
    const x = await add(tripId, 2, "X")
    const y = await add(tripId, 2, "Y")
    await moveActivity(anna.id, { activityId: x, day: 1, order: [a, x, c] }, database)
    expect(await titlesOn(tripId, 1)).toEqual(["A", "X", "B", "C"])
    await moveActivity(anna.id, { activityId: y, day: 1, order: [y, a, x, c] }, database)
    expect(await titlesOn(tripId, 1)).toEqual(["Y", "A", "X", "B", "C"])
  })

  it("saves the whole order dropped when nothing is hidden, and puts a plain move last", async () => {
    const tripId = await trip()
    const a = await add(tripId, 1, "A")
    const b = await add(tripId, 1, "B")
    const c = await add(tripId, 1, "C")
    const x = await add(tripId, 2, "X")
    await moveActivity(anna.id, { activityId: c, day: 1, order: [c, b, a] }, database)
    expect(await titlesOn(tripId, 1)).toEqual(["C", "B", "A"])
    await moveActivity(anna.id, { activityId: x, day: 1, order: [] }, database)
    expect(await titlesOn(tripId, 1)).toEqual(["C", "B", "A", "X"])
  })

  it("keeps a hidden card where the board shows it when a timed card sorts above it", async () => {
    const tripId = await trip()
    const x = await add(tripId, 1, "X")
    await add(tripId, 1, "Hidden")
    const timed = await add(tripId, 1, "Timed")
    const y = await add(tripId, 1, "Y")
    await updateActivity(anna.id, { activityId: timed, startTime: "09:00" }, database)
    // The board shows Timed, X, Hidden, Y. Y is dropped above X.
    await moveActivity(anna.id, { activityId: y, day: 1, order: [timed, y, x] }, database)
    expect(await titlesOn(tripId, 1)).toEqual(["Timed", "Y", "Hidden", "X"])
  })

  it("lands ticked cards from two days together where one was dropped, in one save (Travel features 6, part 6)", async () => {
    const tripId = await trip()
    const a = await add(tripId, 1, "A")
    const b = await add(tripId, 1, "B")
    const c = await add(tripId, 1, "C")
    const x = await add(tripId, 2, "X")
    const y = await add(tripId, 3, "Y")
    await add(tripId, 3, "Z")
    await moveActivity(anna.id, { activityId: c, day: 3, order: [y, c], group: [a, c, x] }, database)
    expect(await titlesOn(tripId, 3)).toEqual(["Y", "A", "C", "X", "Z"])
    expect(await titlesOn(tripId, 1)).toEqual(["B"])
    expect(await titlesOn(tripId, 2)).toEqual([])
    const page = await loadTripPage(anna.id, tripId, database)
    expect(page.activities.find((activity) => activity.id === b)?.position).toBe(0)
  })

  it("never drags along a card on another trip, or one in the bin", async () => {
    const tripId = await trip()
    const other = await trip()
    const a = await add(tripId, 1, "A")
    const binned = await add(tripId, 1, "Binned")
    const theirs = await add(other, 1, "Theirs")
    await binActivities(anna.id, [binned], database)
    await moveActivity(anna.id, { activityId: a, day: 2, order: [a], group: [binned, theirs, a] }, database)
    expect(await titlesOn(tripId, 2)).toEqual(["A"])
    expect(await titlesOn(other, 1)).toEqual(["Theirs"])
  })

  it("moves to Ideas and keeps every other field", async () => {
    const tripId = await trip()
    const a = await add(tripId, 2, "Ghibli")
    await updateActivity(anna.id, { activityId: a, costCents: 100_000 }, database)
    await moveActivity(anna.id, { activityId: a, day: null, order: [a] }, database)
    const moved = (await loadTripPage(anna.id, tripId, database)).activities.find((activity) => activity.id === a)!
    expect(moved.day).toBeNull()
    expect(moved.costCents).toBe(100_000)
  })

  it("moves several at once onto the end of a day, in the order given (part 14)", async () => {
    const tripId = await trip()
    const a = await add(tripId, 1, "A")
    const b = await add(tripId, 2, "B")
    await add(tripId, 4, "Already")
    await moveActivities(anna.id, { activityIds: [b, a], day: 4 }, database)
    expect(await titlesOn(tripId, 4)).toEqual(["Already", "B", "A"])
  })
})

describe("days (parts 7, 10 and 11)", () => {
  it("adds a day after Day 2 and moves later days and their descriptions along", async () => {
    const tripId = await trip(4, "2020-01-01")
    await add(tripId, 3, "On day 3")
    await setDayInfo(anna.id, { tripId, day: 3, note: "Kyoto day" }, database)
    await addDays(anna.id, { tripId, after: 2 }, database)
    const page = await loadTripPage(anna.id, tripId, database)
    expect(page.trip.days).toBe(5)
    expect(await titlesOn(tripId, 4)).toEqual(["On day 3"])
    expect(page.trip.dayInfo[3].note).toBe("Kyoto day")
    expect(page.trip.dayInfo[2].note).toBe("")
  })

  it("adds a day first and moves every card along, the bin's too, with Ideas left alone", async () => {
    const tripId = await trip(3)
    for (const day of [1, 1, 2, 3]) await add(tripId, day, `On day ${day}`)
    await add(tripId, null, "An idea")
    const binned = await add(tripId, 3, "Binned on day 3")
    await binActivities(anna.id, [binned], database)
    await addDays(anna.id, { tripId, after: 0 }, database)
    expect(await titlesOn(tripId, 1)).toEqual([])
    expect(await titlesOn(tripId, 2)).toEqual(["On day 1", "On day 1"])
    expect(await titlesOn(tripId, 3)).toEqual(["On day 2"])
    expect(await titlesOn(tripId, 4)).toEqual(["On day 3"])
    expect(await titlesOn(tripId, null)).toEqual(["An idea"])
    await restoreFromBin(anna.id, binned, database)
    expect(await titlesOn(tripId, 4)).toEqual(["On day 3", "Binned on day 3"])
  })

  it("sets the end date, adding empty days and taking days with cards off the end (Travel features 6, part 13)", async () => {
    const tripId = await trip(5, "2099-03-01")
    const end = (endDate: string, activities: "bin" | "ideas" = "ideas", who = anna.id) =>
      setTripEnd(who, { tripId, endDate, activities }, database)
    const page = async () => loadTripPage(anna.id, tripId, database)
    await setDayInfo(anna.id, { tripId, day: 5, note: "Last day" }, database)
    await end("2099-03-09")
    expect((await page()).trip.days).toBe(9)
    expect((await page()).trip.dayInfo.map((info) => info.note)).toEqual(["", "", "", "", "Last day", "", "", "", ""])

    await add(tripId, 5, "Stays")
    await add(tripId, 9, "Ninth")
    const sixth = await add(tripId, 6, "Sixth")
    await updateActivity(anna.id, { activityId: sixth, startTime: "09:00" }, database)
    // Nothing went to the bin.
    expect(await end("2099-03-05")).toEqual([])
    expect((await page()).trip.days).toBe(5)
    expect((await page()).trip.dayInfo).toHaveLength(5)
    expect(await titlesOn(tripId, 5)).toEqual(["Stays"])
    expect(await titlesOn(tripId, null)).toEqual(["Sixth", "Ninth"])
    // An idea keeps its time (Travel features 9, part 64).
    expect((await page()).activities.find((activity) => activity.id === sixth)?.startTime).toBe("09:00")

    const binned = (await page()).activities.filter((activity) => activity.day === 5).map((activity) => activity.id)
    expect(await end("2099-03-04", "bin")).toEqual(binned)
    expect((await page()).binCount).toBe(1)
    expect((await page()).activities.map((activity) => activity.title)).toEqual(expect.not.arrayContaining(["Stays"]))

    // Refused, and nothing changed: before the start, past 365 days, with no start, or by anyone else.
    await expect(end("2099-02-28")).rejects.toThrow(TRAVEL_ERRORS.endBeforeStart)
    await expect(end("2100-03-01")).rejects.toThrow(TRAVEL_ERRORS.tooManyDays)
    await expect(end("2099-03-02", "bin", ben.id)).rejects.toThrow(TRAVEL_ERRORS.tripNotFound)
    expect((await page()).trip.days).toBe(4)
    // A whole year is the longest.
    await end("2100-02-28")
    expect((await page()).trip.days).toBe(365)
    const undated = await trip(3)
    await expect(setTripEnd(anna.id, { tripId: undated, endDate: "2099-03-02", activities: "bin" }, database)).rejects.toThrow(TRAVEL_ERRORS.noStartDate)
  })

  it("removes Day 2 sending its cards to Ideas, and moves later days back", async () => {
    const tripId = await trip(4)
    await add(tripId, 2, "On day 2")
    await add(tripId, 3, "On day 3")
    expect(await removeDays(anna.id, { tripId, days: [2], activities: "ideas" }, database)).toEqual([])
    expect((await loadTripPage(anna.id, tripId, database)).trip.days).toBe(3)
    expect(await titlesOn(tripId, null)).toEqual(["On day 2"])
    expect(await titlesOn(tripId, 2)).toEqual(["On day 3"])
    // Deleted instead, it answers with which ones went.
    const [third] = (await loadTripPage(anna.id, tripId, database)).activities.filter((activity) => activity.day === 2)
    expect(await removeDays(anna.id, { tripId, days: [2], activities: "bin" }, database)).toEqual([third.id])
  })

  it("won't remove the last day", async () => {
    const tripId = await trip(1)
    await expect(removeDays(anna.id, { tripId, days: [1], activities: "ideas" }, database)).rejects.toThrow(
      TRAVEL_ERRORS.lastDay
    )
  })

  it("moves Day 1 to the end and the others shift up", async () => {
    const tripId = await trip(3)
    await add(tripId, 1, "One")
    await add(tripId, 2, "Two")
    await add(tripId, 3, "Three")
    await moveDay(anna.id, { tripId, from: 1, to: 3 }, database)
    expect(await titlesOn(tripId, 1)).toEqual(["Two"])
    expect(await titlesOn(tripId, 3)).toEqual(["One"])
  })

  it("swaps two days, hotels and flights staying, with the bin's cards and no other day touched (Travel features 8, part 7)", async () => {
    const tripId = await trip(5)
    const types = await listTypes(anna.id, database)
    const typed = async (id: string, builtin: string) =>
      updateActivity(anna.id, { activityId: id, typeId: types.find((type) => type.builtin === builtin)!.id }, database)
    await typed(await add(tripId, 2, "Hotel"), "hotel")
    await add(tripId, 2, "Museum")
    const lunch = await add(tripId, 2, "Lunch")
    await updateActivity(anna.id, { activityId: lunch, startTime: "13:00" }, database)
    const cabin = await add(tripId, 5, "Cabin")
    await updateActivity(anna.id, { activityId: cabin, nights: 1 }, database)
    await add(tripId, 5, "Park")
    await add(tripId, 3, "Three")
    await add(tripId, 4, "Four")
    const binned = await add(tripId, 2, "Binned")
    await binActivities(anna.id, [binned], database)
    await setDayInfo(anna.id, { tripId, day: 2, note: "Old town" }, database)
    const before = (await loadTripPage(anna.id, tripId, database)).activities.filter((each) => each.day === 3 || each.day === 4)

    await swapDays(anna.id, { tripId, from: 2, to: 5 }, database)
    const titles = async (day: number) => (await titlesOn(tripId, day)).join(" ")
    // Lunch has a time and comes first, so Hotel was second on its day and still is.
    expect(await titles(2)).toBe("Park Hotel")
    expect((await titles(5)).split(" ").sort()).toEqual(["Cabin", "Lunch", "Museum"])
    const page = await loadTripPage(anna.id, tripId, database)
    expect(page.activities.find((each) => each.id === lunch)!.startTime).toBe("13:00")
    expect(page.trip.dayInfo.map((day) => day.note)).toEqual(["", "", "", "", "Old town"])
    expect(page.activities.filter((each) => each.day === 3 || each.day === 4)).toEqual(before)
    await restoreFromBin(anna.id, binned, database)
    expect(await titles(5)).toContain("Binned")

    await swapDays(anna.id, { tripId, from: 2, to: 5 }, database)
    expect((await titles(2)).split(" ").sort()).toEqual(["Binned", "Hotel", "Lunch", "Museum"])
    expect((await titles(5)).split(" ").sort()).toEqual(["Cabin", "Park"])
    await expect(swapDays(anna.id, { tripId, from: 2, to: 6 }, database)).rejects.toThrow(TRAVEL_ERRORS.dayOutOfRange)
    await expect(swapDays(ben.id, { tripId, from: 2, to: 5 }, database)).rejects.toThrow(TRAVEL_ERRORS.tripNotFound)
  })

  it("copies a day's cards onto another, without Done or the rating", async () => {
    const tripId = await trip()
    const a = await add(tripId, 2, "Beach")
    await updateActivity(anna.id, { activityId: a, done: true, rating: 5 }, database)
    await add(tripId, 4, "Dinner")
    const { created } = await copyDays(anna.id, { tripId, copies: [{ from: 2, to: 4 }] }, database)
    expect(created).toHaveLength(1)
    expect(await titlesOn(tripId, 4)).toEqual(["Dinner", "Beach"])
    const copy = (await loadTripPage(anna.id, tripId, database)).activities.find((activity) => activity.id === created[0])!
    expect(copy.done).toBe(false)
    expect(copy.rating).toBeNull()
  })

  it("puts a duplicate right under its original (part 15)", async () => {
    const tripId = await trip()
    const a = await add(tripId, 1, "A")
    await add(tripId, 1, "B")
    await duplicateActivity(anna.id, { activityId: a }, database)
    expect(await titlesOn(tripId, 1)).toEqual(["A", "A", "B"])
  })
})

describe("the bin, archive and copy (parts 38 and 39)", () => {
  it("lists a deleted card and puts it back on its day, or Ideas when the day is gone", async () => {
    const tripId = await trip(3)
    const a = await add(tripId, 3, "Late")
    await binActivities(anna.id, [a], database)
    expect((await listBin(anna.id, tripId, database)).map((entry) => entry.title)).toEqual(["Late"])
    await removeDays(anna.id, { tripId, days: [2], activities: "ideas" }, database)
    await removeDays(anna.id, { tripId, days: [2], activities: "ideas" }, database)
    await restoreFromBin(anna.id, a, database)
    expect(await titlesOn(tripId, null)).toEqual(["Late"])
  })

  it("deletes many cards in one go, and none of them when one is somebody else's", async () => {
    const tripId = await trip()
    const mine = [await add(tripId, 1, "A"), await add(tripId, 1, "B"), await add(tripId, null, "C")]
    const bens = (await createTrip(ben.id, { name: "Rome", days: 2, currency: "EUR", startDate: null, destination: "" }, database)).id
    const notMine = (await createActivity(ben.id, { tripId: bens, day: 1, title: "Ben's" }, database)).id
    await expect(binActivities(anna.id, [mine[0], notMine, mine[1]], database)).rejects.toThrow(TRAVEL_ERRORS.activityNotFound)
    expect(await listBin(anna.id, tripId, database)).toEqual([])
    expect(await binActivities(anna.id, [mine[2], mine[0], mine[2]], database)).toEqual({ done: [mine[2], mine[0]] })
    expect((await listBin(anna.id, tripId, database)).map((entry) => entry.title).sort()).toEqual(["A", "C"])
    expect(await titlesOn(tripId, 1)).toEqual(["B"])
  })

  it("empties the bin of anything older than 30 days", async () => {
    const tripId = await trip()
    const a = await add(tripId, 1, "Old")
    await binActivities(anna.id, [a], database)
    await database
      .update(travelActivities)
      .set({ deletedAt: new Date("2020-01-01T00:00:00Z") })
      .where(eq(travelActivities.id, a))
    expect(await listBin(anna.id, tripId, database)).toEqual([])
  })

  it("archives and brings back", async () => {
    const tripId = await trip()
    await setTripArchived(anna.id, tripId, true, database)
    expect((await loadTripsPage(anna.id, database)).trips[0].archived).toBe(true)
    await setTripArchived(anna.id, tripId, false, database)
    expect((await loadTripsPage(anna.id, database)).trips[0].archived).toBe(false)
  })

  it("copies days and cards, and drops what belonged to the trip that happened", async () => {
    const tripId = await trip(3, "2020-01-01")
    const a = await add(tripId, 2, "Senso-ji")
    await updateActivity(
      anna.id,
      { activityId: a, done: true, rating: 4, costCents: 500 },
      database
    )
    const { id } = await copyTrip(anna.id, { tripId, name: "Copy of Tokyo" }, database)
    const copy = await loadTripPage(anna.id, id, database)
    expect(copy.trip.name).toBe("Copy of Tokyo")
    expect(copy.trip.startDate).toBeNull()
    expect(copy.trip.days).toBe(3)
    const card = copy.activities[0]
    expect([card.title, card.day, card.done, card.rating, card.costCents]).toEqual(["Senso-ji", 2, false, null, 500])
  })

  it("turns a trip Done the day after it ends (part 36)", async () => {
    const tripId = await trip(2, "2020-01-01")
    await markEndedTripsDone(anna.id, database, new Date("2020-01-03T12:00:00Z"))
    const [row] = await database.select({ status: travelTrips.status }).from(travelTrips).where(eq(travelTrips.id, tripId))
    expect(row.status).toBe("done")
  })
})

describe("types, notes and saved places", () => {
  it("moves a removed type's cards to Other, and won't remove Other (part 19)", async () => {
    const tripId = await trip()
    const types = await listTypes(anna.id, database)
    const food = types.find((type) => type.builtin === "food")!
    const other = types.find((type) => type.builtin === "other")!
    const a = (await createActivity(anna.id, { tripId, day: 1, title: "Ramen", typeId: food.id }, database)).id
    await deleteType(anna.id, food.id, database)
    const card = (await loadTripPage(anna.id, tripId, database)).activities.find((activity) => activity.id === a)!
    expect(card.typeId).toBe(other.id)
    await expect(deleteType(anna.id, other.id, database)).rejects.toThrow(TRAVEL_ERRORS.otherTypeStays)
  })

  // Travel features 9, part 146.
  it("moves a removed type's cards and saved places to the type picked, and refuses one that is gone or somebody else's", async () => {
    const tripId = await trip()
    const types = await listTypes(anna.id, database)
    const [food, sight, work] = ["food", "sight", "work"].map((builtin) => types.find((type) => type.builtin === builtin)!)
    const a = (await createActivity(anna.id, { tripId, day: 1, title: "Ramen", typeId: food.id }, database)).id
    await saveActivityAsPlace(anna.id, a, database)
    expect(await countTypeUse(anna.id, food.id, database)).toEqual({ activities: 1, places: 1 })
    const typeOfA = async () => (await loadTripPage(anna.id, tripId, database)).activities.find((activity) => activity.id === a)!.typeId

    await deleteType(anna.id, work.id, database)
    const bens = (await listTypes((await insertUser(database)).id, database))[0]
    for (const gone of [work.id, bens.id]) {
      await expect(deleteType(anna.id, food.id, database, gone)).rejects.toThrow(TRAVEL_ERRORS.targetTypeGone)
    }
    expect(await typeOfA()).toBe(food.id)

    await deleteType(anna.id, food.id, database, sight.id)
    expect(await typeOfA()).toBe(sight.id)
    expect((await database.select().from(travelSavedPlaces))[0].typeId).toBe(sight.id)
  })

  it("keeps notes as the editor's own document and drops anything else (part 23)", async () => {
    const tripId = await trip()
    const a = await add(tripId, 1, "A")
    const doc = {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "ok", marks: [{ type: "bold" }] }] },
        { type: "script", content: [{ type: "text", text: "evil()" }] },
        { type: "paragraph", content: [{ type: "text", text: "bad", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] }] },
      ],
    }
    await updateActivity(anna.id, { activityId: a, notes: JSON.stringify(doc) }, database)
    const notes = (await loadTripPage(anna.id, tripId, database)).activities[0].notes
    expect(notes).toContain('"bold"')
    expect(notes).not.toContain("script")
    expect(notes).not.toContain("javascript:")
    await updateActivity(anna.id, { activityId: a, notes: "<p>not a document</p>" }, database)
    expect((await loadTripPage(anna.id, tripId, database)).activities[0].notes).toBe("")
  })

  it("keeps a trip's notes and description as documents, private to the owner", async () => {
    const tripId = await trip()
    const doc = JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Ryokan ideas" }] }] })
    const { id } = await createTripNote(anna.id, tripId, database)
    await saveTripNote(anna.id, { noteId: id, body: doc }, database)
    await updateTrip(anna.id, { tripId, description: doc }, database)
    const page = await loadTripPage(anna.id, tripId, database)
    expect(page.notes.map((note) => note.body)).toEqual([doc])
    expect(page.trip.description).toBe(doc)
    await expect(saveTripNote(ben.id, { noteId: id, body: doc }, database)).rejects.toThrow(TRAVEL_ERRORS.noteNotFound)
    await expect(deleteTripNote(ben.id, id, database)).rejects.toThrow(TRAVEL_ERRORS.noteNotFound)
    await expect(createTripNote(ben.id, tripId, database)).rejects.toThrow(TRAVEL_ERRORS.tripNotFound)
    await expect(duplicateTripNote(ben.id, id, database)).rejects.toThrow(TRAVEL_ERRORS.noteNotFound)
    const copy = await duplicateTripNote(anna.id, id, database)
    expect((await loadTripPage(anna.id, tripId, database)).notes.map((note) => [note.id, note.body])).toEqual([
      [copy.id, doc],
      [id, doc],
    ])
    await deleteTripNote(anna.id, id, database)
    await deleteTripNote(anna.id, copy.id, database)
    expect((await loadTripPage(anna.id, tripId, database)).notes).toEqual([])
  })

  it("saves a place and adds a separate copy to another trip's Ideas (part 41)", async () => {
    const first = await trip()
    const a = await add(first, 1, "Fuunji")
    await updateActivity(
      anna.id,
      { activityId: a, place: { name: "Fuunji", address: "Yoyogi", lat: 35.6, lng: 139.6, placeId: null } },
      database
    )
    const { id: savedId } = await saveActivityAsPlace(anna.id, a, database)
    const second = await trip()
    const { id } = await addSavedPlaceToTrip(anna.id, { tripId: second, savedPlaceId: savedId }, database)
    await updateActivity(anna.id, { activityId: id, title: "Fuunji again" }, database)
    expect(await titlesOn(second, null)).toEqual(["Fuunji again"])
    expect(await titlesOn(first, 1)).toEqual(["Fuunji"])
    await expect(addSavedPlaceToTrip(ben.id, { tripId: second, savedPlaceId: savedId }, database)).rejects.toThrow()
  })
})

describe("the sample trip (part 2)", () => {
  it("is given once, and a deleted one never comes back", async () => {
    await giveSampleTrip(anna.id, database)
    await giveSampleTrip(anna.id, database)
    const trips = (await loadTripsPage(anna.id, database)).trips
    expect(trips.map((row) => [row.name, row.isSample, row.days])).toEqual([["Tokyo, 5 days", true, 5]])
    await database.delete(travelTrips).where(eq(travelTrips.id, trips[0].id))
    await giveSampleTrip(anna.id, database)
    expect((await loadTripsPage(anna.id, database)).trips).toEqual([])
  })
})

describe("parts of the day (Travel features part 2)", () => {
  async function part(activityId: string) {
    const [row] = await database
      .select({ dayPart: travelActivities.dayPart, startTime: travelActivities.startTime })
      .from(travelActivities)
      .where(eq(travelActivities.id, activityId))
    return row
  }

  it("keeps a part on an untimed card, and a start time clears it", async () => {
    const tripId = await trip()
    const id = await add(tripId, 1, "Senso-ji")
    await updateActivity(anna.id, { activityId: id, dayPart: "morning" }, database)
    expect(await part(id)).toEqual({ dayPart: "morning", startTime: null })
    await updateActivity(anna.id, { activityId: id, startTime: "14:00" }, database)
    expect(await part(id)).toEqual({ dayPart: null, startTime: "14:00" })
    // A card that has a time can't take a part.
    await updateActivity(anna.id, { activityId: id, dayPart: "night" }, database)
    expect(await part(id)).toEqual({ dayPart: null, startTime: "14:00" })
  })

  it("drops the part on the way to Ideas, and Copy trip keeps it", async () => {
    const tripId = await trip()
    const id = await add(tripId, 2, "Ramen")
    await updateActivity(anna.id, { activityId: id, dayPart: "evening" }, database)
    const copy = await copyTrip(anna.id, { tripId, name: "Copy of Tokyo" }, database)
    const copied = (await loadTripPage(anna.id, copy.id, database)).activities[0]
    expect(copied.dayPart).toBe("evening")
    await moveActivities(anna.id, { activityIds: [id], day: null }, database)
    expect((await part(id)).dayPart).toBeNull()
  })
})

describe("the trip bin (Travel features part 8)", () => {
  it("moves a deleted trip to the bin with everything on it, and Put back returns it as it was", async () => {
    const tripId = await trip(4, "2026-03-02")
    await add(tripId, 2, "Senso-ji")
    await setTripArchived(anna.id, tripId, true, database)
    await binTrip(anna.id, tripId, database)
    const row = (await loadTripsPage(anna.id, database)).trips[0]
    expect(row.deletedAt).not.toBeNull()
    // While binned it answers like a trip that doesn't exist.
    await expect(loadTripPage(anna.id, tripId, database)).rejects.toThrow(TRAVEL_ERRORS.tripNotFound)
    await restoreTrip(anna.id, tripId, database)
    const back = (await loadTripsPage(anna.id, database)).trips[0]
    expect(back).toMatchObject({ deletedAt: null, archived: true, activityCount: 1 })
    expect(await titlesOn(tripId, 2)).toEqual(["Senso-ji"])
  })

  it("keeps a binned trip's activities, notes and phone calendar out of reach", async () => {
    const tripId = await trip(2, "2026-03-02")
    const activityId = await add(tripId, 1, "Breakfast")
    await updateActivity(anna.id, { activityId, startTime: "08:00" }, database)
    const note = await createTripNote(anna.id, tripId, database)
    const token = (await makeCalendarLink(anna.id, tripId, database)).url.split("/").pop()!
    await binTrip(anna.id, tripId, database)
    await expect(updateActivity(anna.id, { activityId, title: "Lunch" }, database)).rejects.toThrow(TRAVEL_ERRORS.activityNotFound)
    await expect(saveTripNote(anna.id, { noteId: note.id, body: "" }, database)).rejects.toThrow(TRAVEL_ERRORS.noteNotFound)
    expect(await loadCalendarFeed(token, database)).toBeNull()
    await expect(copyTrip(anna.id, { tripId, name: "Copy" }, database)).rejects.toThrow(TRAVEL_ERRORS.tripNotFound)
    await restoreTrip(anna.id, tripId, database)
    expect(await loadCalendarFeed(token, database)).toContain("BEGIN:VCALENDAR")
  })

  it("deletes for good only from the bin, and only the owner", async () => {
    const tripId = await trip()
    await expect(purgeTrip(anna.id, tripId, database)).rejects.toThrow(TRAVEL_ERRORS.tripNotFound)
    await binTrip(anna.id, tripId, database)
    await expect(purgeTrip(ben.id, tripId, database)).rejects.toThrow(TRAVEL_ERRORS.tripNotFound)
    await expect(restoreTrip(ben.id, tripId, database)).rejects.toThrow(TRAVEL_ERRORS.tripNotFound)
    await expect(binTrip(ben.id, tripId, database)).rejects.toThrow(TRAVEL_ERRORS.tripNotFound)
    await purgeTrip(anna.id, tripId, database)
    expect(await database.select().from(travelTrips)).toEqual([])
  })

  it("empties trips binned more than 30 days ago, and keeps newer ones", async () => {
    const old = await trip()
    const recent = await trip()
    await add(old, 1, "Gone")
    await binTrip(anna.id, old, database)
    await binTrip(anna.id, recent, database)
    await database.update(travelTrips).set({ deletedAt: new Date("2099-01-01T00:00:00Z") }).where(eq(travelTrips.id, old))
    await database.update(travelTrips).set({ deletedAt: new Date("2099-01-20T00:00:00Z") }).where(eq(travelTrips.id, recent))
    await emptyTripBin(anna.id, database, new Date("2099-02-05T00:00:00Z"))
    expect((await database.select({ id: travelTrips.id }).from(travelTrips)).map((row) => row.id)).toEqual([recent])
    expect(await database.select().from(travelActivities)).toEqual([])
  })
})

describe("Lock blocks (Tyler, 7 Nov 2026: \"add lock blocks button\")", () => {
  it("refuses a new description while locked, and takes one again once unlocked", async () => {
    const { id } = await createTrip(anna.id, { name: "Kyoto", days: 2, currency: "JPY", startDate: null }, database)
    const words = (text: string) => JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] })
    await updateTrip(anna.id, { tripId: id, description: words("Temples first") }, database)
    await updateTrip(anna.id, { tripId: id, descriptionLocked: true }, database)
    await expect(updateTrip(anna.id, { tripId: id, description: words("Changed") }, database)).rejects.toThrow(TRAVEL_ERRORS.blocksLocked)
    // The rest of the trip still changes while its blocks are locked.
    await updateTrip(anna.id, { tripId: id, budgetCents: 500_000 }, database)
    // Unlocking in the same save as new words lets them in.
    await updateTrip(anna.id, { tripId: id, descriptionLocked: false, description: words("Changed") }, database)
    const page = await loadTripPage(anna.id, id, database)
    expect(page.trip.description).toContain("Changed")
    expect(page.trip.descriptionLocked).toBe(false)
    expect(page.trip.budgetCents).toBe(500_000)
  })
})

describe("a trip's cover pictures (Travel features 6, part 3)", () => {
  const credit = {
    name: "Ana Silva",
    profileUrl: "https://unsplash.com/@ana?utm_source=travel&utm_medium=referral",
    photoPageUrl: "https://unsplash.com/photos/lisbon-tram?utm_source=travel&utm_medium=referral",
  }
  const tram = "https://images.unsplash.com/photo-lisbon?w=1080"
  const coverOf = async (id: string) => {
    const { coverUrl, coverCredit, coverImages } = (await loadTripPage(anna.id, id, database)).trip
    return { coverUrl, coverCredit, coverImages }
  }

  it("keeps a picture's credit through the sky and back, and through Copy trip", async () => {
    const id = await trip()
    await updateTrip(anna.id, { tripId: id, coverUrl: tram, coverCredit: credit, coverImages: [tram] }, database)
    await updateTrip(anna.id, { tripId: id, coverUrl: "sky", coverImages: [tram] }, database)
    expect(await coverOf(id)).toEqual({ coverUrl: "sky", coverCredit: null, coverImages: [{ url: tram, credit }] })
    await updateTrip(anna.id, { tripId: id, coverUrl: tram, coverImages: [tram] }, database)
    expect(await coverOf(id)).toEqual({ coverUrl: tram, coverCredit: credit, coverImages: [{ url: tram, credit }] })
    const copy = await copyTrip(anna.id, { tripId: id, name: "Again" }, database)
    expect(await coverOf(copy.id)).toEqual(await coverOf(id))
    await updateTrip(anna.id, { tripId: id, coverUrl: null, coverImages: [] }, database)
    expect(await coverOf(id)).toEqual({ coverUrl: null, coverCredit: null, coverImages: [] })
  })

  it("puts a cover from before the list in it with its credit", async () => {
    const id = await trip()
    await database.update(travelTrips).set({ coverUrl: tram, coverCredit: credit }).where(eq(travelTrips.id, id))
    await updateTrip(anna.id, { tripId: id, coverUrl: "sky", coverImages: [tram] }, database)
    expect((await coverOf(id)).coverImages).toEqual([{ url: tram, credit }])
  })

  it("checks every new picture in the list, not only the one picked", async () => {
    const id = await trip()
    const save = (coverImages: string[]) => updateTrip(anna.id, { tripId: id, coverUrl: "sky", coverImages }, database)
    await expect(save(["https://elsewhere.example/a.jpg"])).rejects.toThrow(TRAVEL_ERRORS.pictureNotYours)
    await expect(save([tram])).rejects.toThrow(TRAVEL_ERRORS.pictureNeedsCredit)
    expect((await coverOf(id)).coverImages).toEqual([])
  })
})

describe("the Notes block (Travel features 6, part 2)", () => {
  const withBlock = JSON.stringify({
    type: "doc",
    content: [{ type: "noteNotes", attrs: { junk: 1 } }, { type: "paragraph", content: [{ type: "text", text: "Kept" }] }],
  })

  it("is kept in a trip's description and its copy, and nowhere else", async () => {
    const id = await trip()
    await updateTrip(anna.id, { tripId: id, description: withBlock }, database)
    const card = await add(id, 1, "Tea")
    await updateActivity(anna.id, { activityId: card, notes: withBlock }, database)
    const page = await loadTripPage(anna.id, id, database)
    expect(page.trip.description).toContain('{"type":"noteNotes"}')
    expect(page.activities[0].notes).toContain("Kept")
    expect(page.activities[0].notes).not.toContain("noteNotes")
    const copy = await copyTrip(anna.id, { tripId: id, name: "Again" }, database)
    expect((await loadTripPage(anna.id, copy.id, database)).trip.description).toContain("noteNotes")
  })
})
