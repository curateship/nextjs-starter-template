import { describe, expect, it } from "vitest"

import { repeatCosts, repeatCostWords, tripTotals } from "@/lib/travel/budget"
import { calendarCount, calendarCountLine, phoneSeries } from "@/lib/travel/phone-calendar"
import { repeatBars } from "@/lib/travel/repeat-bars"
import { eachRepeat, nearestRuns, onceEach, openOnDay, openSearch, planTrip, runId, type RepeatTrip } from "@/lib/travel/repeat-cards"
import { newRule, repeatRuleSchema, type RepeatRule } from "@/lib/travel/repeat-rules"
import { repeatLine } from "@/lib/travel/repeat-words"
import { NEW_REPEAT, type Repeat, type RepeatDayRow } from "@/lib/travel/repeats"

/** Travel features 9, stage 2: a repeat drawn, counted, listed and sent to the phone. */

const row = (day: number, more: Partial<RepeatDayRow> = {}): RepeatDayRow => ({
  day, slot: 0, added: false, shown: false, skip: null, rain: null, ownTime: null, done: false, notes: "", ticks: null, overlapOk: null, ...more,
})
const repeat = (rule: Partial<RepeatRule> = {}, more: Partial<Repeat> = {}): Repeat => ({
  ...NEW_REPEAT, id: "r1", seriesId: "s1", title: "Gym", rule: repeatRuleSchema.parse(newRule({ startTime: "13:00", durationMinutes: 120 }, rule)), photos: [], days: [], ...more,
})
/** Day 1 is Thu 17 Dec 2026, so Day 9 is Christmas Day. */
const trip = { days: 20, startDate: "2026-12-17", timeZone: null, repeatsOnPhone: true, phoneTypesOff: [] }
const AT = new Date("2026-12-01T12:00:00Z")
const plan = (repeats: Repeat[], more: Partial<RepeatTrip["trip"]> = {}, holidays: { day: number }[] = []) =>
  planTrip({ trip: { ...trip, ...more }, activities: [], types: [], repeats }, { forecast: [], holidays }, AT)
/** Days 1 to 9 at 1:00 PM, then Day 10 on at 4:00 PM. */
const halves = (first: Partial<Repeat> = {}, second: Partial<Repeat> = {}) => [
  repeat({ part: { from: null, to: 9 } }, { id: "early", ...first }),
  repeat({ part: { from: 10, to: null }, times: [{ slot: 0, startTime: "16:00", durationMinutes: 60 }] }, { id: "late", ...second }),
]
const money = (cents: number) => `$${(cents / 100).toLocaleString("en-US")}`

describe("Budget (parts 28 and 29)", () => {
  const costs = (repeats: Repeat[], days = 20) => repeatCosts(plan(repeats, { days }).cards)

  it("says $12 × 94 days = $1,128, and goes down by $12 when a day is skipped", () => {
    const { entries, lines } = costs([repeat({}, { costCents: 1200 })], 94)
    expect(repeatCostWords(lines[0], money)).toBe("$12 × 94 days = $1,128")
    expect(tripTotals(94, entries).total).toBe(112_800)
    expect(tripTotals(94, costs([repeat({}, { costCents: 1200, days: [row(4, { skip: "hand" })] })], 94).entries).total).toBe(111_600)
  })

  it("counts a daily cost once on a day it runs twice", () => {
    const twice = { times: [0, 1].map((slot) => ({ slot, startTime: slot ? "18:00" : "08:00", durationMinutes: 60 })) }
    expect(costs([repeat(twice, { costCents: 1200 })], 3).lines[0].total).toBe(3600)
  })

  it("counts $60 once, over both halves too, and shows two costs of one repeat on one line", () => {
    const once = costs(halves({ costCents: 6000, costOnce: true }, { costCents: 6000, costOnce: true }))
    expect(once.lines.map((line) => repeatCostWords(line, money))).toEqual(["$60 once"])
    expect(once.entries).toHaveLength(1)
    const dearer = costs(halves({ costCents: 1000 }, { costCents: 1200 }))
    expect(dearer.lines.map((line) => repeatCostWords(line, money))).toEqual(["$10 × 9 days + $12 × 11 days = $222"])
  })
})

describe("one of each repeat (parts 22, 27 and 32)", () => {
  it("lists both halves as one, with both times, and one on no day too", () => {
    const [early, late] = halves()
    const gone = repeat({ from: 50 }, { id: "gone", seriesId: "s2" })
    expect(eachRepeat({ repeats: [late, early, gone] }).map((card) => card.id)).toEqual(["late", "gone"])
    expect(repeatLine([early, late])).toBe("Every day · 1:00 PM, 4:00 PM")
  })

  it("opens on the nearest day it runs, today or later first", () => {
    const repeats = plan(halves())
    expect(openOnDay(repeats, "late")).toBe(runId("late", 10, 0))
    expect(openOnDay(repeats, "early")).toBe(runId("early", 1, 0))
    expect(openOnDay(plan([repeat({ from: 50 })]), "r1")).toBe("r1")
    expect(openSearch(runId("late", 10, 0))).toEqual({ open: "late", on: "10-0" })
    expect(openSearch("a1")).toEqual({ open: "a1" })
  })

  it("is found once by a search, with how many days it is on, and once on the Map", () => {
    const { cards } = plan(halves())
    expect(nearestRuns(cards, 5).map((card) => [card.day, card.onDays])).toEqual([[5, 20]])
    expect(nearestRuns(cards, 40).map((card) => card.day)).toEqual([20])
    expect(onceEach(cards, 1)).toHaveLength(1)
  })
})

describe("a week's bars on the Calendar tab (part 26)", () => {
  it("is one bar a week, broken by a skipped day and by a day at another time", () => {
    const { cards } = plan([repeat({}, { days: [row(5, { skip: "hand" }), row(8, { ownTime: { startTime: "16:00", durationMinutes: 60 } })] })])
    const week = repeatBars(cards, 4, 10)
    expect(week.bars.map((bar) => [bar.from, bar.to]).sort((a, b) => a[0] - b[0])).toEqual([[4, 4], [6, 7], [8, 8], [9, 10]])
    expect(week.lanes).toBe(1)
  })

  it("gives three daily repeats three lines, and two that never meet one", () => {
    const three = plan([1, 2, 3].map((n) => repeat({}, { id: `r${n}`, seriesId: `s${n}`, title: `R${n}` })))
    expect(repeatBars(three.cards, 1, 7).lanes).toBe(3)
    const apart = plan([repeat({ to: 3 }), repeat({ from: 4 }, { id: "r2", seriesId: "s2" })])
    expect(repeatBars(apart.cards, 1, 7).lanes).toBe(1)
  })
})

describe("the phone calendar (parts 24 and 25)", () => {
  it("is one series for the days it runs, and one more for a weekday's own time", () => {
    const [only] = phoneSeries(trip, plan([repeat()], {}, [{ day: 9 }]).cards)
    expect(only.runs).toHaveLength(19)
    const course = repeat({ kind: "weekdays", weekdays: [1, 3], byWeekday: [{ weekday: 3, startTime: "15:00", durationMinutes: 60 }] })
    const series = phoneSeries(trip, plan([course]).cards)
    expect(series.map((each) => [each.startTime, each.runs.map((run) => run.day)])).toEqual([["13:00", [5, 12, 19]], ["15:00", [7, 14]]])
    expect(new Set(series.map((each) => each.id)).size).toBe(2)
  })

  it("keeps the event's id when the time moves, so a phone moves the event it has", () => {
    const at = (startTime: string) => phoneSeries(trip, plan([repeat({ times: [{ slot: 0, startTime, durationMinutes: 60 }] })]).cards)[0].id
    expect(at("13:00")).toBe(at("14:00"))
  })

  it("has none with either switch off, on a trip with no dates, or for one with no time", () => {
    const { cards } = plan([repeat()])
    expect(phoneSeries({ ...trip, repeatsOnPhone: false }, cards)).toEqual([])
    expect(phoneSeries({ ...trip, startDate: null }, cards)).toEqual([])
    expect(phoneSeries(trip, plan([repeat({}, { onPhone: false })]).cards)).toEqual([])
    expect(phoneSeries(trip, plan([repeat({ times: [{ slot: 0, startTime: null, durationMinutes: null }] })]).cards)).toEqual([])
  })

  // Travel features 9, part 145.
  it("leaves out the types that are off, and one with no type along with Other", () => {
    const { cards } = plan([repeat({}, { typeId: "work" })])
    const without = (...phoneTypesOff: string[]) => ({ ...trip, phoneTypesOff })
    const rows = ["food", null].map((typeId) => ({ day: 1, startTime: "09:00", typeId }))
    expect(calendarCount(trip, rows, cards)).toBe(3)
    expect(calendarCount(without("work"), rows, cards)).toBe(2)
    expect(phoneSeries(without("work"), cards)).toEqual([])
    expect(calendarCount(without("other", "none"), rows, cards)).toBe(2)
    expect(calendarCount(without("food", "work", "none"), rows, cards)).toBe(0)
    expect(calendarCountLine(0, true)).toContain("No ticked type")
    expect(calendarCountLine(0)).toContain("No activity has a start time yet")
  })

  it("counts a repeat cut in two once", () => {
    const { cards } = plan(halves())
    expect(calendarCount(trip, [{ day: 1, startTime: "09:00", typeId: null }], cards)).toBe(2)
    expect(calendarCount({ ...trip, repeatsOnPhone: false }, [{ day: 1, startTime: "09:00", typeId: null }], cards)).toBe(1)
  })
})
