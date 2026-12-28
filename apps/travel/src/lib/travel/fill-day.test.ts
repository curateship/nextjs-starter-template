import { describe, expect, it } from "vitest"

import { daysToFill, firstTicked, fitDayPlan, fitIntoWindows, freeWindows, windowText } from "@/lib/travel/fill-day"
import { roomFrom } from "@/lib/travel/day-times"

const HOURS = { start: 480, end: 1200 }
const idea = (startTime: string | null, durationMinutes: number | null) => ({ title: startTime ?? "none", startTime, durationMinutes })

describe("a day's free time for AI (Travel features 9, part 151)", () => {
  it("is the gaps of 45 minutes or more in the day's own hours", () => {
    expect(freeWindows([], HOURS)).toEqual([HOURS])
    // 9:00 for 2 hours, 13:00 with no length (taken as an hour), 19:00 for 30 minutes.
    const cards = [idea("09:00", 120), idea("13:00", null), idea("19:00", 30), idea(null, 60)]
    expect(freeWindows(cards, HOURS)).toEqual([
      { start: 480, end: 540 },
      { start: 660, end: 780 },
      { start: 840, end: 1140 },
    ])
    // 8:20 to 9:00 is 40 minutes, too short, and the rest of the day is taken.
    expect(freeWindows([idea("07:00", 80), idea("09:00", 800)], HOURS)).toEqual([])
    expect(freeWindows([idea("20:00", 60)], { start: 1080, end: 1560 })).toEqual([{ start: 1080, end: 1200 }, { start: 1260, end: 1560 }])
  })

  it("says a night's end the way the AI reads it", () => {
    expect(windowText({ start: 1080, end: 1560 })).toBe("18:00 to 02:00 the next day")
    expect(windowText({ start: 1080, end: 1440 })).toBe("18:00 to 24:00")
  })

  it("keeps ideas inside a gap, cuts one running past it, and never lets two overlap", () => {
    const windows = [{ start: 660, end: 780 }]
    expect(fitIntoWindows([idea("12:30", 60), idea("11:00", 60), idea("11:30", 30), idea("09:00", 60), idea(null, 60)], windows)).toEqual([
      idea("11:00", 60),
      idea("12:30", 60),
    ].map((each, index) => (index ? { ...each, durationMinutes: 30 } : each)))
    // 12:50 would leave 10 minutes: dropped. A short idea that fits whole is kept.
    expect(fitIntoWindows([idea("12:50", 60)], windows)).toEqual([])
    expect(fitIntoWindows([idea("12:40", 20)], windows)).toEqual([idea("12:40", 20)])
  })

  it("keeps a drafted day's own order, and the ideas with no time or no length", () => {
    const windows = [{ start: 540, end: 720 }]
    const ideas = [idea(null, null), idea("11:00", 90), idea("09:00", 60), idea("10:30", null), idea("15:00", null)]
    expect(fitDayPlan(ideas, windows)).toEqual([ideas[0], { ...ideas[1], durationMinutes: 60 }, ideas[2], ideas[3]])
  })
})

describe("the days AI can plan (part 155)", () => {
  const trip = { days: 3, dayStart: "08:00", dayEnd: "20:00", timeStep: 30, dayInfo: [] } as unknown as Parameters<typeof daysToFill>[0]
  const card = (day: number | null, startTime: string, durationMinutes: number) => ({ day, startTime, durationMinutes })
  const repeats = { on: (day: number) => (day === 2 ? [{ ...card(2, "13:00", 60), repeat: { bookOver: false } }] : []) } as never

  it("counts a day with only repeats as empty, and one with no free time as full", () => {
    const days = daysToFill(trip, [card(1, "08:00", 720), card(null, "09:00", 60)], repeats)
    expect(days.map(({ day, planned, windows }) => [day, planned, windows.length])).toEqual([[1, true, 0], [2, false, 2], [3, false, 1]])
  })

  it("ticks the next 14 from today, or from Day 1 when the trip isn't on", () => {
    const many = Array.from({ length: 30 }, (_, index) => index + 1)
    expect(firstTicked(many, null)).toEqual(many.slice(0, 14))
    expect(firstTicked(many, 10)).toEqual(many.slice(9, 23))
    expect(firstTicked(many, 28)).toEqual([28, 29, 30])
  })
})

describe("what is free from a time on (part 152)", () => {
  it("runs to the next thing, to the end of the hours, or to midnight after them", () => {
    expect(roomFrom(600, [{ start: 660, end: 720 }], HOURS)).toEqual({ start: 600, end: 660 })
    expect(roomFrom(720, [{ start: 660, end: 720 }], HOURS)).toEqual({ start: 720, end: 1200 })
    expect(roomFrom(1260, [], HOURS)).toEqual({ start: 1260, end: 1440 })
    expect(roomFrom(690, [{ start: 660, end: 720 }], HOURS)).toBeNull()
    expect(roomFrom(650, [{ start: 660, end: 720 }], HOURS)).toBeNull()
  })
})
