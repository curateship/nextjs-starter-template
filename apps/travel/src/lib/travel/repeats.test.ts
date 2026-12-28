import { describe, expect, it } from "vitest"

import { WORKDAYS } from "@/lib/travel/repeat-rules"
import { factsOf as facts, repeatOf as repeat, rowOf as row } from "@/lib/travel/repeat-test-support"
import { planRepeats, type Repeat, type RepeatFacts } from "@/lib/travel/repeats"
import type { OpeningHours } from "@/lib/travel/rules"

/** Travel features 9, stage 2: which days a repeat is on. */

const plan = (one: Repeat, at: RepeatFacts = facts()) => planRepeats([one], at).get(one.id)!
const days = (one: Repeat, at?: RepeatFacts) => plan(one, at).runs.map((run) => run.day)
const left = (one: Repeat, at?: RepeatFacts) => plan(one, at).leftOut.map((out) => `${out.day} ${out.why}`)
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => from + index)

describe("the rule", () => {
  it("runs every day of the trip, a longer one included", () => {
    expect(days(repeat())).toEqual(range(1, 20))
    expect(days(repeat(), facts({ days: 25 }))).toEqual(range(1, 25))
    expect(days(repeat({ from: 3, to: 5 }))).toEqual([3, 4, 5])
  })

  it("keeps to Monday to Friday from Day 3 to Day 20, after the start date moves too", () => {
    const work = repeat({ kind: "weekdays", weekdays: [...WORKDAYS], from: 3, to: 20 })
    // Day 5 is Mon 21 Dec.
    expect(days(work)).toEqual([5, 6, 7, 8, 9, 12, 13, 14, 15, 16, 19, 20])
    expect(days(work, facts({ startDate: "2026-12-18" }))).toEqual([4, 5, 6, 7, 8, 11, 12, 13, 14, 15, 18, 19, 20])
  })

  it("is on no day by weekday once the trip has no dates, and on every day otherwise", () => {
    expect(days(repeat({ kind: "weekdays", weekdays: [1] }), facts({ startDate: null }))).toEqual([])
    expect(days(repeat(), facts({ startDate: null }))).toHaveLength(20)
  })

  it("counts every 3 days from its first day, whatever is skipped, and from the first half's once cut in two", () => {
    expect(days(repeat({ kind: "every", every: 3, from: 2 }))).toEqual([2, 5, 8, 11, 14, 17, 20])
    expect(days(repeat({ kind: "every", every: 3, from: 2 }, { days: [row(5, { skip: "hand" })] }))).toEqual([2, 8, 11, 14, 17, 20])
    expect(days(repeat({ kind: "every", every: 3, from: 2, part: { from: 10, to: null } }))).toEqual([11, 14, 17, 20])
  })

  it("takes every second Tuesday right over New Year", () => {
    const tuesdays = repeat({ kind: "weekdays", weekdays: [2], everyOther: true })
    // The first week is Day 1's, from Mon 14 Dec: so the Tuesdays are 29 Dec (Day 13) and 12 Jan (Day 27).
    expect(days(tuesdays, facts({ days: 40 }))).toEqual([13, 27])
  })

  it("gives a weekday its own time", () => {
    const course = repeat({ kind: "weekdays", weekdays: [1, 3], byWeekday: [{ weekday: 3, startTime: "15:00", durationMinutes: 60 }] })
    expect(plan(course).runs.slice(0, 2).map((run) => [run.day, run.startTime])).toEqual([[5, "13:00"], [7, "15:00"]])
  })

  it("puts two times a day on each day, one changed or done without the other", () => {
    const twice = repeat({ to: 1, times: [{ slot: 0, startTime: "09:00", durationMinutes: null }, { slot: 1, startTime: "21:00", durationMinutes: null }] }, {
      days: [row(1, { slot: 1, done: true, ownTime: { startTime: "22:00", durationMinutes: null } })],
    })
    expect(plan(twice).runs.map((run) => [run.slot, run.startTime, run.done, run.changed])).toEqual([[0, "09:00", false, false], [1, "22:00", true, true]])
  })

  it("stops after so many days it is on, a skipped one not being one of them, and numbers each", () => {
    const ten = repeat({ after: 10 }, { days: [row(9, { skip: "hand" })] })
    expect(days(ten)).toEqual([...range(1, 8), 10, 11])
    expect(plan(ten).runs.map((run) => run.nth)).toEqual(range(1, 10))
  })

  it("is on the days picked by hand for so many times a week, holidays included", () => {
    const gym = repeat({ kind: "weekly", perWeek: 3 }, { days: [row(4, { added: true }), row(9, { added: true }), row(9, { added: true, slot: 1 })] })
    expect(days(gym, facts({ holidays: new Set([9]) }))).toEqual([4, 9, 9])
  })
})

describe("the skips", () => {
  const shut: OpeningHours = [[], ...Array.from({ length: 6 }, () => [{ open: "09:00", close: "12:00" }])]

  it("leaves out holidays, flight days and days the place is shut, saying why, until each is switched off", () => {
    const at = facts({ holidays: new Set([9, 16]), flightDays: new Set([5]) })
    const gym = repeat({}, { openingHours: shut })
    // Sundays are Days 4, 11 and 18.
    expect(left(gym, at)).toEqual(["4 closed", "5 flight", "9 holiday", "11 closed", "16 holiday", "18 closed"])
    expect(days(repeat({}, { openingHours: shut, skipHolidays: false, skipFlights: false, skipClosed: false }), at)).toHaveLength(20)
  })

  it("never calls a day nobody set shut, and shows one that is open but shut at that time", () => {
    expect(days(repeat({}, { openingHours: [null, ...shut.slice(1)] as OpeningHours }))).toHaveLength(20)
    expect(days(repeat({}, { openingHours: shut }))).toContain(5)
  })

  it("moves with a flight", () => {
    expect(left(repeat(), facts({ flightDays: new Set([6]) }))).toEqual(["6 flight"])
  })

  it("skips a very rainy day from today on, and a day that is over keeps what it had", () => {
    const run = repeat({}, { skipRain: true, days: [row(2, { skip: "rain", rain: 90 })] })
    const at = facts({ firstOpenDay: 4, rain: new Map([[1, 100], [2, 0], [3, 80], [4, 70], [5, 69]]) })
    expect(plan(run, at).leftOut).toEqual([
      { day: 2, slot: 0, why: "rain", rain: 90 },
      { day: 4, slot: 0, why: "rain", rain: 70 },
    ])
  })

  it("keeps to days near its city, and shows on a day nobody knows the place of", () => {
    const toronto = { latitude: 43.65, longitude: -79.38 }
    const montreal = { latitude: 45.5, longitude: -73.57 }
    const at = facts({ days: 3, spots: [toronto, montreal, null] })
    expect(left(repeat({}, { onlyCity: { name: "Toronto", lat: 43.7, lng: -79.4 } }), at)).toEqual(["2 city"])
  })

  it("is off from a day on, with the days before it and one ticked Done kept", () => {
    const paused = repeat({}, { offDays: [{ from: 5, to: 6 }, { from: 10, to: null }], days: [row(12, { done: true })] })
    expect(days(paused)).toEqual([1, 2, 3, 4, 7, 8, 9, 12])
  })
})

describe("one day's own row wins", () => {
  it("shows a skipped day anyway, keeps a Done one, and takes off one done by hand", () => {
    const at = facts({ holidays: new Set([9, 16]) })
    expect(left(repeat({}, { days: [row(9, { shown: true }), row(16, { done: true })] }), at)).toEqual([])
    expect(left(repeat({}, { days: [row(3, { done: true, skip: "hand" }), row(4, { skip: "card" })] }))).toEqual(["3 hand", "4 card"])
  })

  it("has its own time, or none", () => {
    const { runs } = plan(repeat({}, { days: [row(9, { ownTime: { startTime: "16:00", durationMinutes: 60 } }), row(10, { ownTime: { startTime: null, durationMinutes: null } })] }))
    expect(runs.slice(7, 11).map((run) => [run.day, run.startTime, run.changed])).toEqual([[8, "13:00", false], [9, "16:00", true], [10, null, true], [11, "13:00", false]])
  })
})

describe("a repeat cut in two", () => {
  it("counts on from its first half", () => {
    const [first, second] = [repeat({ after: 6, part: { from: null, to: 4 } }), repeat({ after: 6, part: { from: 5, to: null } }, { id: "r2" })]
    const plans = planRepeats([second, first], facts())
    expect(plans.get("r1")!.runs.map((run) => run.nth)).toEqual([1, 2, 3, 4])
    expect(plans.get("r2")!.runs.map((run) => [run.day, run.nth])).toEqual([[5, 5], [6, 6]])
  })
})
