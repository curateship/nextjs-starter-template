import { describe, expect, it } from "vitest"

import { dayInfoAfterSwap, daysShowing, placeSwap } from "@/lib/travel/trip-days"

type Card = Parameters<typeof placeSwap>[0][number]
const card = (id: string, day: number | null, position: number, patch: Partial<Card> = {}): Card => ({
  id, day, position, startTime: null, durationMinutes: null, dayPart: null, nights: null, builtin: "sight", ...patch,
})
/** Each day's cards in order, "day: ids", after a swap drawn over them. */
function after(cards: Card[], from: number, to: number) {
  const placed = placeSwap(cards, from, to)
  const moved = cards.map((each) => ({ ...each, ...placed.get(each.id) }))
  return [from, to].map((day) => moved.filter((each) => each.day === day).sort((a, b) => a.position - b.position).map((each) => each.id).join(" "))
}

describe("Swap with (Travel features 8, part 7)", () => {
  it("trades the days' cards, hotels and flights left where they are", () => {
    const cards = [card("hotel", 2, 0, { builtin: "hotel" }), card("museum", 2, 1), card("lunch", 2, 2), card("park", 5, 0), card("other", 3, 0), card("idea", null, 0)]
    expect(after(cards, 2, 5)).toEqual(["hotel park", "museum lunch"])
    expect([...placeSwap(cards, 2, 5).keys()].sort()).toEqual(["hotel", "lunch", "museum", "park"])
  })

  it("keeps a flight, and any card with nights set, and their place in the day", () => {
    const cards = [card("a", 1, 0), card("flight", 1, 1, { builtin: "flight" }), card("b", 1, 2), card("cabin", 2, 0, { nights: 2 }), card("c", 2, 1), card("d", 2, 2)]
    expect(after(cards, 1, 2)).toEqual(["c flight d", "cabin a b"])
    // The place is past the end of what came across, so it goes last.
    expect(after([card("a", 1, 0), card("b", 1, 1), card("flight", 1, 2, { builtin: "flight" }), card("c", 2, 0)], 1, 2)).toEqual(["c flight", "a b"])
  })

  it("trades with an empty day, and trades the descriptions", () => {
    expect(after([card("a", 1, 0)], 1, 2)).toEqual(["", "a"])
    expect(dayInfoAfterSwap([{ note: "One" }, { note: "Two" }, { note: "Three" }], 1, 3).map((day) => day.note)).toEqual(["Three", "Two", "One"])
  })
})

describe("Empty days (Travel features 8, part 8)", () => {
  const cards = [{ day: 3 }, { day: 21 }, { day: null }]

  it("leaves the days with a card, and today", () => {
    expect(daysShowing(30, cards, { hideEmpty: true, today: 12 })).toEqual([3, 12, 21])
    expect(daysShowing(30, [], { hideEmpty: true, today: null })).toEqual([])
    expect(daysShowing(30, cards, { hideEmpty: false, today: null })).toHaveLength(30)
  })

  it("starts at today with past days hidden, and shows every day before the trip and once it is over", () => {
    expect(daysShowing(5, [], { hideEmpty: false, hidePast: true, today: 4 })).toEqual([4, 5])
    expect(daysShowing(30, cards, { hideEmpty: true, hidePast: true, today: 12 })).toEqual([12, 21])
    expect(daysShowing(5, [], { hideEmpty: false, hidePast: true, today: 1 })).toHaveLength(5)
    expect(daysShowing(5, [], { hideEmpty: false, hidePast: true, today: null })).toHaveLength(5)
  })
})
