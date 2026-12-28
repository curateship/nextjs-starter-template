import { describe, expect, it } from "vitest"

import { fineOverlap, isFine, keepsTime, leftLine, lineUp, nextFreeAfter, overlapFixes, splitInTwo } from "@/lib/travel/move-times"
import { sortColumn } from "@/lib/travel/board"

/** Travel features 9, stage 4: where cards go when their times change. */

const at = (hour: number, minute = 0) => hour * 60 + minute
const span = (from: number, to: number) => ({ start: from, end: to })
const card = (id: string, startTime: string | null = null, durationMinutes: number | null = null, more: object = {}) => ({
  id, title: id, startTime, durationMinutes, nights: null as number | null, locked: false, overlapOk: null, ...more,
})
const DAY = { start: at(8), end: at(20), step: 30 as const, gap: 0 as const }

describe("cards dropped on a time (parts 49, 52 and 62)", () => {
  it("puts one exactly there, over whatever is on", () => {
    expect(lineUp([card("A", "13:00", 60)], at(10), [span(at(10), at(11))])).toEqual(new Map([["A", at(10)]]))
  })

  it("lines several up from there, an hour for one with no length, and skips what is on", () => {
    const cards = [card("A", "18:00", 90), card("B"), card("C", null, 30)]
    expect(lineUp(cards, at(10), [span(at(12), at(13))])).toEqual(new Map([["A", at(10)], ["B", at(13)], ["C", at(14)]]))
  })

  it("gives no time to one that would run past midnight, and still fits a shorter one", () => {
    const landed = lineUp([card("A", null, 60), card("Long", null, 120), card("B", null, 60)], at(22), [])
    expect(landed).toEqual(new Map([["A", at(22)], ["Long", null], ["B", at(23)]]))
    expect(leftLine([card("A"), card("Long"), card("B")], landed)).toBe("No room before midnight for Long, so it has no time.")
  })

  it("leaves a locked card and a stay alone, goes round the locked one, and says which kept its time", () => {
    const locked = card("Show", "10:30", 60, { locked: true })
    const stay = card("Hotel", "15:00", null, { nights: 3 })
    const cards = [card("A", null, 60), locked, stay, card("B", null, 60)]
    const landed = lineUp(cards, at(10), [])
    expect(landed).toEqual(new Map([["A", at(11, 30)], ["B", at(12, 30)]]))
    expect(leftLine(cards, landed)).toBe("Show kept its time, because it is locked.")
    // A lock on a card with no time holds nothing.
    expect(keepsTime(card("A", null, null, { locked: true }))).toBe(false)
  })

  it("names several, and says nothing when all went where they were dropped", () => {
    const three = ["A", "B", "C"].map((id) => card(id, "09:00", 60, { locked: true }))
    expect(leftLine(three, new Map())).toBe("A, B and C kept their times, because they are locked.")
    expect(leftLine([card("A")], new Map([["A", 600]]))).toBeNull()
  })
})

describe("the ways out of an overlap (parts 59 to 61)", () => {
  it("moves the later one to the next time it fits, and ends the earlier one as it starts", () => {
    const [museum, lunch] = [span(at(12), at(14)), span(at(13, 30), at(14, 30))]
    expect(overlapFixes(museum, lunch, [span(at(14, 30), at(15))], DAY)).toEqual({ moveTo: at(15), endAt: at(13, 30) })
  })

  it("has no time to move to on a full day, and no end that would leave under 15 minutes", () => {
    const full = overlapFixes(span(at(18), at(20)), span(at(18, 10), at(19, 10)), [], DAY)
    expect(full).toEqual({ moveTo: null, endAt: null })
    expect(overlapFixes(span(at(18), at(20)), span(at(18, 15), at(19)), [], DAY).endAt).toBe(at(18, 15))
  })

  it("is fine only with the card and the times it was said of", () => {
    const [first, second] = [card("Museum", "12:00", 120), card("Lunch", "13:30", 60)]
    const fine = { ...second, overlapOk: fineOverlap(second, first) }
    expect(isFine(second, first)).toBe(false)
    expect(isFine(fine, first)).toBe(true)
    expect(isFine({ ...fine, durationMinutes: 90 }, first)).toBe(false)
    expect(isFine({ ...fine, startTime: "13:00" }, first)).toBe(false)
    expect(isFine(fine, { ...first, durationMinutes: 180 })).toBe(false)
    expect(isFine(fine, { ...first, id: "Walk" })).toBe(false)
    // A trip kept for no signal from before this has no such field.
    expect(isFine({ ...second, overlapOk: undefined as never }, first)).toBe(false)
  })
})

describe("Split in two and Duplicate (parts 66 and 67)", () => {
  it("splits around Lunch, or down the middle with nothing inside", () => {
    const museum = card("Museum", "11:00", 240)
    expect(splitInTwo(museum, [span(at(12), at(13)), span(at(16), at(17))])).toEqual({
      firstMinutes: 60, second: { startTime: "13:00", durationMinutes: 120 },
    })
    expect(splitInTwo(museum, [span(at(14), at(16))])).toEqual({ firstMinutes: 120, second: { startTime: "13:00", durationMinutes: 120 } })
    expect(splitInTwo(card("Walk", "09:00", 75), [])).toEqual({ firstMinutes: 40, second: { startTime: "09:40", durationMinutes: 35 } })
  })

  it("splits nothing under an hour, a card with no time or length, or a stay", () => {
    for (const each of [card("A", "09:00", 55), card("B", "09:00"), card("C", null, 120), card("D", "09:00", 120, { nights: 1 })]) {
      expect(splitInTwo(each, [])).toBeNull()
    }
  })

  it("finds the next time after a card that it fits in", () => {
    const tour = span(at(13), at(14, 30))
    expect(nextFreeAfter(tour, [tour, span(at(15), at(16))], DAY)).toBe(at(16))
    expect(nextFreeAfter(tour, [tour, span(at(15), at(19))], DAY)).toBeNull()
  })
})

it("sorts Ideas by its own order, whatever time one has (part 64)", () => {
  const idea = (id: string, position: number, startTime: string | null) => ({ ...card(id, startTime), day: null, position, dayPart: null })
  expect(sortColumn([idea("Show", 1, "20:00"), idea("Tea", 2, "09:00"), idea("Walk", 0, null)]).map((each) => each.id)).toEqual(["Walk", "Show", "Tea"])
})
