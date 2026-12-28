import { describe, expect, it } from "vitest"

import { cardsOfRow, dayRows, freeTimes, hoursOfTrip, pulledEdge, savedOrder, spanOfHours, takenSpan, type DayRow } from "@/lib/travel/day-times"
import { timeOfMinutes } from "@/lib/travel/day-hours"
import { DEFAULT_TRIP_HOURS, readTripHours, type DayPart } from "@/lib/travel/rules"

/** Travel features 9, parts 1 and 2: which half hours a day lists, and where its cards sit among them. */

const card = (id: string, startTime: string | null, durationMinutes: number | null = null, more: { nights?: number; dayPart?: DayPart } = {}) => ({
  id,
  day: 1,
  position: 0,
  startTime,
  durationMinutes,
  nights: null,
  dayPart: null,
  ...more,
})
const LUNCH = card("Lunch", "12:00", 60)
const VIDEO = card("Video", "13:00", 120)
const hours = (from: string, to: string, more = {}) => hoursOfTrip({ startDate: null, hours: { ...DEFAULT_TRIP_HOURS, from, to, ...more } }).on(1)
const EIGHT_TO_EIGHT = hours("08:00", "20:00")
const free = (cards: ReturnType<typeof card>[], day = EIGHT_TO_EIGHT) =>
  freeTimes(cards.flatMap((each) => takenSpan(each) ?? []), day).map((time) => timeOfMinutes(time))
const drawn = (rows: DayRow<{ id: string }>[]) =>
  rows.map((row) => {
    if (row.kind === "times") return `${timeOfMinutes(row.times[0])}-${timeOfMinutes(row.times.at(-1)!)}`
    return row.kind === "edge" ? row.edge : cardsOfRow(row).map((each) => each.id).join(" + ")
  })

describe("the free times of a day", () => {
  it("lists 24 half hours on an empty day, 8:00 AM to 7:30 PM", () => {
    const times = free([])
    expect([times.length, times[0], times.at(-1)]).toEqual([24, "08:00", "19:30"])
  })

  it("leaves out what a card covers, and needs 15 minutes before the next one", () => {
    expect(free([LUNCH, VIDEO])).toEqual([
      "08:00", "08:30", "09:00", "09:30", "10:00", "10:30", "11:00", "11:30",
      "15:00", "15:30", "16:00", "16:30", "17:00", "17:30", "18:00", "18:30", "19:00", "19:30",
    ])
    expect(free([card("a", "09:15", 60)], hours("09:00", "11:00"))).toEqual(["09:00", "10:30"])
    expect(free([card("a", "09:10", 50)], hours("09:00", "11:00"))).toEqual(["10:00", "10:30"])
  })

  it("counts a card with no length as an hour, and a stay or a card with no time as nothing", () => {
    expect(free([card("a", "09:00")], hours("09:00", "11:00"))).toEqual(["10:00", "10:30"])
    expect(free([card("hotel", "09:00", null, { nights: 2 }), card("b", null, 60)], hours("09:00", "10:00"))).toEqual(["09:00", "09:30"])
  })

  it("follows the step between times and the time kept between activities", () => {
    expect(free([], hours("09:00", "11:00", { step: 60 }))).toEqual(["09:00", "10:00"])
    expect(free([], hours("08:00", "20:00", { step: 15 }))).toHaveLength(48)
    expect(free([VIDEO], hours("13:00", "17:00", { gap: 15 }))).toEqual(["15:30", "16:00", "16:30"])
  })

  it("reads 12:00 AM as midnight and any other end before the start as the next morning", () => {
    expect(spanOfHours({ from: "06:00", to: "00:00" })).toEqual({ start: 360, end: 1440 })
    expect(spanOfHours({ from: "00:00", to: "00:00" })).toEqual({ start: 0, end: 1440 })
    expect(spanOfHours({ from: "10:00", to: "01:00" })).toEqual({ start: 600, end: 1500 })
    expect(freeTimes([], hours("23:00", "01:00"))).toEqual([1380, 1410, 1440, 1470])
  })
})

describe("the order of a day that lists its times", () => {
  it("puts cards between the times, by the clock", () => {
    expect(drawn(dayRows([VIDEO, LUNCH], freeTimes([LUNCH, VIDEO].map((each) => takenSpan(each)!), EIGHT_TO_EIGHT)))).toEqual([
      "08:00-11:30", "Lunch", "Video", "15:00-19:30",
    ])
  })

  it("puts blocks that overlap on one row, in the part of the day the first starts in", () => {
    const cards = [card("Work", "11:00", 240), LUNCH, VIDEO, card("Tea", "15:00"), card("Later", null, null, { dayPart: "afternoon" }), card("Open", "11:30")]
    const rows = dayRows(cards, [16 * 60], { fills: (each) => each.id !== "Open" })
    expect(drawn(rows)).toEqual(["Work + Lunch + Video", "Open", "Later", "Tea", "16:00-16:00"])
    expect(rows.map((row) => row.part)).toEqual([0, 0, 1, 1, 1])
    expect(rows.map((row) => row.kind)).toEqual(["blocks", "card", "card", "blocks", "times"])
  })

  it("puts cards with no time on top, and one set to a part of the day at the head of that part", () => {
    const cards = [card("Loose", null), card("Later", null, null, { dayPart: "afternoon" }), LUNCH]
    expect(drawn(dayRows(cards, freeTimes([takenSpan(LUNCH)!], EIGHT_TO_EIGHT)))).toEqual([
      "Loose", "08:00-11:30", "Later", "Lunch", "13:00-19:30",
    ])
  })

  it("still shows a card outside the hours, and keeps times after midnight at the foot", () => {
    expect(drawn(dayRows([card("Flight", "06:00", 60)], freeTimes([], EIGHT_TO_EIGHT)))).toEqual(["Flight", "08:00-19:30"])
    expect(drawn(dayRows([card("Late", "23:30", 30)], [1380, 1440]))).toEqual(["23:00-23:00", "Late", "24:00-24:00"])
  })

  it("saves a drop in the order the rest of Travel reads, keeping cards with no time as they were dropped", () => {
    expect(savedOrder([card("B", null), card("A", null), LUNCH, VIDEO], 1)).toEqual(["Lunch", "Video", "B", "A"])
  })
})

describe("a trip's hours", () => {
  it("falls back to 8:00 AM to 8:00 PM for a value that can't be read, or none", () => {
    for (const bad of [undefined, null, {}, { from: "8", to: "20:00", weekend: null, step: 30, gap: 0 }, { ...DEFAULT_TRIP_HOURS, step: 45 }]) {
      expect(readTripHours({ hours: bad })).toEqual(DEFAULT_TRIP_HOURS)
    }
    expect(readTripHours({ hours: { ...DEFAULT_TRIP_HOURS, from: "09:00" } }).from).toBe("09:00")
  })
})

describe("which hours a day has (stage 5)", () => {
  // Day 1 is Thursday 1 October 2026, so Days 3 and 4 are the weekend.
  const trip = (dayInfo: { note: string; hours?: { from: string; to: string } }[] = [], weekend: { from: string; to: string } | null = null) =>
    hoursOfTrip({ startDate: "2026-10-01", dayInfo, hours: { ...DEFAULT_TRIP_HOURS, weekend } })
  const span = ({ start, end }: { start: number; end: number }) => `${timeOfMinutes(start)}-${timeOfMinutes(end)}`

  it("takes a day's own, then the weekend's, then the trip's", () => {
    const own = { from: "06:00", to: "20:00" }
    const read = trip([{ note: "" }, { note: "", hours: own }, { note: "", hours: own }], { from: "10:00", to: "18:00" })
    expect([1, 2, 3, 4, 5].map((day) => span(read.on(day)))).toEqual(["08:00-20:00", "06:00-20:00", "06:00-20:00", "10:00-18:00", "08:00-20:00"])
    expect(span(read.on(null))).toBe("08:00-20:00")
  })

  it("has no weekend without dates, and says a day's own only while they differ from what it would have", () => {
    const weekend = { from: "10:00", to: "18:00" }
    expect(span(hoursOfTrip({ startDate: null, hours: { ...DEFAULT_TRIP_HOURS, weekend } }).on(3))).toBe("08:00-20:00")
    const read = trip([{ note: "", hours: { from: "08:00", to: "20:00" } }, { note: "" }, { note: "", hours: weekend }], weekend)
    expect([1, 2, 3, 4].map(read.own)).toEqual([null, null, null, null])
    expect(trip([{ note: "", hours: weekend }]).own(1)).toEqual(weekend)
  })

  it("lists every 15 or 60 minutes, and keeps time free around a card", () => {
    expect(free([], hours("00:00", "00:00", { step: 15 }))).toHaveLength(96)
    expect(free([], hours("08:00", "20:00", { step: 15 }))).toHaveLength(48)
    expect(free([], hours("08:30", "11:00", { step: 60 }))).toEqual(["08:30", "09:30", "10:30"])
    expect(free([card("a", "14:00", 60)], hours("14:00", "17:00", { gap: 15 }))[0]).toBe("15:30")
    expect(free([card("a", "15:00", 60)], hours("14:00", "17:00", { gap: 15 }))).toEqual(["14:00", "14:30", "16:30"])
  })

  it("goes past midnight to the night's own times, at the foot of the day", () => {
    const late = hours("22:00", "01:00")
    expect(free([], late)).toEqual(["22:00", "22:30", "23:00", "23:30", "24:00", "24:30"])
    expect(free([card("Bar", "24:00", 30)], late).at(-1)).toBe("24:30")
    const cards = [card("Bar", "24:30", 60), card("Flight", "00:30", 60), card("Show", "22:00", 60)]
    expect(drawn(dayRows(cards, [1380, 1410, 1440]))).toEqual(["Flight", "Show", "23:00-24:00", "Bar"])
  })

  it("pulls either end of the hours a time at a time, and leaves one time", () => {
    const day = hours("08:30", "20:00", { step: 60 })
    expect([pulledEdge(day, "start", -2), pulledEdge(day, "start", 1), pulledEdge(day, "end", 2), pulledEdge(day, "end", -1)]).toEqual([390, 570, 1320, 1140])
    // From 12:30 AM, on the same minutes of the hour, to its last time, and up to midnight.
    expect([pulledEdge(day, "start", -99), pulledEdge(day, "start", 99), pulledEdge(day, "end", 99), pulledEdge(day, "end", -99)]).toEqual([30, 1170, 1440, 570])
    // One that ends at 1:00 AM starts before midnight and lasts 24 hours at most, and its end goes no later than it was.
    const late = hours("22:00", "01:00")
    expect([pulledEdge(late, "start", -99), pulledEdge(late, "start", 99), pulledEdge(late, "end", 99)]).toEqual([60, 1410, 1500])
  })

  it("puts those lines at the ends of the hours, cards outside them beyond", () => {
    const cards = [card("Flight", "06:00", 60), card("Show", "20:00", 60), card("Walk", null)]
    expect(drawn(dayRows(cards, [480, 510], { edges: { start: 480, end: 1200 } }))).toEqual(["Walk", "Flight", "start", "08:00-08:30", "end", "Show"])
  })
})
