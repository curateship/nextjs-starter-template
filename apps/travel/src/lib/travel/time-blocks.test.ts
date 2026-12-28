import { describe, expect, it } from "vitest"

import { hoursOfTrip } from "@/lib/travel/day-times"
import { DEFAULT_TRIP_HOURS } from "@/lib/travel/rules"
import { pulledCard, timeBlocks } from "@/lib/travel/time-blocks"

const card = (id: string, startTime: string, durationMinutes: number | null = null) => ({
  id, day: 1, position: 0, startTime, durationMinutes, nights: null, dayPart: null,
})
const hours = (more = {}) => hoursOfTrip({ startDate: null, hours: { ...DEFAULT_TRIP_HOURS, from: "09:00", to: "17:00", ...more } }).on(1)
const blocks = (cards: ReturnType<typeof card>[], more = {}) => {
  const { lanes, lines, places } = timeBlocks(cards, hours(more))
  return { lanes, lines, places: Object.fromEntries([...places].map(([id, { lane, from, to }]) => [id, [lane, from, to]])) }
}

describe("cards as tall as their time (Tyler, 27 Dec 2026)", () => {
  it("is as many lines as the times it takes, an hour with no length", () => {
    expect(blocks([card("a", "12:00", 240)])).toEqual({ lanes: 1, lines: [8], places: { a: [0, 1, 2] } })
    expect(blocks([card("a", "12:00")]).lines).toEqual([2])
    expect(blocks([card("a", "12:00", 240)], { step: 15 }).lines).toEqual([16])
    expect(blocks([card("a", "12:00", 240)], { step: 60 }).lines).toEqual([4])
  })

  it("goes on past the day's hours, and stops at midnight", () => {
    expect(blocks([card("a", "15:00", 300)]).lines).toEqual([10])
    expect(blocks([card("a", "22:00", 480)]).lines).toEqual([4])
    expect(blocks([card("a", "22:00", 480)], { to: "02:00" }).lines).toEqual([8])
  })

  it("puts one at the same time beside it, where its own time is", () => {
    expect(blocks([card("a", "12:00", 240), card("b", "13:00", 60)])).toEqual({ lanes: 2, lines: [2, 2, 4], places: { a: [0, 1, 4], b: [1, 2, 3] } })
    // The third has the lane the second is done with.
    expect(blocks([card("a", "12:00", 240), card("b", "13:00", 60), card("c", "14:20", 40)])).toEqual({
      lanes: 2, lines: [2, 2, 2 / 3, 4 / 3, 2], places: { a: [0, 1, 6], b: [1, 2, 3], c: [1, 4, 5] },
    })
    expect(blocks([card("a", "12:00", 240), card("b", "13:00", 60), card("c", "13:00", 60)]).lanes).toBe(3)
  })
})

describe("a card's edges, pulled (Tyler, 27 Dec 2026)", () => {
  const NOON = { start: 12 * 60, end: 13 * 60 }
  const pull = (edge: "start" | "end", by: number, card = NOON, more = {}) => {
    const { start, end } = pulledCard(card, edge, by, hours(more))
    return [start / 60, end / 60]
  }

  it("ends or starts on another of the day's times, and stays put for less than half of one", () => {
    expect([pull("end", 90), pull("end", -30), pull("end", 14)]).toEqual([[12, 14.5], [12, 12.5], [12, 13]])
    expect([pull("start", -60), pull("start", 30), pull("start", -14)]).toEqual([[11, 13], [12.5, 13], [12, 13]])
    expect(pull("end", 40, NOON, { step: 60 })).toEqual([12, 14])
  })

  it("lands an odd time on the day's own", () => {
    const odd = { start: 16 * 60 + 20, end: 17 * 60 + 5 }
    expect(pulledCard(odd, "end", 20, hours())).toEqual({ ...odd, end: 17 * 60 + 30 })
    expect(pulledCard(odd, "start", -30, hours())).toEqual({ ...odd, start: 16 * 60 })
  })

  it("keeps 15 minutes, and stays inside the day", () => {
    expect([pull("end", -5000), pull("start", 5000)]).toEqual([[12, 12.5], [12.5, 13]])
    expect([pull("end", 5000), pull("start", -5000)]).toEqual([[12, 24], [0, 13]])
    expect(pull("end", 5000, NOON, { to: "02:00" })).toEqual([12, 26])
  })

  it("leaves an edge where it is with no time of the day to land on", () => {
    expect(pull("start", -60, { start: 0, end: 10 })).toEqual([0, 10 / 60])
    expect(pull("end", -60, { start: 23 * 60 + 50, end: 24 * 60 + 50 })).toEqual([(23 * 60 + 50) / 60, (24 * 60 + 50) / 60])
  })
})
