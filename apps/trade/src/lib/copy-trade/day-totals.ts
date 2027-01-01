import {
  worthBefore,
  type AccountPoint,
} from "@/lib/copy-trade/account-history"
import type { FinishedTrade } from "@/lib/copy-trade/round-trips"
import { periodDays, TRADE_SIZE_STEPS, type TraderPeriod } from "@/lib/copy-trade/rules"
import { dayKeyOf, dayStart } from "@/lib/trade/pnl/periods"
import { windowStart } from "@/lib/free-tools/wallet-figures"

/**
 * What a wallet's finished trades add up to, one total per Toronto day.
 *
 * Trade reads thousands of wallets and keeps the trades themselves only for
 * the ones Tyler touches. The rest keep these totals, which are enough to
 * work out every period again tomorrow, when the 90 days have moved on by one
 * and the wallet itself has not traded.
 *
 * Nothing here talks to a database or a clock; `now` is handed in.
 */

/**
 * How long a typical trade was open, in minutes, as counts between these
 * edges. An hour and a day are both edges, so the style labels' starting
 * numbers are counted exactly.
 */
const HELD_EDGES = [
  1, 5, 15, 30, 60, 120, 240, 480, 1_440, 2_880, 5_760, 10_080, 20_160, 43_200,
] as const

/** A day older than this joins one total: no period but All looks past 90. */
const DAYS_KEPT_APART = 100

/** The key everything past `DAYS_KEPT_APART` is added up under. */
export const OLDER = "older"

/** The oldest day that still has a total of its own. */
export const oldestDayApart = (now: number): string => dayKeyOf(windowStart(DAYS_KEPT_APART, now))

/** Trades of one size, added up. */
type SmallTrades = [trades: number, won: number, wonUsd: number, pnl: number, sizeUsd: number]

/**
 * One day, or everything older. Every number counts every trade, however
 * small. `small` says how much of them came from trades under $10,000, so the
 * ones under the smallest trade that counts can be taken off again.
 */
export type DayTotal = {
  /** "2026-12-30" in Toronto, or `OLDER`. */
  day: string
  trades: number
  won: number
  /** Dollars after fees. */
  pnl: number
  fees: number
  /** Dollars the winning trades made, added up. */
  wonUsd: number
  /** Each trade's biggest size in dollars, added up. */
  sizeUsd: number
  long: number
  addedWhileLosing: number
  bestTrade: number
  worstTrade: number
  held: number[]
  /** Per coin: finished trades and dollars after fees. */
  coins: Record<string, [trades: number, pnl: number]>
  /**
   * By the first of `TRADE_SIZE_STEPS` above the trade's size: under "25" is
   * from $10 to just under $25. Not there on a day without one, or counted
   * before 1 Jan 2027 and not read since; such a day's trades all count.
   */
  small?: Record<string, SmallTrades>
}

export type CoinFigure = { marketId: string; trades: number; pnl: number }

/**
 * `trades`, `won` and the averages leave out trades under the smallest that
 * counts. Everything else is from every trade.
 */
export type PeriodFigures = {
  trades: number
  won: number
  /** How many finished in all, the small ones too. */
  everyTrade: number
  pnl: number
  fees: number
  /** The average dollars a trade held at its biggest. */
  averageUsd: number
  /** The average dollars a winning trade made. */
  averageWin: number
  /** The average dollars a trade that did not win lost, or null when none lost money. */
  averageLoss: number | null
  long: number
  addedWhileLosing: number
  bestTrade: number
  worstTrade: number
  /** Minutes the middle trade was open, or null with no trades. */
  typicalMinutes: number | null
  coinCount: number
  /** The five coins traded most. */
  topCoins: CoinFigure[]
  /** The coin that made the most, for the "Mostly one coin" sign. */
  bestCoin: CoinFigure | null
  /** Trades on stocks and stock indexes, or null when Trade could not tell which markets those are. */
  stockTrades: number | null
}

function emptyDay(day: string): DayTotal {
  return {
    day,
    trades: 0,
    won: 0,
    pnl: 0,
    fees: 0,
    wonUsd: 0,
    sizeUsd: 0,
    long: 0,
    addedWhileLosing: 0,
    bestTrade: 0,
    worstTrade: 0,
    held: Array.from({ length: HELD_EDGES.length + 1 }, () => 0),
    coins: {},
  }
}

function heldSlot(minutes: number): number {
  const slot = HELD_EDGES.findIndex((edge) => minutes < edge)
  return slot < 0 ? HELD_EDGES.length : slot
}

type SizedTrade = Pick<FinishedTrade, "closedAt" | "usd" | "pnl">

/** Notes a trade's size. One of $10,000 or more counts whatever the setting is. */
function countSize(total: DayTotal, { usd, pnl }: SizedTrade): void {
  const above = TRADE_SIZE_STEPS.find((step) => usd < step)
  if (above === undefined) return
  addSmall(total, String(above), pnl > 0 ? [1, 1, pnl, pnl, usd] : [1, 0, 0, pnl, usd])
}

function addSmall(total: DayTotal, step: string, more: SmallTrades): void {
  total.small ??= {}
  const now = total.small[step] ?? [0, 0, 0, 0, 0]
  total.small[step] = now.map((value, at) => value + more[at]) as SmallTrades
}

function countTrade(total: DayTotal, trade: FinishedTrade): void {
  total.trades += 1
  total.pnl += trade.pnl
  total.fees += trade.fees
  total.sizeUsd += trade.usd
  if (trade.pnl > 0) {
    total.won += 1
    total.wonUsd += trade.pnl
  }
  if (trade.direction === "long") total.long += 1
  if (trade.addedWhileLosing) total.addedWhileLosing += 1
  total.bestTrade = Math.max(total.bestTrade, trade.pnl)
  total.worstTrade = Math.min(total.worstTrade, trade.pnl)
  total.held[heldSlot((trade.closedAt - trade.openedAt) / 60_000)] += 1
  const coin = total.coins[trade.marketId] ?? [0, 0]
  total.coins[trade.marketId] = [coin[0] + 1, coin[1] + trade.pnl]
  countSize(total, trade)
}

/** Adds one total into another. The day's own key stays. */
function mergeInto(into: DayTotal, from: DayTotal): void {
  into.trades += from.trades
  into.won += from.won
  into.pnl += from.pnl
  into.fees += from.fees
  into.wonUsd += from.wonUsd
  into.sizeUsd += from.sizeUsd
  into.long += from.long
  into.addedWhileLosing += from.addedWhileLosing
  into.bestTrade = Math.max(into.bestTrade, from.bestTrade)
  into.worstTrade = Math.min(into.worstTrade, from.worstTrade)
  from.held.forEach((count, slot) => {
    into.held[slot] = (into.held[slot] ?? 0) + count
  })
  for (const [marketId, [trades, pnl]] of Object.entries(from.coins)) {
    const coin = into.coins[marketId] ?? [0, 0]
    into.coins[marketId] = [coin[0] + trades, coin[1] + pnl]
  }
  for (const [step, more] of Object.entries(from.small ?? {})) addSmall(into, step, more)
}

/** Puts newly finished trades into the days they closed on, oldest first. */
export function addTradesToDays(
  days: readonly DayTotal[],
  trades: readonly FinishedTrade[],
  now: number
): DayTotal[] {
  const byDay = new Map(days.map((day) => [day.day, structuredClone(day)]))
  for (const trade of trades) {
    const key = dayKeyOf(trade.closedAt)
    let total = byDay.get(key)
    if (!total) {
      total = emptyDay(key)
      byDay.set(key, total)
    }
    countTrade(total, trade)
  }

  const oldest = oldestDayApart(now)
  const older = byDay.get(OLDER) ?? emptyDay(OLDER)
  for (const [key, total] of byDay) {
    if (key === OLDER || key >= oldest) continue
    mergeInto(older, total)
    byDay.delete(key)
  }
  byDay.delete(OLDER)
  const kept = [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day))
  return older.trades > 0 ? [older, ...kept] : kept
}

/**
 * The same days with the sizes of their trades filled in, from trades read
 * again. No total changes, so nothing Trade showed or saved for a day moves. A
 * day that would hold more small trades than trades was counted from something
 * else, and keeps counting all of its own.
 */
export function sizeDays(days: readonly DayTotal[], trades: readonly SizedTrade[], now: number): DayTotal[] {
  const sized = days.map(({ small: _, ...day }): DayTotal => day)
  const byDay = new Map(sized.map((day) => [day.day, day]))
  const oldest = oldestDayApart(now)
  for (const trade of trades) {
    const key = dayKeyOf(trade.closedAt)
    const total = byDay.get(key) ?? (key < oldest ? byDay.get(OLDER) : undefined)
    if (total) countSize(total, trade)
  }
  return sized.map((day) => {
    const small = smallerThan(day, Infinity)
    return small[0] <= day.trades && small[1] <= day.won ? day : { ...day, small: undefined }
  })
}

/** What a total's trades under a size add up to. */
function smallerThan(total: DayTotal, smallestUsd: number): SmallTrades {
  return Object.entries(total.small ?? {})
    .filter(([step]) => Number(step) <= smallestUsd)
    .reduce<SmallTrades>((sum, [, more]) => sum.map((value, at) => value + more[at]) as SmallTrades, [0, 0, 0, 0, 0])
}

/** The middle trade's time open, read between the two edges it falls in. */
function typicalMinutes(held: readonly number[], trades: number): number | null {
  if (trades === 0) return null
  const half = trades / 2
  let before = 0
  for (const [slot, count] of held.entries()) {
    if (before + count < half || count === 0) {
      before += count
      continue
    }
    const from = slot === 0 ? 0 : HELD_EDGES[slot - 1]
    const to = HELD_EDGES[slot]
    // Past the last edge there is no end to read towards.
    if (to === undefined) return from
    // A half that lands exactly on an edge stays inside its own slot, so
    // "under 1 hour" and "1 hour or more" never swap over a tie.
    const into = Math.min(0.999, (half - before) / count)
    return from + (to - from) * into
  }
  return null
}

const byTradesThenPnl = (a: CoinFigure, b: CoinFigure) =>
  b.trades - a.trades || b.pnl - a.pnl || a.marketId.localeCompare(b.marketId)

export type CountingRules = {
  /** The smallest trade that counts, in dollars. */
  smallestUsd: number
  /** Every stock and stock index market, or null when they could not be read. */
  stocks: ReadonlySet<string> | null
}

/** One period's figures, from one wallet's days or several wallets' together. */
export function figuresFor(
  days: readonly DayTotal[],
  period: TraderPeriod,
  now: number,
  { smallestUsd, stocks }: CountingRules
): PeriodFigures {
  const length = periodDays(period)
  const since = length === null ? null : dayKeyOf(windowStart(length, now))
  const total = emptyDay(period)
  for (const day of days) {
    if (since !== null && (day.day === OLDER || day.day < since)) continue
    mergeInto(total, day)
  }
  const coins = Object.entries(total.coins).map(([marketId, [trades, pnl]]) => ({
    marketId,
    trades,
    pnl,
  }))
  const best = coins.reduce<CoinFigure | null>(
    (top, coin) => (top === null || coin.pnl > top.pnl ? coin : top),
    null
  )
  const [fewer, fewerWon, fewerWonUsd, fewerPnl, fewerSizeUsd] = smallerThan(total, smallestUsd)
  const trades = total.trades - fewer
  const won = total.won - fewerWon
  const wonUsd = total.wonUsd - fewerWonUsd
  const lostUsd = wonUsd - (total.pnl - fewerPnl)
  return {
    trades,
    won,
    everyTrade: total.trades,
    pnl: total.pnl,
    fees: total.fees,
    averageUsd: trades > 0 ? (total.sizeUsd - fewerSizeUsd) / trades : 0,
    averageWin: won > 0 ? wonUsd / won : 0,
    // Under a cent is what adding and taking off decimals leaves, not a loss.
    averageLoss: trades > won && lostUsd >= 0.01 ? lostUsd / (trades - won) : null,
    long: total.long,
    addedWhileLosing: total.addedWhileLosing,
    bestTrade: total.bestTrade,
    worstTrade: total.worstTrade,
    typicalMinutes: typicalMinutes(total.held, total.trades),
    coinCount: coins.length,
    topCoins: [...coins].sort(byTradesThenPnl).slice(0, 5),
    bestCoin: best,
    stockTrades:
      stocks && coins.reduce((sum, coin) => (stocks.has(coin.marketId) ? sum + coin.trades : sum), 0),
  }
}

/** One whole Toronto day, as the Months card shows it. */
export type DayResult = {
  day: string
  /** Dollars after fees from the trades that finished that day. */
  pnl: number
  /** The same, as a percent of what the account held that morning. */
  percent: number | null
  trades: number
  won: number
}

/**
 * Each finished day's result, from the trades that closed on it. The same
 * counting as Trade's own Profit calendar: money is counted on the day it was
 * banked. Today is left out, because it is not over.
 */
export function dayResults(
  days: readonly DayTotal[],
  history: readonly AccountPoint[],
  now: number
): DayResult[] {
  const today = dayKeyOf(now)
  const byDay = new Map<string, DayTotal>()
  for (const day of days) {
    if (day.day === OLDER || day.day >= today) continue
    const total = byDay.get(day.day) ?? emptyDay(day.day)
    mergeInto(total, day)
    byDay.set(day.day, total)
  }
  return [...byDay.values()]
    .sort((left, right) => left.day.localeCompare(right.day))
    .map((total) => dayResult(total, history))
}

/** One day's totals with what they came to in percent. */
export function dayResult(
  { day, pnl, trades, won }: Omit<DayResult, "percent">,
  history: readonly AccountPoint[]
): DayResult {
  const worth = worthBefore(history, dayStart(day))
  return { day, pnl, percent: worth && worth > 0 ? (pnl / worth) * 100 : null, trades, won }
}
