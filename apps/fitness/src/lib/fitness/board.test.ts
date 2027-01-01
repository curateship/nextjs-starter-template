import { describe, expect, it } from "vitest"

import { boardFilterWords, cardFits, readBoardFilters, withCardsAt, withDayAt, type Board } from "@/lib/fitness/board"

const muscles: Record<string, string[]> = { bench: ["chest"], fly: ["chest"], row: ["lats"], squat: ["quads"] }
const musclesOf = (id: string) => muscles[id] ?? []
const numbers = { sets: 3, reps: 8, repsMin: null, repsMax: null, weightKg: 40, restSeconds: 90 }
const card = (id: string, exerciseId: string, groupKey: string | null = null) => ({
  ...numbers, id, exerciseId, groupKey, position: 0, missStreak: 2, goodStreak: 0,
})
const board: Board = {
  week: [
    { id: "mon", name: "Push", weekday: 1, note: "", exercises: [card("a", "bench"), card("b", "fly"), card("c", "row")] },
    { id: "thu", name: "Pull", weekday: 4, note: "", exercises: [card("d", "row", "s"), card("e", "squat", "s")] },
  ],
  ideas: [{ ...numbers, id: "i", exerciseId: "fly" }],
}
const idsOn = (from: Board, weekday: number) => from.week.find((day) => day.weekday === weekday)?.exercises.map((row) => row.id)

describe("moving on the Board", () => {
  it("puts a card before another and keeps its streaks", () => {
    const next = withCardsAt(board, ["b"], { weekday: 1, beforeId: "a" }, musclesOf)
    expect(idsOn(next, 1)).toEqual(["b", "a", "c"])
    expect(next.week[0].exercises[0].missStreak).toBe(2)
  })

  it("keeps a day in body part order wherever the card is dropped", () => {
    expect(idsOn(withCardsAt(board, ["i"], { weekday: 1, beforeId: null }, musclesOf), 1)).toEqual(["a", "b", "i", "c"])
  })

  it("moves a superset whole", () => {
    const next = withCardsAt(board, ["e"], { weekday: 1, beforeId: null }, musclesOf)
    expect(idsOn(next, 4)).toEqual([])
    expect(idsOn(next, 1)).toHaveLength(5)
  })

  it("makes a rest day a workout named after the body part", () => {
    const next = withCardsAt(board, ["c"], { weekday: 3, beforeId: null }, musclesOf)
    expect(next.week.find((day) => day.weekday === 3)).toMatchObject({ name: "Back", exercises: [{ id: "c" }] })
  })

  it("moves into Ideas with the same numbers", () => {
    const next = withCardsAt(board, ["a"], { weekday: null, beforeId: "i" }, musclesOf)
    expect(next.ideas.map((idea) => idea.id)).toEqual(["a", "i"])
    expect(next.ideas[0]).toMatchObject(numbers)
  })

  it("swaps two days, and a day with a rest day", () => {
    expect(withDayAt(board, "mon", 4).week.map((day) => [day.id, day.weekday])).toEqual([["mon", 4], ["thu", 1]])
    expect(withDayAt(board, "mon", 2).week.map((day) => day.weekday)).toEqual([2, 4])
  })

  it("changes nothing when the move is already in", () => {
    const moved = withCardsAt(board, ["c"], { weekday: 4, beforeId: "d" }, musclesOf)
    expect(withCardsAt(moved, ["c"], { weekday: 4, beforeId: "d" }, musclesOf)).toEqual(moved)
    const swapped = withDayAt(board, "mon", 4)
    expect(withDayAt(swapped, "mon", 4)).toBe(swapped)
  })
})

describe("the Board's filters", () => {
  const bench = { name: "Bench press", muscles: ["chest"] }
  it("finds by words, body part and what is left", () => {
    expect(cardFits({ sets: 3, done: 0 }, bench, { find: "press ben" })).toBe(true)
    expect(cardFits({ sets: 3, done: 0 }, bench, { part: "legs" })).toBe(false)
    expect(cardFits({ sets: 3, done: 3 }, bench, { sets: "left" })).toBe(false)
    expect(cardFits({ sets: 3, done: 3 }, bench, { sets: "done" })).toBe(true)
    expect(cardFits({ sets: 3, done: null }, bench, { sets: "left" })).toBe(false)
  })
  it("drops what it doesn't know", () => {
    expect(readBoardFilters({ find: " ", part: "toString", sets: "half" })).toEqual({})
    expect(boardFilterWords(readBoardFilters({ find: "fly", part: "chest", sets: "left" }))).toBe('"fly" · Chest · Still to do')
  })
})
