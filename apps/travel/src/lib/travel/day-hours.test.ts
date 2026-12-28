import { describe, expect, it } from "vitest"

import { drawnHours, hourBlocks, isBlock, movedBy, startAt, stretchedBy } from "@/lib/travel/day-hours"

const card = (id: string, startTime: string | null, durationMinutes: number | null = null, nights: number | null = null) => ({
  id, day: 1, position: 0, startTime, durationMinutes, nights,
})
const WHOLE = { start: 0, end: 1440 }
const timed = (startTime: string, durationMinutes: number | null = null) => ({ ...card("a", startTime, durationMinutes), startTime })

describe("one day by the hour (Travel features 6, part 9)", () => {
  it("makes a card as tall as its length, an hour with none, and stops it at midnight", () => {
    const blocks = hourBlocks([card("tea", "09:00"), card("lunch", "12:30", 90), card("bar", "23:00", 180)], WHOLE)
    expect(blocks.get("tea")).toEqual({ start: 540, end: 600, lane: 0, lanes: 1 })
    expect(blocks.get("lunch")).toMatchObject({ start: 750, end: 840 })
    expect(blocks.get("bar")).toMatchObject({ start: 1380, end: 1440 })
  })

  it("leaves untimed cards and stays for the strip", () => {
    expect([card("a", null), card("b", "15:00", null, 2), card("c", "15:00")].map(isBlock)).toEqual([false, false, true])
    expect([...hourBlocks([card("a", null), card("b", "15:00", null, 2)], WHOLE).keys()]).toEqual([])
  })

  it("puts overlapping cards side by side, and gives a free lane back", () => {
    const blocks = hourBlocks([card("long", "09:00", 180), card("one", "09:30", 60), card("two", "10:30", 60), card("after", "12:00", 60)], WHOLE)
    const lanes = (id: string) => [blocks.get(id)!.lane, blocks.get(id)!.lanes]
    expect(["long", "one", "two", "after"].map(lanes)).toEqual([[0, 2], [1, 2], [1, 2], [0, 1]])
  })

  it("moves a start in 15-minute steps, inside the day, and leaves the length alone", () => {
    expect(movedBy(timed("09:00", 60), 88, WHOLE)).toEqual({ startTime: "10:30" })
    expect(movedBy(timed("09:10"), 3, WHOLE)).toEqual({ startTime: "09:15" })
    expect(movedBy(timed("09:00"), -900, WHOLE)).toEqual({ startTime: "00:00" })
    expect(startAt(2000, WHOLE)).toEqual({ startTime: "23:45" })
  })

  it("stretches an end in the same steps, never under one step or past midnight", () => {
    expect(stretchedBy(timed("10:30"), 61, WHOLE)).toEqual({ startTime: "10:30", durationMinutes: 120 })
    expect(stretchedBy(timed("10:30", 60), -300, WHOLE)).toEqual({ startTime: "10:30", durationMinutes: 15 })
    expect(stretchedBy(timed("22:00", 60), 900, WHOLE)).toEqual({ startTime: "22:00", durationMinutes: 120 })
    // One already past midnight is stretched from the bottom of the day, where it is drawn.
    expect(stretchedBy(timed("23:00", 180), -15, WHOLE)).toEqual({ startTime: "23:00", durationMinutes: 45 })
  })

  it("draws the day's hours, and more for a card outside them (Travel features 9, part 86)", () => {
    const hours = { start: 480, end: 1200 }
    expect(drawnHours([], hours)).toEqual(hours)
    expect(drawnHours([card("flight", "06:00", 60), card("show", "20:30", 100), card("hotel", "05:00", null, 2)], hours)).toEqual({ start: 360, end: 1380 })
    // A day that starts at half past begins on the hour before.
    expect(drawnHours([], { start: 510, end: 1170 })).toEqual({ start: 480, end: 1200 })
  })

  it("cuts a card off at midnight, unless the day runs past it or the card starts after it", () => {
    const [bar, club] = [card("bar", "23:00", 180), card("club", "24:30", 60)]
    expect(drawnHours([bar], { start: 480, end: 1200 }).end).toBe(1440)
    expect(drawnHours([bar], { start: 600, end: 1500 }).end).toBe(1500)
    expect(drawnHours([club], { start: 480, end: 1200 }).end).toBe(1560)
    expect(hourBlocks([club], { start: 480, end: 1560 }).get("club")).toMatchObject({ start: 1470, end: 1530 })
  })

  it("keeps a drag inside the hours drawn", () => {
    const drawn = { start: 480, end: 1200 }
    expect(movedBy(timed("09:00", 60), -300, drawn)).toEqual({ startTime: "08:00" })
    expect(movedBy(timed("18:00", 60), 300, drawn)).toEqual({ startTime: "19:45" })
    expect(stretchedBy(timed("18:00", 60), 300, drawn)).toEqual({ startTime: "18:00", durationMinutes: 120 })
  })
})
