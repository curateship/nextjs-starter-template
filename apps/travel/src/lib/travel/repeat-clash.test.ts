import { describe, expect, it } from "vitest"

import { hoursOfTrip, type Span } from "@/lib/travel/day-times"
import { clashingRuns, moveClashes, skipClashes } from "@/lib/travel/repeat-clash"
import type { RepeatRun } from "@/lib/travel/repeats"
import { dayNumbers, kindWords, listOf, stretchWords } from "@/lib/travel/repeat-words"
import { DEFAULT_TRIP_HOURS } from "@/lib/travel/rules"

const run = (day: number, more: Partial<RepeatRun> = {}): RepeatRun => ({
  day, slot: 0, startTime: "13:00", durationMinutes: 120, done: false, changed: false, nth: day, row: null, ...more,
})
const runs = [8, 9, 10, 11, 12].map((day) => run(day))
/** A museum on Day 9 from 1:00 to 3:00 PM, a dinner that starts as the repeat ends on Day 10, and a full Day 12. */
const busy: Record<number, Span[]> = { 9: [{ start: 780, end: 900 }], 10: [{ start: 900, end: 960 }], 12: [{ start: 480, end: 1200 }] }
const taken = (day: number) => busy[day] ?? []
const hours = () => hoursOfTrip({ startDate: null, hours: DEFAULT_TRIP_HOURS }).on(1)

describe("where a repeat clashes (parts 19 and 20)", () => {
  it("finds the days something is on at once, and not one that starts as it ends", () => {
    expect(clashingRuns(runs, taken).map((each) => each.day)).toEqual([9, 12])
    expect(clashingRuns(runs, taken, 10).map((each) => each.day)).toEqual([12])
    expect(clashingRuns([run(9, { changed: true }), run(9, { startTime: null })], taken)).toEqual([])
  })

  it("skips those days, or moves each to its next free time and skips one with no room", () => {
    const clashing = clashingRuns(runs, taken)
    expect(skipClashes(clashing)).toEqual([{ day: 9, slot: 0, skip: "hand" }, { day: 12, slot: 0, skip: "hand" }])
    expect(moveClashes(clashing, runs, taken, hours)).toEqual([
      { day: 9, slot: 0, ownTime: { startTime: "15:00", durationMinutes: 120 } },
      { day: 12, slot: 0, skip: "hand" },
    ])
  })

  it("never moves two times of one repeat onto each other", () => {
    const twice = [run(9, { durationMinutes: 60 }), run(9, { slot: 1, startTime: "14:00", durationMinutes: 60 })]
    expect(moveClashes(clashingRuns(twice, taken), twice, taken, hours).map((each) => each.ownTime?.startTime)).toEqual(["15:00", "16:00"])
  })
})

describe("how a repeat reads", () => {
  const rule = { kind: "daily" as const, weekdays: [], everyOther: false, every: 2, perWeek: 3 }
  it("names its days and its stretch", () => {
    expect(kindWords(rule)).toBe("Every day")
    expect(kindWords({ ...rule, kind: "weekdays", weekdays: [1, 2, 3, 4, 5] })).toBe("Monday to Friday")
    expect(kindWords({ ...rule, kind: "weekdays", weekdays: [0, 3, 1] })).toBe("Mon, Wed and Sun")
    expect(kindWords({ ...rule, kind: "weekdays", weekdays: [2], everyOther: true })).toBe("Every other Tue")
    expect(kindWords({ ...rule, kind: "every", every: 3 })).toBe("Every 3 days")
    expect(kindWords({ ...rule, kind: "weekly" })).toBe("3 times a week")
    expect(stretchWords({ from: 3, to: 20, after: null })).toBe("Day 3 to Day 20")
    expect(stretchWords({ from: 3, to: null, after: 10 })).toBe("from Day 3, 10 times")
    expect(stretchWords({ from: null, to: null, after: null })).toBeNull()
  })

  it("keeps a long list of days short", () => {
    expect(dayNumbers([9])).toBe("Day 9")
    expect(dayNumbers([9, 12, 30])).toBe("Days 9, 12 and 30")
    expect(dayNumbers([9, 12, 30, ...Array.from({ length: 57 }, (_, index) => 31 + index)])).toBe("Days 9, 12, 30 and 57 more")
    expect(listOf([])).toBe("")
  })
})
