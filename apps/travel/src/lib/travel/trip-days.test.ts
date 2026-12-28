import { describe, expect, it } from "vitest"

import type { DayInfo } from "@/lib/travel/rules"
import {
  copyPlaces, dayInfoAfterMove, dayInfoAfterSwap, dayInfoInOrder, daysShowing, describeDays, descriptionRuns, movePlaces, orderAfterMove, placeSwap, readDayInfo, replacedBy,
  stretchDescription,
} from "@/lib/travel/trip-days"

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

describe("one description over several days (Travel features 9, parts 104 to 106)", () => {
  const notes = (info: readonly DayInfo[]) => info.map(({ note, shared }) => note + (shared ? "+" : ""))
  const plain = (...each: string[]): DayInfo[] => each.map((note) => ({ note }))
  /** "Visit" on Days 2 to 4 of 6. */
  const visit = stretchDescription(plain("", "Visit", "", "", "Museum", ""), 2, 4, "m")

  it("goes from the first day it is on to the last one picked, and back again", () => {
    expect(notes(visit)).toEqual(["", "Visit+", "Visit+", "Visit+", "Museum", ""])
    expect(notes(stretchDescription(visit, 3, 6, "x"))).toEqual(["", "Visit+", "Visit+", "Visit+", "Visit+", "Visit+"])
    expect(notes(stretchDescription(visit, 4, 3, "x"))).toEqual(["", "Visit+", "Visit+", "", "Museum", ""])
    // On one day there is nothing left to share.
    expect(notes(stretchDescription(visit, 4, 2, "x"))).toEqual(["", "Visit", "", "", "Museum", ""])
  })

  it("says which days would lose their own", () => {
    expect(replacedBy(visit, 2, 6)).toEqual([5])
    expect(replacedBy(visit, 2, 4)).toEqual([])
  })

  it("writes and clears it on every day, or clears it on one", () => {
    expect(notes(describeDays(visit, 3, "Mum"))).toEqual(["", "Mum+", "Mum+", "Mum+", "Museum", ""])
    expect(notes(describeDays(visit, 3, ""))).toEqual(["", "", "", "", "Museum", ""])
    expect(notes(describeDays(visit, 3, "", true))).toEqual(["", "Visit+", "", "Visit+", "Museum", ""])
  })

  it("leaves a day that is moved or swapped away with the words and no mark, and one moved inside it joined", () => {
    expect(notes(dayInfoAfterMove(visit, 3, 6))).toEqual(["", "Visit+", "Visit+", "Museum", "", "Visit"])
    expect(notes(dayInfoAfterMove(visit, 2, 4))).toEqual(["", "Visit+", "Visit+", "Visit+", "Museum", ""])
    expect(notes(dayInfoAfterSwap(visit, 3, 6))).toEqual(["", "Visit+", "", "Visit+", "Museum", "Visit"])
    // Two days shared: the one left behind is on its own too.
    expect(notes(dayInfoAfterMove(stretchDescription(plain("Visit", "", "", ""), 1, 2, "m"), 1, 4))).toEqual(["Visit", "", "", "Visit"])
  })

  it("keeps the day's hours, and reads a mark on one day as none", () => {
    const hours = { from: "06:00", to: "20:00" }
    expect(stretchDescription([{ note: "Visit" }, { note: "", hours }], 1, 2, "m")[1]).toEqual({ note: "Visit", hours, shared: "m" })
    expect(readDayInfo({ days: 1, dayInfo: [{ note: "Visit", shared: "m" }, { note: "Visit", shared: "m" }] })).toEqual([{ note: "Visit" }])
  })

  it("is one run on the Calendar, cut at the week's end, and a day's own is a run of its own", () => {
    expect(descriptionRuns(visit, 1, 7).map(({ from, to, note }) => [from, to, note])).toEqual([[2, 4, "Visit"], [5, 5, "Museum"]])
    expect(descriptionRuns(visit, -3, 3).map(({ from, to }) => [from, to])).toEqual([[2, 3]])
    expect(descriptionRuns(plain("Rest", "Rest"), 1, 7)).toHaveLength(2)
  })
})

describe("whole days that are ticked (Travel features 9, part 149)", () => {
  it("land after the day picked, in their own order", () => {
    expect(orderAfterMove(7, [5, 2], 6)).toEqual([1, 3, 4, 6, 2, 5, 7])
    expect(orderAfterMove(5, [3, 4], 0)).toEqual([3, 4, 1, 2, 5])
    expect(orderAfterMove(5, [1, 4], 5)).toEqual([2, 3, 5, 1, 4])
  })

  it("offer only the places that change something", () => {
    // After Day 1 is where Days 2 and 3 are.
    expect(movePlaces(5, [2, 3])).toEqual([0, 4, 5])
    // Days 2 and 4 aren't together yet, so after Day 1 and after Day 3 both bring them together.
    expect(movePlaces(5, [2, 4])).toEqual([0, 1, 3, 5])
    expect(movePlaces(3, [1, 2, 3])).toEqual([])
  })

  it("are copied to as many days in a row, and never onto themselves", () => {
    expect(copyPlaces(5, [2, 3])).toEqual([1, 3, 4])
    expect(copyPlaces(5, [2])).toEqual([1, 3, 4, 5])
    expect(copyPlaces(3, [1, 2, 3])).toEqual([])
  })

  it("keep a description they share, apart from the days left behind that had it too", () => {
    const info = stretchDescription([{ note: "Visit" }, { note: "" }, { note: "" }, { note: "" }, { note: "Museum" }], 1, 4, "m")
    const moved = dayInfoInOrder(info, orderAfterMove(5, [3, 4], 5), [3, 4], () => "own")
    expect(moved.map(({ note, shared }) => [note, shared])).toEqual([["Visit", "m"], ["Visit", "m"], ["Museum", undefined], ["Visit", "own"], ["Visit", "own"]])
    // All of them moved: it stays one description.
    expect(dayInfoInOrder(info, orderAfterMove(5, [1, 2, 3, 4], 5), [1, 2, 3, 4], () => "own").map((day) => day.shared)).toEqual([undefined, "m", "m", "m", "m"])
  })
})
