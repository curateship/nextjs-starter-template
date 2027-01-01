import { describe, expect, it } from "vitest"

import {
  accountLine,
  addHistories,
  joinHistories,
  madePercent,
  worstStretchPercent,
  worthBefore,
  type AccountPoint,
} from "@/lib/copy-trade/account-history"
import {
  addTradesToDays,
  dayResults,
  figuresFor,
  OLDER,
  sizeDays,
  type CountingRules,
} from "@/lib/copy-trade/day-totals"
import type { FinishedTrade } from "@/lib/copy-trade/round-trips"
import { DEFAULT_TRADER_RULES } from "@/lib/copy-trade/rules"
import { styleKeys } from "@/lib/copy-trade/style-labels"
import {
  warningSigns,
  type TraderPosition,
  type WarningFacts,
} from "@/lib/copy-trade/warning-signs"

const HOUR = 3_600_000
const DAY = 24 * HOUR
const now = Date.parse("2026-12-31T17:00:00Z")

function trade(change: Partial<FinishedTrade> & { minutes?: number } = {}) {
  const closedAt = change.closedAt ?? now - DAY
  return {
    id: "t",
    marketId: "BTC",
    direction: "long",
    openedAt: closedAt - (change.minutes ?? 90) * 60_000,
    closedAt,
    entryPx: 1,
    exitPx: 1,
    usd: 1_000,
    pnl: 10,
    fees: 1,
    buys: 1,
    sells: 1,
    addedWhileLosing: false,
    liquidated: false,
    orders: null,
    ...change,
  } satisfies FinishedTrade & { minutes?: number }
}

const counting: CountingRules = { smallestUsd: 100, stocks: new Set(["xyz:TSLA", "xyz:SP500"]) }
const figures = (trades: FinishedTrade[], rules = counting) =>
  figuresFor(addTradesToDays([], trades, now), "90", now, rules)

describe("day totals", () => {
  it("moves a trade out of the 30 and 90 days as they pass, and keeps it in All", () => {
    const days = addTradesToDays(
      [],
      [
        trade(),
        trade({ closedAt: now - 40 * DAY, pnl: -4 }),
        trade({ closedAt: now - 300 * DAY, pnl: 7 }),
      ],
      now
    )
    expect(days[0].day).toBe(OLDER)
    const count = (period: "30" | "90" | "all", at = now) =>
      figuresFor(days, period, at, counting).trades
    expect([count("30"), count("90"), count("all")]).toEqual([1, 2, 3])
    // Nothing traded since, and 60 days on both windows have moved.
    expect(count("90", now + 60 * DAY)).toBe(1)
  })

  it("adds the next read's trades to the same day", () => {
    const first = addTradesToDays([], [trade({ pnl: 10 })], now)
    const both = addTradesToDays(first, [trade({ pnl: -30, usd: 3_000 })], now)
    expect(both).toHaveLength(1)
    expect(first[0].trades).toBe(1)
    expect(figuresFor(both, "90", now, counting)).toMatchObject({
      trades: 2,
      won: 1,
      pnl: -20,
      averageUsd: 2_000,
      bestTrade: 10,
      worstTrade: -30,
    })
  })

  it("does not count a trade that broke even as one that made money", () => {
    expect(figures([trade({ pnl: 0 })]).won).toBe(0)
  })
})

describe("average win and loss", () => {
  it("matches the trades added up by hand", () => {
    // Won 30 and 70. Lost 10 and 50, and one broke even.
    const mixed = figures([30, 70, -10, -50, 0].map((pnl) => trade({ pnl })))
    expect(mixed).toMatchObject({ trades: 5, won: 2, averageWin: 50, averageLoss: 20 })
  })

  it("has no average loss when nothing was lost", () => {
    expect(figures([trade({ pnl: 30 })]).averageLoss).toBeNull()
    expect(figures([trade({ pnl: 0 }), trade({ pnl: 0 })])).toMatchObject({ averageWin: 0, averageLoss: null })
    // Decimals that don't add up exactly are not a loss.
    expect(figures([trade({ pnl: 0.1 }), trade({ pnl: 0.2 }), trade({ pnl: 0 })]).averageLoss).toBeNull()
  })
})

describe("the smallest trade that counts", () => {
  const big = [trade({ pnl: 40 }), trade({ pnl: -20 })]
  const tiny = trade({ usd: 15, pnl: -3, fees: 2 })

  it("keeps a $15 trade in the money and out of everything else", () => {
    const without = figures(big)
    const withIt = figures([...big, tiny])
    expect(withIt).toMatchObject({ pnl: 17, fees: 4, everyTrade: 3, worstTrade: -20 })
    for (const key of ["trades", "won", "averageUsd", "averageWin", "averageLoss"] as const) {
      expect(withIt[key]).toBe(without[key])
    }
  })

  it("counts a trade of exactly the smallest size, and another setting from the same days", () => {
    const days = addTradesToDays([], [trade({ usd: 99.99 }), trade({ usd: 100 }), trade({ usd: 50_000 })], now)
    const at = (smallestUsd: number) => figuresFor(days, "90", now, { ...counting, smallestUsd }).trades
    expect([0, 50, 100, 250, 10_000].map(at)).toEqual([3, 3, 2, 1, 1])
  })

  it("keeps counting every trade of a day saved before sizes were, also once it is older", () => {
    const old = addTradesToDays([], [tiny, tiny, trade()], now).map(({ small: _, ...day }) => day)
    const mixed = addTradesToDays(old, [tiny, trade()], now)
    const trades = (days: typeof mixed, at: number) => figuresFor(days, "all", at, counting).trades
    expect(trades(mixed, now)).toBe(4)
    const later = now + 200 * DAY
    const older = addTradesToDays(mixed, [], later)
    expect(older.map((day) => day.day)).toEqual([OLDER])
    expect(trades(older, later)).toBe(4)
  })

  it("fills in the sizes of old days and moves no total of them", () => {
    const all = [tiny, trade(), trade({ closedAt: now - 300 * DAY, usd: 20 }), trade({ closedAt: now - 5 * DAY })]
    const full = addTradesToDays([], all, now)
    const old = full.map(({ small: _, ...day }) => day)
    expect(sizeDays(old, all, now)).toEqual(full)
    // Twice is the same as once.
    expect(sizeDays(sizeDays(old, all, now), all, now)).toEqual(full)
    // A day it has no total for is not one of its days, and a day can't hold more small trades than trades.
    const missing = trade({ closedAt: now - 9 * DAY, usd: 20 })
    expect(sizeDays(old, [...all, missing], now)).toEqual(full)
    expect(sizeDays(old, [...all, tiny, tiny], now)[2].small).toBeUndefined()
  })
})

describe("style labels", () => {
  const styles = (trades: FinishedTrade[]) =>
    styleKeys(figures(trades), DEFAULT_TRADER_RULES)

  it("splits hold time at 1 hour and 24 hours", () => {
    expect(styles([trade({ minutes: 59 })])[0]).toBe("minutes")
    expect(styles([trade({ minutes: 60 })])[0]).toBe("hours")
    expect(styles([trade({ minutes: 23 * 60 })])[0]).toBe("hours")
    expect(styles([trade({ minutes: 25 * 60 })])[0]).toBe("days")
  })

  it("calls a side mostly at 70 of 100", () => {
    const mix = (long: number) =>
      Array.from({ length: 10 }, (_, i) =>
        trade({ direction: i < long ? "long" : "short" })
      )
    expect(styles(mix(7))[1]).toBe("long")
    expect(styles(mix(6))[1]).toBe("both")
    expect(styles(mix(3))[1]).toBe("short")
  })

  it("says Trades stocks at 30 of 100, on stocks and indexes alone", () => {
    const mix = (stocks: number, marketId: string) =>
      Array.from({ length: 100 }, (_, i) => trade({ marketId: i < stocks ? marketId : "BTC", usd: i % 2 ? 5 : 500 }))
    expect(styles(mix(30, "xyz:TSLA"))).toContain("stocks")
    expect(styles(mix(30, "xyz:SP500"))).toContain("stocks")
    expect(styles(mix(29, "xyz:TSLA"))).not.toContain("stocks")
    expect(styles(mix(100, "xyz:GOLD"))).not.toContain("stocks")
    // Not being able to tell is not the same as none.
    expect(figures(mix(30, "xyz:TSLA"), { ...counting, stocks: null }).stockTrades).toBeNull()
  })

  it("counts the coins", () => {
    const coins = (count: number) =>
      Array.from({ length: count }, (_, i) => trade({ marketId: `C${i}` }))
    expect(styles(coins(1))[2]).toBe("one-coin")
    expect(styles(coins(5))[2]).toBe("few-coins")
    expect(styles(coins(6))[2]).toBe("many-coins")
    expect(styles([])).toEqual([])
  })
})

describe("warning signs", () => {
  const steady = Array.from({ length: 10 }, (_, i) =>
    trade({ marketId: `C${i}` })
  )
  const signs = (
    trades: FinishedTrade[],
    change: Partial<WarningFacts> = {}
  ) =>
    warningSigns({
      figures: figures(trades),
      firstDay: now - 400 * DAY,
      lastTradeAt: now - DAY,
      positions: [],
      youngUnderDays: 180,
      now,
      ...change,
    })
  const keys = (...args: Parameters<typeof signs>) =>
    signs(...args).map((sign) => sign.key)

  it("says nothing about a steady record", () => {
    expect(keys(steady)).toEqual([])
  })

  it("one trade made most of the money", () => {
    const [sign] = signs([...steady, trade({ marketId: "X", pnl: 400 })])
    expect(sign).toMatchObject({
      key: "one-trade",
      text: "$80 of every $100 came from one trade.",
    })
    expect(keys([...steady, trade({ marketId: "X", pnl: 100 })])).toEqual([])
  })

  it("adds to losing trades from 30 of 100", () => {
    const adds = (count: number) =>
      steady.map((one, i) => ({ ...one, addedWhileLosing: i < count }))
    expect(keys(adds(2))).toEqual([])
    expect(keys(adds(3))).toEqual(["adds-to-losers"])
  })

  it("one loss ate many wins, past ten average wins", () => {
    const loss = (pnl: number) => [...steady, trade({ marketId: "X", pnl })]
    expect(keys(loss(-100))).toEqual([])
    expect(keys(loss(-101))).toEqual(["one-loss"])
  })

  it("mostly one coin from 80 of every 100 dollars made", () => {
    const coin = (pnl: number) => [
      ...Array.from({ length: 8 }, () => trade({ marketId: "BTC", pnl: pnl / 8 })),
      trade({ marketId: "ETH", pnl: 100 - pnl }),
    ]
    expect(keys(coin(79))).toEqual([])
    expect(keys(coin(80))).toEqual(["one-coin"])
  })

  it("young, quiet, near liquidation and high leverage", () => {
    const held: TraderPosition = {
      marketId: "SOL",
      direction: "long",
      leverage: 20,
      usd: 100,
      percent: 1,
      liquidationPercent: 10,
    }
    expect(keys(steady, { firstDay: now - 179 * DAY })).toEqual(["young"])
    expect(keys(steady, { lastTradeAt: now - 14 * DAY })).toEqual(["quiet"])
    expect(keys(steady, { positions: [held] })).toEqual([
      "liquidation:SOL",
      "leverage:SOL",
    ])
    expect(
      keys(steady, {
        positions: [{ ...held, leverage: 19, liquidationPercent: 10.1 }],
      })
    ).toEqual([])
  })
})

describe("account history", () => {
  const points = (...rows: [day: number, value: number, made: number][]) =>
    rows.map(([day, value, made]): AccountPoint => ({
      at: now - day * DAY,
      value,
      made,
    }))

  it("measures percent by the most money put in, as Hyperliquid does", () => {
    // $1,000 made $100, then $4,000 more was paid in and made $400.
    const history = points([10, 1_000, 0], [5, 1_100, 100], [4, 5_100, 100], [0, 5_500, 500])
    expect(madePercent(history, "30", now)).toBeCloseTo(10)
  })

  it("is not bent by money paid in or taken out", () => {
    const history = points([10, 1_000, 0], [5, 100, 0], [0, 1_000, 0])
    expect(madePercent(history, "30", now)).toBe(0)
    expect(worstStretchPercent(history, "30", now)).toBe(0)
  })

  it("finds the biggest fall from a high to the low after it", () => {
    const history = points([9, 1_000, 0], [7, 2_000, 1_000], [5, 1_500, 500], [2, 3_000, 2_000], [0, 2_700, 1_700])
    expect(worstStretchPercent(history, "30", now)).toBeCloseTo(25)
  })

  it("draws the percent made, ending on the one the table shows, with the worst stretch in it", () => {
    const history = points([80, 1_000, 0], [20, 2_000, 1_000], [5, 1_500, 500], [2, 3_000, 2_000], [0, 2_700, 1_700])
    const own = madePercent(history, "90", now)
    const line = accountLine(history, "90", now, own)
    expect(line?.points.map((point) => point.percent)).toEqual([0, 100, 50, 200, 170])
    expect(line?.worst).toMatchObject({ from: now - 20 * DAY, to: now - 5 * DAY })
    expect(line?.worst?.percent).toBeCloseTo(25)
    // The last two points that stand further apart than four days.
    expect(line?.roughUntil).toBe(now - 5 * DAY)
    // Hyperliquid's own percent is over a slightly different sum, and the line ends on it.
    expect(accountLine(history, "90", now, 160)?.points.at(-1)?.percent).toBeCloseTo(160)
    // One that says lost where the line says made can't be scaled to.
    expect(accountLine(history, "90", now, -3)?.points.at(-1)?.percent).toBeCloseTo(170)
  })

  it("draws nothing without a history, and no stretch where the account never fell", () => {
    expect(accountLine([], "90", now, null)).toBeNull()
    expect(accountLine(points([3, 1_000, 0]), "90", now, 5)).toBeNull()
    expect(accountLine(points([2, 1_000, 0], [1, 1_100, 100]), "90", now, 10)).toMatchObject({ worst: null, roughUntil: null })
  })

  it("joins the month's line onto the end of the long one", () => {
    const joined = joinHistories(
      points([200, 100, 0], [60, 300, 200], [10, 350, 250], [0, 400, 300]),
      points([30, 320, 0], [0, 400, 80])
    )
    expect(joined.map((point) => point.made)).toEqual([0, 200, 220, 300])
  })

  it("adds linked wallets together, each held level between its points", () => {
    expect(
      addHistories([points([3, 100, 0], [1, 110, 10]), points([2, 50, 5])])
    ).toEqual(points([3, 100, 0], [2, 150, 5], [1, 160, 15]))
  })

  it("says what the account was worth just before a moment", () => {
    const history = points([4, 100, 0], [2, 110, 10])
    expect(worthBefore(history, now - 4 * DAY)).toBeNull()
    expect(worthBefore(history, now - 3 * DAY)).toBe(100)
    expect(worthBefore(history, now)).toBe(110)
  })
})

it("saves whole days only, each measured on what the account held that morning", () => {
  const history = [
    { at: now - 9 * DAY, value: 2_000, made: 0 },
    { at: now - HOUR, value: 2_050, made: 50 },
  ]
  const days = addTradesToDays(
    [],
    [trade({ pnl: 40 }), trade({ pnl: -20 }), trade({ closedAt: now })],
    now
  )
  expect(dayResults(days, history, now)).toEqual([
    { day: "2026-12-30", pnl: 20, percent: 1, trades: 2, won: 1 },
  ])
})
