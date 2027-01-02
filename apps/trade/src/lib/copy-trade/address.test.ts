import { describe, expect, it } from "vitest"

import { copyHref, readCopyTradeSearch, readCopyTradeSections, traderHref } from "@/lib/copy-trade/copy-trade-search"
import { describeTraderFilters, keptTraderFilters, matchesTraderFilters, readTraderFilters, traderListOf } from "@/lib/copy-trade/filters"
import { DEFAULT_TRADER_RULES } from "@/lib/copy-trade/rules"
import { sortTraders, winLossText } from "@/lib/copy-trade/sort-traders"
import { tradeInterval, tradeView, tradeWindow } from "@/lib/copy-trade/trade-window"
import type { TraderRow } from "@/lib/copy-trade/trader"

const ADDRESS = `0x${"ab".repeat(20)}`
const MINUTE = 60_000
const HOUR = 60 * MINUTE

const row = (over: Partial<TraderRow>): TraderRow => ({
  address: ADDRESS,
  name: null,
  vault: false,
  rating: 60,
  won: 60,
  trades: 100,
  averageUsd: 1_000,
  averageWin: 50,
  averageLoss: 190,
  ageDays: 400,
  accountValue: 50_000,
  made: 10,
  worstStretch: 5,
  styles: ["hours", "long", "few-coins"],
  download: { state: "totals", at: 1 },
  folderId: null,
  following: false,
  added: false,
  hidden: false,
  running: [],
  whyNot: null,
  ...over,
})

const read = (href: string) => readCopyTradeSearch(Object.fromEntries(new URL(href, "http://x").searchParams))

describe("the dashboard's address", () => {
  it("opens the trader and the copy that its own links name", () => {
    expect(read(traderHref(ADDRESS))).toMatchObject({ view: "traders", open: ADDRESS, full: true })
    expect(read(copyHref("a-copy_1"))).toMatchObject({ view: "copying", open: "a-copy_1", full: true })
  })

  it("opens a trade in the big window only over the list it is in", () => {
    const trade = "xyz:SILVER:123"
    // An old link to the Chart tab opens the same trade.
    expect(readCopyTradeSearch({ open: ADDRESS, full: "1", tab: "chart", trade })).toMatchObject({ trade })
    expect(readCopyTradeSearch({ view: "copying", open: "one", full: "1", trade: "wallet-1:0xab" })).toMatchObject({
      trade: "wallet-1:0xab",
    })
    expect(readCopyTradeSearch({ view: "copying", open: "one", full: "1", tab: "skipped", trade }).trade).toBeUndefined()
    expect(readCopyTradeSearch({ open: ADDRESS, trade }).trade).toBeUndefined()
    // A day picked in the calendar narrows an opened trader's Trades, and only a real day does.
    expect(readCopyTradeSearch({ open: ADDRESS, full: "1", day: "2026-09-24" }).day).toBe("2026-09-24")
    expect(readCopyTradeSearch({ open: ADDRESS, full: "1", day: "2026-02-30" }).day).toBeUndefined()
    const copied = { view: "copying", open: "one", full: "1", day: "2026-09-24" }
    expect(readCopyTradeSearch(copied).day).toBe("2026-09-24")
    expect(readCopyTradeSearch({ ...copied, tab: "skipped" }).day).toBeUndefined()
    expect(readCopyTradeSearch({ ...copied, full: undefined }).day).toBeUndefined()
    expect(readCopyTradeSearch({ open: ADDRESS, day: "2026-09-24" }).day).toBeUndefined()
    expect(readCopyTradeSearch({ open: ADDRESS, full: "1", tab: "account", day: "2026-09-24" }).day).toBeUndefined()
    expect(readCopyTradeSearch({ open: ADDRESS, full: "1", tab: "account", trade })).toMatchObject({
      tab: "account",
      trade: undefined,
    })
    expect(readCopyTradeSearch({ open: ADDRESS, tab: "account" }).tab).toBeUndefined()
  })

  it("drops what is not an address, a tab or a known choice", () => {
    expect(readCopyTradeSearch({ view: "traders", open: "0x12", full: "1", trade: "a b" })).toMatchObject({
      open: undefined,
      full: undefined,
      trade: undefined,
    })
    expect(readCopyTradeSearch({ view: "copying", copies: "all", win: "70" })).toEqual({
      view: "copying",
      open: undefined,
      full: undefined,
      tab: undefined,
      copies: undefined,
      q: undefined,
    })
  })

  it("reads a pasted address in capitals", () => {
    expect(readCopyTradeSearch({ open: ADDRESS.toUpperCase().replace("0X", "0x") }).open).toBe(ADDRESS)
  })

  it("keeps Overview first and never hides it", () => {
    expect(readCopyTradeSections(["overview", "copying"], ["copying", "traders", "nonsense"])).toEqual({
      hidden: ["copying"],
      order: ["overview", "copying", "traders"],
    })
    expect(readCopyTradeSections(null, null)).toEqual({ hidden: [], order: ["overview", "traders", "copying"] })
  })
})

describe("the filters", () => {
  const passes = (over: Partial<TraderRow>, values: Record<string, unknown>) => {
    const one = row(over)
    return matchesTraderFilters(one, readTraderFilters(values), (one.won / one.trades) * 100)
  }

  it("keeps only what is set, and leaves the default period out", () => {
    expect(keptTraderFilters({ period: "90", win: "65", trades: "x", style: "hours,nonsense" })).toEqual({
      win: 65,
      style: "hours",
    })
  })

  it("lists ranked wallets, and everything in a slice picked by hand", () => {
    expect(passes({ whyNot: "41 of 100 trades" }, {})).toBe(false)
    expect(passes({ whyNot: "41 of 100 trades", following: true }, { show: "following" })).toBe(true)
    expect(passes({ whyNot: "41 of 100 trades", folderId: "f" }, { folder: "f" })).toBe(true)
    expect(passes({ whyNot: "41 of 100 trades" }, { list: "all" })).toBe(true)
    expect(passes({ whyNot: "41 of 100 trades", folderId: "f" }, { folder: "f", list: "winners" })).toBe(false)
    expect(passes({ following: false }, { list: "favorites" })).toBe(false)
  })

  it("shows a hidden trader under Hidden and nowhere else", () => {
    expect(passes({ hidden: true }, {})).toBe(false)
    expect(passes({ hidden: true, following: true }, { show: "following" })).toBe(false)
    expect(passes({ hidden: true }, { show: "hidden" })).toBe(true)
  })

  it("takes either of two labels of one kind, and both of two kinds", () => {
    expect(passes({}, { style: "hours,days" })).toBe(true)
    expect(passes({}, { style: "hours,short" })).toBe(false)
  })

  it("holds a floor at the number itself", () => {
    expect(passes({}, { win: 60, trades: 100 })).toBe(true)
    expect(passes({}, { win: 61 })).toBe(false)
    expect(passes({}, { trades: 101 })).toBe(false)
  })

  it("opens a view saved before the tabs on the tab that holds its rows", () => {
    expect(readTraderFilters({ show: "following", win: 65 })).toMatchObject({ list: "favorites", show: undefined, win: 65 })
    expect(readTraderFilters({ show: "not-ranked" })).toMatchObject({ list: "all", show: undefined })
    expect(traderListOf(readTraderFilters({ folder: "f" }))).toBe("all")
    expect(traderListOf(readTraderFilters({ show: "vaults" }))).toBe("winners")
  })

  it("leaves a tab out of the address when the filters open on it anyway", () => {
    expect(keptTraderFilters({ list: "winners" })).toEqual({})
    expect(keptTraderFilters({ list: "all", q: "sam" })).toEqual({ q: "sam" })
    expect(keptTraderFilters({ list: "winners", q: "sam" })).toEqual({ list: "winners", q: "sam" })
    expect(keptTraderFilters({ list: "nonsense" })).toEqual({})
  })

  it("says a view in words", () => {
    expect(describeTraderFilters({ win: 65, trades: 1_200 }, DEFAULT_TRADER_RULES)).toBe(
      "Win rate 65 or more · 1,200 trades or more"
    )
    expect(describeTraderFilters({}, DEFAULT_TRADER_RULES)).toBe("Winners")
  })
})

it("orders by a heading, with nothing under it last both ways", () => {
  const rows = [
    row({ address: "0x1", ageDays: null }),
    row({ address: "0x2", ageDays: 200 }),
    row({ address: "0x3", ageDays: 900 }),
  ]
  expect(sortTraders(rows, "age", "desc").map((one) => one.address)).toEqual(["0x3", "0x2", "0x1"])
  expect(sortTraders(rows, "age", "asc").map((one) => one.address)).toEqual(["0x2", "0x3", "0x1"])

  // Won $50 for each $190 lost, $50 for $20, never lost, and nothing finished.
  const ratios = [
    row({ address: "0x1", averageLoss: 190 }),
    row({ address: "0x2", averageLoss: 20 }),
    row({ address: "0x3", averageLoss: null }),
    row({ address: "0x4", trades: 0, won: 0, rating: null }),
  ]
  expect(ratios.slice(0, 3).map(winLossText)).toEqual(["$50 / $190", "$50 / $20", "No losses"])
  expect(sortTraders(ratios, "winloss", "desc").map((one) => one.address)).toEqual(["0x3", "0x2", "0x1", "0x4"])
  expect(sortTraders(ratios, "winloss", "asc").map((one) => one.address)).toEqual(["0x1", "0x2", "0x3", "0x4"])
})

describe("a finished trade's chart", () => {
  const at = Date.UTC(2026, 11, 1)

  it("takes finer candles for a shorter trade", () => {
    expect(tradeInterval({ openedAt: at, closedAt: at + 10 * MINUTE })).toBe("1m")
    expect(tradeInterval({ openedAt: at, closedAt: at + 10 * 24 * HOUR })).toBe("1h")
  })

  it("reads room on both sides and never a candle that is still open", () => {
    const span = { openedAt: at, closedAt: at + 2 * HOUR }
    const now = span.closedAt + 5 * MINUTE + 10_000
    const { from, to } = tradeWindow(span, "1m", now)
    expect(from).toBeLessThan(span.openedAt)
    expect(to).toBe(span.closedAt + 5 * MINUTE)
  })

  it("opens on the trade", () => {
    const view = tradeView({ openedAt: at, closedAt: at + 100 * MINUTE }, "1m", at + 200 * MINUTE)
    expect(view.bars).toBe(250)
    expect(view.gap).toBe(25)
  })
})
