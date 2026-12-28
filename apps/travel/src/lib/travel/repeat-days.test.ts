import { describe, expect, it } from "vitest"

import { factsOf, repeatOf, rowOf } from "@/lib/travel/repeat-test-support"
import { apartWords, dayPages, daysApart, markDays } from "@/lib/travel/repeat-days"
import { offSince, switchedOff, switchedOn } from "@/lib/travel/repeat-off"
import { repeatTotals } from "@/lib/travel/repeat-totals"
import { nthWords, perWeekWords } from "@/lib/travel/repeat-words"
import { planRepeats, ruleTime, type Repeat } from "@/lib/travel/repeats"
import { citiesOf, townOf } from "@/lib/travel/trip-cities"
import type { Place } from "@/lib/travel/rules"

/** Travel features 9, stage 7: what a repeat's days come to. */

const TRIP = { startDate: "2026-12-17", days: 20, timeZone: "UTC" }
const at = (date: string) => new Date(`${date}T12:00:00Z`)
const planOf = (one: Repeat, facts = factsOf()) => planRepeats([one], facts).get(one.id)!
const cardsOf = (one: Repeat, facts = factsOf()) => planOf(one, facts).runs.map((run) => ({ ...run, repeat: one, run }))

describe("booked over (part 129)", () => {
  it("gives way to a card in its hours, comes back when that is gone, and a bookable repeat gives way to a firm one", () => {
    const one = repeatOf({}, { bookOver: true })
    const taken = new Map([[3, [{ start: 840, end: 900 }]], [4, [{ start: 900, end: 960 }]]])
    expect(planOf(one, factsOf({ taken })).leftOut).toEqual([{ day: 3, slot: 0, why: "booked", rain: null }])
    expect(planOf(one).leftOut).toEqual([])
    const firm = repeatOf({ times: [{ slot: 0, startTime: "14:30", durationMinutes: 30 }], from: 5, to: 5 }, { id: "r2", seriesId: "s2" })
    expect(planRepeats([one, firm], factsOf()).get("r1")!.leftOut.map((out) => out.day)).toEqual([5])
  })

  it("keeps a day ticked Done", () => {
    const taken = new Map([[3, [{ start: 840, end: 900 }]]])
    expect(planOf(repeatOf({}, { bookOver: true, days: [rowOf(3, { done: true })] }), factsOf({ taken })).leftOut).toEqual([])
  })
})

describe("the days that differ (parts 121 and 122)", () => {
  const one = repeatOf(
    {},
    { days: [rowOf(2, { skip: "hand" }), rowOf(4, { ownTime: { startTime: "16:00", durationMinutes: 120 } }), rowOf(5, { ownTime: { startTime: "13:00", durationMinutes: 60 } }), rowOf(6, { done: true }), rowOf(9, { shown: true })] }
  )
  const facts = factsOf({ holidays: new Set([9, 10]) })
  const halves = [{ id: one.id, plan: planOf(one, facts) }]

  it("says each in words, first to last, and nothing about a day only ticked", () => {
    const apart = daysApart(halves, ({ day, slot }) => ruleTime(one.rule, day, slot, TRIP.startDate))
    expect(apart.map(apartWords)).toEqual(["Day 2 skipped", "Day 4 at 4:00 PM", "Day 5 for 1h", "Day 9 shown anyway", "Day 10 skipped, a public holiday"])
  })

  it("marks Done, changed, on and left out apart", () => {
    const marks = markDays(halves)
    expect([1, 2, 4, 6].map((day) => marks.get(day)!.mark)).toEqual(["on", "out", "changed", "done"])
  })

  it("is one line for a day off at both its times, and Done only once both are", () => {
    const twice = repeatOf(
      { times: [{ slot: 0, startTime: "09:00", durationMinutes: 30 }, { slot: 1, startTime: "21:00", durationMinutes: 30 }] },
      { days: [rowOf(3, { skip: "hand" }), rowOf(3, { slot: 1, skip: "hand" }), rowOf(5, { slot: 1, done: true })] }
    )
    const both = [{ id: twice.id, plan: planOf(twice) }]
    expect(daysApart(both, () => ({ startTime: null })).map((each) => [each.day, each.slots])).toEqual([[3, [0, 1]]])
    expect(markDays(both).get(5)!.mark).toBe("on")
    expect(repeatTotals(cardsOf(twice), TRIP, at("2026-12-17")).days).toEqual({ done: 0, all: 19 })
  })

  it("is a month a page from Monday, and rows of seven numbers for a trip with no dates", () => {
    const [december, january] = dayPages(TRIP)
    expect(december.title).toBe("Dec 2026")
    // 1 December 2026 is a Tuesday, and Day 1 is the 17th.
    expect(december.squares.slice(0, 2)).toEqual([null, { day: null, words: "1" }])
    expect(december.squares.find((square) => square?.day === 1)?.words).toBe("17")
    expect(january.squares.filter((square) => square?.day).map((square) => square!.day)).toEqual([16, 17, 18, 19, 20])
    expect(dayPages({ startDate: null, days: 30 }).map((page) => [page.title, page.squares.length])).toEqual([["Days 1 to 28", 28], ["Days 29 to 30", 2]])
  })
})

describe("what is Done (parts 116, 117 and 125 to 127)", () => {
  it("counts days and each day's own hours, and this week's", () => {
    const one = repeatOf({}, { days: [rowOf(5, { done: true }), rowOf(6, { done: true, ownTime: { startTime: "13:00", durationMinutes: 180 } })] })
    // Day 5 is Monday 21 December.
    expect(repeatTotals(cardsOf(one), TRIP, at("2026-12-22"))).toMatchObject({
      days: { done: 2, all: 20 },
      hours: { done: 300, all: 41 * 60 },
      week: { name: "this week", done: 300, all: 15 * 60 },
    })
  })

  it("has no hours for a repeat with no length", () => {
    const one = repeatOf({ times: [{ slot: 0, startTime: null, durationMinutes: null }] })
    expect(repeatTotals(cardsOf(one), TRIP)).toMatchObject({ hours: null, week: null })
  })

  it("has no hours for a week it isn't in", () => {
    const one = repeatOf({ from: 5, to: 6 })
    // Day 12 is Monday 28 December.
    expect(repeatTotals(cardsOf(one), TRIP, at("2026-12-29"))).toMatchObject({ hours: { done: 0, all: 240 }, week: null })
  })

  it("counts a week's own from Monday, naming the week before the trip has begun", () => {
    const one = repeatOf({ kind: "weekly", perWeek: 3 }, { days: [rowOf(5, { added: true }), rowOf(6, { added: true })] })
    const runs = cardsOf(one)
    expect(perWeekWords(one, runs, TRIP, at("2026-12-22"))).toBe("2 of 3 this week")
    expect(perWeekWords(one, runs, TRIP, at("2026-12-29"))).toBe("0 of 3 this week")
    expect(perWeekWords(one, [], TRIP, at("2026-11-01"))).toMatch(/^0 of 3 in the week of /)
    expect(perWeekWords(one, [], { ...TRIP, startDate: null }, at("2026-12-22"))).toBe("0 of 3 on Days 1 to 7")
  })

  it("numbers each day of one that stops after ten, and no other", () => {
    const [first] = cardsOf(repeatOf({ after: 10 }))
    expect(nthWords(first)).toBe("1 of 10")
    expect(nthWords(cardsOf(repeatOf())[0])).toBeNull()
  })
})

describe("the switch (part 119)", () => {
  it("keeps the days it was off when it is on again, and nothing of one turned off and on the same day", () => {
    const off = switchedOff([], 5)
    expect(offSince(off)).toBe(5)
    expect(switchedOff(off, 9)).toEqual(off)
    const on = switchedOn(off, 9)
    expect(on).toEqual([{ from: 5, to: 8 }])
    expect(offSince(on)).toBeNull()
    expect(planOf(repeatOf({}, { offDays: on })).leftOut.map((out) => out.day)).toEqual([5, 6, 7, 8])
    expect(switchedOn(switchedOff([], 5), 5)).toEqual([])
  })
})

describe("Only in (part 130)", () => {
  it("reads the town out of an address", () => {
    expect(townOf("1000 Fifth Ave, New York, NY 10028, United States")).toBe("New York")
    expect(townOf("290 Bremner Blvd, Toronto, ON M5V 3L9, Canada")).toBe("Toronto")
    expect(townOf("2 Chome-3-1 Asakusa, Taito City, Tokyo 111-0032, Japan")).toBe("Tokyo")
    expect(townOf("Av. Gustave Eiffel, 75007 Paris, France")).toBe("Paris")
  })

  it("has each place the days are spent in once, with its days", () => {
    const spot = (day: number, address: string, lat: number, lng: number) => ({
      id: `c${day}`, day, nights: null, position: 0, startTime: null, durationMinutes: null, dayPart: null, place: { name: "Somewhere", address, lat, lng } as Place,
    })
    const cities = citiesOf(4, [
      spot(1, "290 Bremner Blvd, Toronto, ON M5V 3L9, Canada", 43.64, -79.39),
      spot(3, "350 Rue Saint-Paul E, Montréal, QC H2Y 1H2, Canada", 45.51, -73.55),
    ])
    expect(cities.map(({ city, days }) => [city.name, days])).toEqual([["Toronto", [1]], ["Montréal", [3]]])
  })
})
