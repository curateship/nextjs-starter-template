import { describe, expect, it } from "vitest"

import { compareByRating, ratingOf, ratingParts, type RatingFacts } from "@/lib/copy-trade/rating"
import { DEFAULT_TRADER_RULES, ratingWeightsProblem, readTraderRules } from "@/lib/copy-trade/rules"

const rules = DEFAULT_TRADER_RULES
/** 700 of 1,000 won, as much won as lost each time, and a year old. */
const many: RatingFacts = { trades: 1_000, won: 700, averageWin: 50, averageLoss: 50, ageDays: 365 }
const few: RatingFacts = { trades: 20, won: 20, averageWin: 50, averageLoss: null, ageDays: 365 }

describe("the Rating", () => {
  it("gives the two worked examples 73 and 56", () => {
    expect(ratingParts(many, rules).map((part) => part.points)).toEqual([28, 30, 10, 5])
    expect(ratingOf(many, rules)).toBe(73)
    expect(ratingParts(few, rules).map((part) => Number(part.points.toFixed(1)))).toEqual([40, 0.6, 10, 5])
    expect(ratingOf(few, rules)).toBe(56)
  })

  it("stops each part at its full marks", () => {
    expect(ratingOf({ trades: 9_000, won: 9_000, averageWin: 900, averageLoss: 1, ageDays: 9_000 }, rules)).toBe(100)
  })

  it("has none without a finished trade, and no points for an age nobody knows", () => {
    expect(ratingOf({ ...many, trades: 0, won: 0 }, rules)).toBeNull()
    expect(ratingOf({ ...many, ageDays: null }, rules)).toBe(68)
  })

  it("follows the weights", () => {
    const winRateOnly = { ...rules, ratingWinRate: 100, ratingTrades: 0, ratingWinLoss: 0, ratingAge: 0 }
    expect([ratingOf(many, winRateOnly), ratingOf(few, winRateOnly)]).toEqual([70, 100])
  })

  it("orders by what is on screen, then the win rate, then the trades", () => {
    const row = (address: string, rating: number | null, won: number, trades: number) => ({ address, rating, won, trades })
    const rows = [row("d", null, 0, 0), row("c", 70, 50, 100), row("b", 70, 120, 200), row("a", 70, 60, 100), row("e", 71, 1, 100)]
    expect(rows.sort(compareByRating).map((one) => one.address)).toEqual(["e", "b", "a", "c", "d"])
  })
})

describe("the weights", () => {
  it("have to make 100", () => {
    expect(ratingWeightsProblem(rules)).toBeNull()
    expect(ratingWeightsProblem({ ...rules, ratingAge: 5 })).toContain("add up to 95")
  })

  it("all start again when the saved ones don't, and leave the other numbers", () => {
    const read = readTraderRules({ ratingWinRate: 50, ratingTrades: "x", tradesNeeded: 50, smallestTradeUsd: 37 })
    expect(read).toEqual({ ...rules, tradesNeeded: 50 })
    expect(readTraderRules({ ratingWinRate: 50, ratingTrades: 20 })).toMatchObject({ ratingWinRate: 50, ratingTrades: 20 })
  })
})
