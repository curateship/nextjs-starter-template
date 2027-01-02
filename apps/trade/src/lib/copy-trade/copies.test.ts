import { describe, expect, it } from "vitest"

import {
  coinsOfCopy,
  copyDays,
  hadYouCopied,
  scoreCopy,
  tradesOnDay,
  type CopyFill,
  type HeldTrade,
  type PastTrade,
  type WalletFill,
} from "@/lib/copy-trade/copies"
import { COPY_RULES, type CopyRules } from "@/lib/copy-trade/rule-sets"
import { TAKER_FEE_RATE } from "@/lib/trade/paper"

let id = 0
const fill = (side: "buy" | "sell", px: number, sz: number, extra: Partial<CopyFill> = {}): CopyFill => {
  id += 1
  return { fillId: `f${id}`, marketId: "SOL", side, px, sz, at: id * 1_000, fee: 0, closedPnl: 0, traderAt: id * 1_000 - 2_000, traderPx: px, ...extra }
}

describe("which coins are the copy's", () => {
  /** "+2" and "-2" are the copy's fills, "+2h" the copier's by hand, a moment apart. */
  const fills = (words: string): WalletFill[] =>
    words.split(" ").map((word, at) => ({
      side: word[0] === "+" ? "buy" : "sell",
      sz: Number.parseFloat(word.slice(1)),
      at,
      byCopy: !word.endsWith("h"),
    }))
  it.each([
    ["+2", 2, 2],
    ["+2 -1", 1, 1],
    ["+2 +5h", 7, 2],
    // A sale by hand takes their own five first.
    ["+2 +5h -5h", 2, 2],
    ["+2 +5h -6h", 1, 1],
    // Closed by hand, and bought again for themselves.
    ["+2 -2h +7h", 7, 0],
    ["+2 -9h", -7, 0],
    ["-2 -5h", -7, 2],
    // The position is read before the fills, so it can still lack one.
    ["+2 +2", 2, 2],
    ["+7h", 7, 0],
    // The copy's own sale is done, and its fill is not written down yet.
    ["+2 +5h", 5, 0],
    ["+4 +5h", 7, 2],
    ["+0.7 -0.6 +5h", 5.1, 0.1],
  ])("%s holding %s leaves it %s", (words, szi, coins) => {
    expect(coinsOfCopy(fills(words), szi).coins).toBeCloseTo(coins, 9)
  })
  it.each([
    ["+2 +5h", 7, true],
    ["+0.7 -0.6 +5h", 5.1, true],
    ["+2 -9h", -7, true],
    ["+2 -2", 0, true],
    ["+2", 0, false],
    ["+5h", 7, false],
    ["+2 +5h", 5, false],
  ])("%s explains a position of %s: %s", (words, szi, settled) => {
    expect(coinsOfCopy(fills(words), szi).settled).toBe(settled)
  })
})

describe("a copy's score with trades it still holds", () => {
  const held = (extra: Partial<HeldTrade> = {}): HeldTrade => ({
    marketId: "SOL",
    openedAt: 0,
    coins: 2,
    now: { px: 90, openUsd: -22 },
    ...extra,
  })

  it("counts the open loss on both sides, at the price each got in at", () => {
    const fills = [fill("buy", 101, 2, { traderPx: 100, fee: 1 })]
    const score = scoreCopy(fills, 1_000, [held()])
    expect(score.madeUsd).toBe(-23)
    expect(score.made).toBeCloseTo(-2.3)
    // Their two coins are down $10 each, and carry the same $1 in fees.
    expect(score.trader).toBeCloseTo(-2.1)
    expect(score.trades[0]).toMatchObject({ closedAt: null, leftCopy: false })
    expect(score.trades[0].yours).toBeCloseTo((-23 / 202) * 100)
    expect(score.unpriced).toEqual([])
  })

  it("says which trade it leaves out when its price can't be read", () => {
    const score = scoreCopy([fill("buy", 100, 2), fill("sell", 110, 1)], 1_000, [held({ coins: 1, now: null })])
    expect(score.unpriced).toEqual(["SOL"])
    expect(score.madeUsd).toBe(10)
    expect(score.trades[0].yours).toBeNull()
    // Bought a moment ago, and not counted yet.
    expect(scoreCopy([fill("buy", 100, 2)], 1_000, [held({ coins: null, now: null })]).unpriced).toEqual(["SOL"])
  })

  it("leaves out a position you closed yourself, and starts a new trade after it", () => {
    const old = fill("buy", 100, 2)
    expect(scoreCopy([old], 1_000, [held({ coins: 0, now: { px: 1, openUsd: 0 } })])).toMatchObject({
      madeUsd: 0,
      unpriced: [],
      trades: [{ leftCopy: true, closedAt: null, yours: null }],
    })
    const again = fill("buy", 50, 2)
    const score = scoreCopy([old, again], 1_000, [
      held({ openedAt: again.at - 1, now: { px: 60, openUsd: 20 } }),
    ])
    expect(score.copied).toBe(2)
    expect(score.trades.map((trade) => [trade.leftCopy, trade.yours])).toEqual([
      [false, 20],
      [true, null],
    ])
    expect(score.trader).toBeCloseTo(2)
  })
})

describe("a copy's score", () => {
  it("counts a trade at both prices, and says how late and how much worse it was", () => {
    const score = scoreCopy(
      [fill("buy", 101, 2, { traderPx: 100, fee: 0.1 }), fill("sell", 109, 2, { traderPx: 110, fee: 0.1 })],
      1_000
    )
    // $16 less $0.20 of fees, of the $1,000 allowed at once. The trader's: $20.
    expect(score.made).toBeCloseTo(1.58, 6)
    expect(score.trader).toBeCloseTo(1.98, 6)
    expect(score).toMatchObject({ copied: 1, laterMs: 2_000 })
    expect(score.priceAway).toBeCloseTo((0.01 + 1 / 110) / 2, 9)
    expect(score.trades[0].yours).toBeCloseTo((15.8 / 202) * 100, 6)
    expect(score.trades[0].direction).toBe("long")
    // What the big window's chart draws.
    expect(score.trades[0]).toMatchObject({ entryPx: 101, exitPx: 109 })
    expect(score.trades[0].orders.map(({ side, px, traderPx }) => [side, px, traderPx])).toEqual([
      ["buy", 101, 100],
      ["sell", 109, 110],
    ])
  })

  it("counts a better price as a minus, on a short too", () => {
    const score = scoreCopy([fill("sell", 101, 1, { traderPx: 100 }), fill("buy", 90, 1)], 1_000)
    expect(score.priceAway).toBeLessThan(0)
    expect(score.trades[0].direction).toBe("short")
    expect(score.madeUsd).toBeCloseTo(11, 9)
  })

  it("keeps what is still held on top, with no result while its price can't be read", () => {
    const score = scoreCopy(
      [fill("buy", 100, 1), fill("buy", 50, 1, { marketId: "ETH" }), fill("sell", 55, 1, { marketId: "ETH" })],
      1_000,
      [{ marketId: "SOL", openedAt: 0, coins: 1, now: null }]
    )
    expect(score.trades.map((trade) => [trade.marketId, trade.closedAt !== null, trade.yours])).toEqual([
      ["SOL", false, null],
      ["ETH", true, 10],
    ])
    expect(score.trades[0]).toMatchObject({ entryPx: 100, exitPx: null })
  })

  it("does not measure speed on a close the trader never made", () => {
    const score = scoreCopy([fill("buy", 100, 1), fill("sell", 90, 1, { traderPx: null })], 1_000)
    expect(score.trader).toBeCloseTo(score.made, 9)
    expect(score.trades[0].laterMs).toBe(2_000)
  })
})

const choices: CopyRules = {
  ...COPY_RULES, dollarsPerTrade: 200, maxOpenUsd: 1_000, maxLeverage: 5, adds: "again",
}
const order = (side: "buy" | "sell", px: number, sz: number, at: number) => ({ orderId: `${at}`, side, px, sz, at })
const past = (marketId: string, orders: PastTrade["orders"], direction: "long" | "short" = "long"): PastTrade => ({
  marketId, direction, orders, closedAt: orders[orders.length - 1].at,
})

describe("what a copy banked each day", () => {
  // 11pm on 24 September in Toronto is the 25th in Greenwich.
  const late = Date.UTC(2026, 8, 25, 3)
  const hour = 3_600_000
  const bought = fill("buy", 100, 10, { at: late, fee: 1 })
  const half = fill("sell", 110, 5, { at: late + 2 * hour, fee: 1, closedPnl: 50 })
  const rest = fill("sell", 90, 5, { at: late + 26 * hour, fee: 1, closedPnl: -50 })
  const daysOf = (fills: CopyFill[]) => copyDays(fills, scoreCopy(fills, 1_000).trades, 1_000)

  it("counts a part sale and a fee on their own days, in percent of the most at once", () => {
    const days = daysOf([rest, bought, half])
    expect(days.map(({ day, trades }) => [day, trades])).toEqual([
      ["2026-09-24", 1],
      ["2026-09-25", 1],
      ["2026-09-26", 1],
    ])
    expect(days.map(({ made }) => Number(made.toFixed(4)))).toEqual([-0.1, 4.9, -5.1])
    // With nothing open, the days come to what the copy made.
    expect(days.reduce((sum, { made }) => sum + made, 0)).toBeCloseTo(scoreCopy([bought, half, rest], 1_000).made, 9)
  })

  it("has no days before the first finished trade", () => {
    expect(daysOf([bought, half])).toEqual([])
  })

  it("lists the trades that bought or sold on a day, as many as the day says", () => {
    const other = fill("buy", 1, 1, { marketId: "ETH", at: late + 3 * hour })
    const fills = [bought, half, rest, other]
    const { trades } = scoreCopy(fills, 1_000)
    for (const { day, trades: count } of daysOf(fills)) expect(tradesOnDay(trades, day)).toHaveLength(count)
    expect(tradesOnDay(trades, "2026-09-24").map((trade) => trade.marketId)).toEqual(["SOL"])
    expect(tradesOnDay(trades, "2026-09-27")).toEqual([])
  })
})

describe("if you had copied", () => {
  it("opens no more than the limit on one day, adds all the same, and starts again the next", () => {
    const noon = Date.UTC(2026, 8, 24, 16)
    const nextDay = noon + 86_400_000
    const trades = [
      past("A", [order("buy", 1, 100, noon), order("buy", 1, 100, noon + 5), order("sell", 1, 200, nextDay)]),
      past("B", [order("buy", 1, 100, noon + 1), order("sell", 1, 100, nextDay)]),
      past("C", [order("buy", 1, 100, nextDay), order("sell", 1, 100, nextDay + 1)]),
    ]
    expect(hadYouCopied(trades, { ...choices, tradesPerDay: 1 }, null)).toMatchObject({ copied: 2, skipped: 1 })
    expect(hadYouCopied(trades, { ...choices, tradesPerDay: null }, null)).toMatchObject({ copied: 3 })
  })

  it("never follows a small trade opened after the limit, also when it grows the next day", () => {
    const noon = Date.UTC(2026, 8, 24, 16)
    const nextDay = noon + 86_400_000
    const trades = [
      past("A", [order("buy", 1, 100, noon), order("sell", 1, 100, noon + 9)]),
      past("B", [order("buy", 1, 10, noon + 1), order("buy", 1, 100, nextDay), order("sell", 1, 110, nextDay + 1)]),
    ]
    const rules = { ...choices, minTraderUsd: 50 }
    expect(hadYouCopied(trades, { ...rules, tradesPerDay: 1 }, null).copied).toBe(1)
    expect(hadYouCopied(trades, { ...rules, tradesPerDay: 2 }, null).copied).toBe(2)
  })

  it("puts in the same dollars per trade and takes off Hyperliquid's fee", () => {
    const result = hadYouCopied([past("SOL", [order("buy", 100, 50, 1), order("sell", 110, 50, 2)])], choices, null)
    expect(result.madeUsd).toBeCloseTo(20 - (200 + 220) * TAKER_FEE_RATE, 9)
    expect(result).toMatchObject({ copied: 1, skipped: 0, maxOpenUsd: 1_000 })
    expect(result.made).toBeCloseTo(result.madeUsd / 10, 9)
  })

  it("adds with the trader and sells the same share they sell", () => {
    const { madeUsd } = hadYouCopied(
      [past("SOL", [order("buy", 100, 10, 1), order("buy", 100, 10, 2), order("sell", 110, 10, 3), order("sell", 120, 10, 4)])],
      choices,
      null
    )
    // $400 in, half out up 10% and half up 20%.
    expect(madeUsd).toBeCloseTo(20 + 40 - (400 + 220 + 240) * TAKER_FEE_RATE, 9)
  })

  it("buys once and sells their share of it, when it stays the same on an add", () => {
    const trade = past("SOL", [order("buy", 100, 10, 1), order("buy", 100, 10, 2), order("sell", 110, 10, 3), order("sell", 120, 10, 4)])
    const { madeUsd } = hadYouCopied([trade], { ...choices, adds: "same" }, null)
    // $200 in, half out up 10% and half up 20%.
    expect(madeUsd).toBeCloseTo(10 + 20 - (200 + 110 + 120) * TAKER_FEE_RATE, 9)
    const kept = hadYouCopied([trade], { ...choices, adds: "same", partSales: "keep" }, null)
    expect(kept.madeUsd).toBeCloseTo(40 - (200 + 240) * TAKER_FEE_RATE, 9)
  })

  it("skips a trade past the most allowed at once, and counts it", () => {
    const five = ["A", "B", "C", "D", "E", "F"].map((coin, at) =>
      past(coin, [order("buy", 1, 100, at + 1), order("sell", 1, 100, at + 100)])
    )
    expect(hadYouCopied(five, choices, null)).toMatchObject({ copied: 5, skipped: 1 })
  })

  it("follows the choices, on a market another group hosts too", () => {
    const trades = [
      past("SOL", [order("sell", 100, 1, 1), order("buy", 90, 1, 2)], "short"),
      past("xyz:SILVER", [order("buy", 1, 100, 3), order("sell", 2, 100, 4)]),
      past("ETH", [order("buy", 10, 1, 5), order("sell", 20, 1, 6)]),
    ]
    expect(hadYouCopied(trades, { ...choices, side: "long" }, null)).toMatchObject({ copied: 2, skipped: 1 })
    expect(hadYouCopied(trades, { ...choices, minTraderUsd: 50 }, null)).toMatchObject({ copied: 2, skipped: 1 })
    expect(hadYouCopied(trades, { ...choices, coinsOut: ["xyz:SILVER"] }, null)).toMatchObject({ copied: 2, skipped: 1 })
  })

  it("makes less once a worse price is measured", () => {
    const trades = [past("SOL", [order("buy", 100, 1, 1), order("sell", 110, 1, 2)])]
    expect(hadYouCopied(trades, choices, 0.002).madeUsd).toBeLessThan(hadYouCopied(trades, choices, null).madeUsd)
  })
})
