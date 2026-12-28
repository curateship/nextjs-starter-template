import { describe, expect, it } from "vitest"

import { dayBar } from "@/lib/travel/day-bar"

const card = (startTime: string | null, durationMinutes: number | null, more: { nights?: number; done?: boolean; typeId?: string | null } = {}) => ({
  id: `${startTime}-${durationMinutes}`,
  day: 1,
  position: 0,
  startTime,
  durationMinutes,
  nights: null,
  done: false,
  typeId: "food",
  ...more,
})
/** 8:00 AM to 8:00 PM. */
const HOURS = { start: 480, end: 1200 }

describe("how full a day is (Travel features 3, part 8)", () => {
  it("adds up the timed cards: 9 to 11 and 1 to 5 is half of 12 hours", () => {
    expect(dayBar([card("09:00", 120), card("13:00", 240)], HOURS)).toMatchObject({ planned: 360, room: 720, free: 360 })
  })

  it("counts an overlap once, and says when there is one", () => {
    expect(dayBar([card("09:00", 120), card("10:00", 120), card("10:30", 30)], HOURS)).toMatchObject({ planned: 180, overlaps: true })
    expect(dayBar([card("09:00", 120), card("11:00", 120)], HOURS).overlaps).toBe(false)
  })

  it("leaves out untimed cards, cards with no length, and stays, and counts the first two", () => {
    expect(dayBar([card(null, 120), card("09:00", null), card(null, null), card("15:00", 60, { nights: 3 })], HOURS)).toMatchObject({
      // The one at 9:00 with no length holds an hour, as it does among the day's times.
      planned: 0, free: 660, byType: [], noLength: 2, noTime: 1,
    })
  })

  it("stops at midnight, unless the day's hours run past it or the card starts after it", () => {
    expect(dayBar([card("23:00", 180)], HOURS).planned).toBe(60)
    expect(dayBar([card("23:00", 180)], { start: 600, end: 1500 }).planned).toBe(120)
    expect(dayBar([card("24:30", 60)], HOURS).planned).toBe(60)
  })

  it("measures against the day's own hours, and counts time outside them (Travel features 9, part 84)", () => {
    const eight = { start: 540, end: 1020 }
    // 7:00 to 9:00 is before the day, and 9:00 to 4:00 PM leaves its last hour.
    expect(dayBar([card("07:00", 120), card("09:00", 420)], eight)).toMatchObject({ planned: 540, room: 480, free: 60 })
  })

  it("adds up each type, most first (part 85)", () => {
    const cards = [card("09:00", 60), card("10:00", 120, { typeId: "work" }), card("12:00", 30), card("13:00", 15, { typeId: null })]
    expect(dayBar(cards, HOURS).byType).toEqual([{ typeId: "work", minutes: 120 }, { typeId: "food", minutes: 90 }, { typeId: null, minutes: 15 }])
  })

  it("counts the Done cards' hours apart, an overlap with a card not done counted once in the plan", () => {
    const done = { done: true }
    expect(dayBar([card("09:00", 120, done), card("10:00", 120), card("14:00", 60)], HOURS)).toMatchObject({ planned: 240, done: 120 })
    expect(dayBar([card("09:00", 120)], HOURS)).toMatchObject({ planned: 120, done: 0 })
  })
})
