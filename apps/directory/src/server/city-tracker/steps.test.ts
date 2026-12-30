import { eq } from "drizzle-orm"
import { afterAll, beforeEach, describe, expect, it } from "vitest"

import { trackerDate } from "@/lib/city-tracker/tracker-date"
import type { TrackerStep } from "@/lib/city-tracker/tracker-timeline"
import { findTrackerPlace, publishTrackerPlace } from "@/server/city-tracker/places"
import { cityTrackerPlaces } from "@/server/city-tracker/schema"
import {
  addStep,
  changeStanding,
  closePastLastDays,
  deleteStep,
  editStep,
  stepsOfPlaces,
  TRACKER_STEP_ERRORS,
} from "@/server/city-tracker/steps"
import { addPlace, AT, closeTrackerWorld, daysLater, trackerWorld, type TrackerWorld } from "@/server/city-tracker/test-tracker"
import { saveDirectoryTimeZone } from "@/server/directory/settings"

let world: TrackerWorld
beforeEach(async () => {
  world = await trackerWorld()
})
afterAll(closeTrackerWorld)

const HOUR = 60 * 60 * 1000
const stepsOf = async (id: string): Promise<TrackerStep[]> => (await stepsOfPlaces([id], world.database)).get(id)!
const read = async (id: string, at = AT) => (await findTrackerPlace(world.alpha, id, world.database, at))!
const change = (id: string, to: Parameters<typeof changeStanding>[2], at: Date) =>
  changeStanding(world.alpha, id, to, world.database, at)

describe("a place through its four statuses", () => {
  it("leaves four steps, in order, each with its own date", async () => {
    const { id } = await addPlace(world, "Harbour Tower", { standing: { status: "soon", date: trackerDate("2027-04-01", "season") } })
    await change(id, { status: "building" }, daysLater(2))
    await change(id, { status: "open" }, daysLater(4))
    await change(id, { status: "closed" }, daysLater(6))
    const steps = await stepsOf(id)
    expect(steps.map((step) => step.status)).toEqual(["soon", "building", "open", "closed"])
    expect(steps.map((step) => step.happened.start)).toEqual(["2026-12-30", "2027-01-01", "2027-01-03", "2027-01-05"])
    expect(await read(id, daysLater(6))).toMatchObject({ status: "closed", date: { start: "2027-01-05", exact: "day" }, stage: null })
  })

  it("keeps the expected opening from Opening soon to Under construction, which starts at Building", async () => {
    const { id } = await addPlace(world, "Harbour Tower", { standing: { status: "soon", date: trackerDate("2027-04-01", "season") } })
    await change(id, { status: "building" }, daysLater(2))
    expect(await read(id)).toMatchObject({ status: "building", stage: "building", date: { start: "2027-04-01", exact: "season" } })
  })
})

describe("a change within 24 hours", () => {
  it("replaces its own step, and put back leaves nothing", async () => {
    const { id } = await addPlace(world, "Bar Nori")
    await change(id, { status: "open" }, daysLater(3))
    await change(id, { status: "closed" }, new Date(daysLater(3).getTime() + HOUR))
    expect((await stepsOf(id)).map((step) => step.status)).toEqual(["soon", "closed"])
    await change(id, { status: "soon" }, new Date(daysLater(3).getTime() + 2 * HOUR))
    expect((await stepsOf(id)).map((step) => step.status)).toEqual(["soon"])
    expect(await read(id)).toMatchObject({ status: "soon", changedAt: null })
  })

  it("is a step of its own a day later", async () => {
    const { id } = await addPlace(world, "Bar Nori")
    await change(id, { status: "open" }, daysLater(3))
    await change(id, { status: "closed" }, new Date(daysLater(3).getTime() + 25 * HOUR))
    expect((await stepsOf(id)).map((step) => step.status)).toEqual(["soon", "open", "closed"])
  })

  it("takes the stage picked straight after Under construction into the same step", async () => {
    const { id } = await addPlace(world, "Line 9")
    await change(id, { status: "building" }, daysLater(3))
    await change(id, { stage: "planned" }, new Date(daysLater(3).getTime() + HOUR))
    const steps = await stepsOf(id)
    expect(steps.map((step) => [step.what, step.status, step.stage])).toEqual([
      ["status", "soon", null],
      ["status", "building", "planned"],
    ])
  })
})

describe("dates", () => {
  it("writes a step when the expected opening moves, and tells the place when", async () => {
    const { id } = await addPlace(world, "Bar Nori", { standing: { status: "soon", date: trackerDate("2027-02-01", "month") } })
    await change(id, { date: trackerDate("2027-05-01", "month") }, daysLater(5))
    const last = (await stepsOf(id)).at(-1)!
    expect(last).toMatchObject({ what: "date", expected: { start: "2027-05-01" }, before: { date: { start: "2027-02-01" } }, wasPublic: true })
    expect((await read(id)).changedAt).toEqual(daysLater(5))
  })

  it("opens with a day nobody knows and no opened step", async () => {
    const { id } = await addPlace(world, "Old Diner", { standing: { status: "open", date: null } })
    expect(await stepsOf(id)).toEqual([])
    expect(await read(id)).toMatchObject({ status: "open", date: null })
  })

  it("puts an opened date right on its own step, and Not known takes the step away", async () => {
    const { id } = await addPlace(world, "Old Diner", { standing: { status: "open" } })
    await change(id, { date: trackerDate("2026-11-01", "month") }, daysLater(9))
    expect((await stepsOf(id)).map((step) => step.happened)).toEqual([{ start: "2026-11-01", exact: "month" }])
    expect((await read(id)).changedAt).toBeNull()
    await change(id, { date: null }, daysLater(10))
    expect(await stepsOf(id)).toEqual([])
  })

  it("refuses a day that hasn't come, a closing with no date, and a cancelled place that had opened", async () => {
    const { id } = await addPlace(world, "Old Diner", { standing: { status: "open" } })
    await expect(change(id, { status: "closed", date: trackerDate("2027-01-01", "month") }, AT)).rejects.toThrow(TRACKER_STEP_ERRORS.notYet)
    await expect(change(id, { status: "closed", date: null }, AT)).rejects.toThrow(TRACKER_STEP_ERRORS.closedNeedsDate)
    await expect(change(id, { status: "closed", cancelled: true }, AT)).rejects.toThrow(TRACKER_STEP_ERRORS.neverOpened)
    // The month that is running has started.
    await change(id, { status: "closed", date: trackerDate("2026-12-01", "month") }, AT)
    expect(await read(id)).toMatchObject({ status: "closed", date: { exact: "month" } })
  })

  it("uses the site's own day, not UTC's", async () => {
    // 11 pm on December 30 in Toronto is already December 31 in UTC.
    const late = new Date("2026-12-31T04:00:00Z")
    const { id } = await addPlace(world, "Night Owl", { standing: { status: "open" }, at: late })
    expect((await read(id, late)).date).toEqual({ start: "2026-12-30", exact: "day" })
    await saveDirectoryTimeZone(world.beta, "Asia/Tokyo", world.database)
    const tokyo = await addPlace(world, "Night Owl", { site: world.beta, standing: { status: "open" }, at: late })
    expect((await findTrackerPlace(world.beta, tokyo.id, world.database, late))!.date).toEqual({ start: "2026-12-31", exact: "day" })
  })
})

describe("steps typed by hand", () => {
  it("adds, changes and deletes one, and never moves the place's own status", async () => {
    const { id } = await addPlace(world, "Harbour Tower", { standing: { status: "open" } })
    await addStep(world.alpha, id, { status: "building", happened: trackerDate("2025-03-01", "month") }, world.database, AT)
    const [first] = await stepsOf(id)
    expect(first).toMatchObject({ status: "building", stage: "building", byHand: true })
    await editStep(world.alpha, id, first!.id, { happened: trackerDate("2024-01-01", "year"), what: { status: "soon" } }, world.database, AT)
    expect((await stepsOf(id))[0]).toMatchObject({ status: "soon", happened: { start: "2024-01-01", exact: "year" } })
    expect(await read(id)).toMatchObject({ status: "open", changedAt: null })
    await deleteStep(world.alpha, id, first!.id, world.database, AT)
    expect(await stepsOf(id)).toHaveLength(1)
  })

  it("keeps the step a closed place rests on, and the other site's hands off", async () => {
    const { id } = await addPlace(world, "Old Diner", { standing: { status: "closed" } })
    const [step] = await stepsOf(id)
    await expect(deleteStep(world.alpha, id, step!.id, world.database, AT)).rejects.toThrow(TRACKER_STEP_ERRORS.neededStep)
    await expect(deleteStep(world.beta, id, step!.id, world.database, AT)).rejects.toThrow(TRACKER_STEP_ERRORS.placeGone)
    await expect(changeStanding(world.beta, id, { status: "open" }, world.database, AT)).rejects.toThrow(TRACKER_STEP_ERRORS.placeGone)
    expect(await stepsOf(id)).toHaveLength(1)
  })
})

describe("a last day", () => {
  const LAST = "2027-01-31"
  /** Just after midnight in Toronto. */
  const DAY_AFTER = new Date("2027-02-01T05:01:00Z")
  const LAST_EVENING = new Date("2027-02-01T04:59:00Z")

  it("closes the place the day after, once, with one step on that day", async () => {
    const { id } = await addPlace(world, "Old Diner", { standing: { status: "open", date: null } })
    await change(id, { lastDay: LAST }, AT)
    expect((await read(id)).changedAt).toEqual(AT)
    expect(await closePastLastDays(world.database, LAST_EVENING)).toBe(0)
    expect(await read(id, LAST_EVENING)).toMatchObject({ status: "open", lastDay: LAST })
    // A late job shows nothing wrong: every read already says closed.
    expect(await read(id, DAY_AFTER)).toMatchObject({ status: "closed", date: { start: LAST, exact: "day" }, lastDay: null })
    expect(await closePastLastDays(world.database, DAY_AFTER)).toBe(1)
    expect(await closePastLastDays(world.database, DAY_AFTER)).toBe(0)
    expect((await stepsOf(id)).map((step) => [step.status, step.happened.start])).toEqual([["closed", LAST]])
    const [row] = await world.database.select().from(cityTrackerPlaces).where(eq(cityTrackerPlaces.id, id))
    expect(row).toMatchObject({ status: "closed", lastDay: null })
  })

  it("is refused in the past and on a place that isn't open", async () => {
    const { id } = await addPlace(world, "Old Diner", { standing: { status: "open" } })
    await expect(change(id, { lastDay: "2026-12-29" }, AT)).rejects.toThrow(TRACKER_STEP_ERRORS.lastDayGone)
    const soon = await addPlace(world, "Bar Nori")
    await expect(change(soon.id, { lastDay: LAST }, AT)).rejects.toThrow(TRACKER_STEP_ERRORS.lastDayNeedsOpen)
  })
})

it("says nothing changed while the place was still a draft", async () => {
  const { id } = await addPlace(world, "Bar Nori", { published: false })
  await change(id, { status: "open" }, daysLater(3))
  expect((await stepsOf(id)).map((step) => step.wasPublic)).toEqual([false, false])
  await publishTrackerPlace(world.alpha, id, world.database, daysLater(4))
  expect((await read(id)).changedAt).toBeNull()
})
