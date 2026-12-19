import { describe, expect, it } from "vitest"

import { hourBlocks, isBlock, movedBy, startAt, stretchedBy } from "@/lib/travel/day-hours"

const card = (id: string, startTime: string | null, durationMinutes: number | null = null, nights: number | null = null) => ({
  id, day: 1, position: 0, startTime, durationMinutes, nights,
})
const timed = (startTime: string, durationMinutes: number | null = null) => ({ ...card("a", startTime, durationMinutes), startTime })

describe("one day by the hour (Travel features 6, part 9)", () => {
  it("makes a card as tall as its length, an hour with none, and stops it at midnight", () => {
    const blocks = hourBlocks([card("tea", "09:00"), card("lunch", "12:30", 90), card("bar", "23:00", 180)])
    expect(blocks.get("tea")).toEqual({ start: 540, end: 600, lane: 0, lanes: 1 })
    expect(blocks.get("lunch")).toMatchObject({ start: 750, end: 840 })
    expect(blocks.get("bar")).toMatchObject({ start: 1380, end: 1440 })
  })

  it("leaves untimed cards and stays for the strip", () => {
    expect([card("a", null), card("b", "15:00", null, 2), card("c", "15:00")].map(isBlock)).toEqual([false, false, true])
    expect([...hourBlocks([card("a", null), card("b", "15:00", null, 2)]).keys()]).toEqual([])
  })

  it("puts overlapping cards side by side, and gives a free lane back", () => {
    const blocks = hourBlocks([card("long", "09:00", 180), card("one", "09:30", 60), card("two", "10:30", 60), card("after", "12:00", 60)])
    const lanes = (id: string) => [blocks.get(id)!.lane, blocks.get(id)!.lanes]
    expect(["long", "one", "two", "after"].map(lanes)).toEqual([[0, 2], [1, 2], [1, 2], [0, 1]])
  })

  it("moves a start in 15-minute steps, inside the day, and leaves the length alone", () => {
    expect(movedBy(timed("09:00", 60), 88)).toEqual({ startTime: "10:30" })
    expect(movedBy(timed("09:10"), 3)).toEqual({ startTime: "09:15" })
    expect(movedBy(timed("09:00"), -900)).toEqual({ startTime: "00:00" })
    expect(startAt(2000)).toEqual({ startTime: "23:45" })
  })

  it("stretches an end in the same steps, never under one step or past midnight", () => {
    expect(stretchedBy(timed("10:30"), 61)).toEqual({ startTime: "10:30", durationMinutes: 120 })
    expect(stretchedBy(timed("10:30", 60), -300)).toEqual({ startTime: "10:30", durationMinutes: 15 })
    expect(stretchedBy(timed("22:00", 60), 900)).toEqual({ startTime: "22:00", durationMinutes: 120 })
    // One already past midnight is stretched from the bottom of the day, where it is drawn.
    expect(stretchedBy(timed("23:00", 180), -15)).toEqual({ startTime: "23:00", durationMinutes: 45 })
  })
})
