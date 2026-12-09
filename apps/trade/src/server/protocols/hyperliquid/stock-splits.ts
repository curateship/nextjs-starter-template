import { and, asc, eq, gt, lt, lte, sql } from "drizzle-orm"

import {
  marketKey,
  type CandleBar,
  type CandleInterval,
  type MarketKey,
  type NetworkId,
} from "@/lib/protocols/contracts"
import {
  scaledBar,
  wholeNumberStep,
  type CandleSplit,
} from "@/lib/trade/candle-splits"
import { intervalMs } from "@/lib/trade/chart-history"
import { fetchHyperliquidCandleHistory } from "@/server/protocols/hyperliquid/candles"
import { fetchHyperliquidMarkets } from "@/server/protocols/hyperliquid/markets"
import { db } from "@/server/trade/db"
import { tradeCandleSplits, tradeCandles } from "@/server/trade/schema"

/**
 * Hyperliquid's stock bars, in today's units.
 *
 * Hyperliquid's `xyz` sub-exchange lists stocks, and its candles are what
 * traded: when SanDisk split eight-for-one on 20 Nov 2026, SNDK's bars went
 * from $753.69 to $92.58 and every bar before stayed at the old price. The
 * chart drew a cliff, and an average or a backtest across it saw an 89% fall
 * that never happened (Tyler, 9 Dec 2026: "can you check and see whats wrong
 * with sndk chart?"). Stocks with Dukascopy history are folded by the candle
 * store; SNDK has none, so its history is Hyperliquid's own, and Hyperliquid's
 * own recent bars draw over Dukascopy's on every stock too.
 *
 * So every candle read of an `xyz` market the exchange calls a stock passes
 * through here: the chart, the store, backtests and the bots' indicators all
 * see the same bars. Coins, indices, metals and currency pairs never split
 * and are left alone.
 *
 * **Finding a split.** The daily bars are walked for a whole-number step
 * (`wholeNumberStep`), between one day and the next or inside one day. The
 * hourly bars around it then say the hour it happened: SNDK sat at $753.69
 * until 00:59 UTC and opened at $92.58 at 01:00, so midnight would have left
 * the 00:00 hour standing at the old price. A step inside one day counts only
 * when one hour holds it, because a stock can halve over a day on its own
 * but not in one hour between two of its bars. A split older than the hourly
 * bars Hyperliquid keeps (about 208 days) is pinned to midnight of the day.
 * Each one is written to `trade_candle_splits`, as the store's are, so it can
 * be checked and undone.
 *
 * **Folding.** A bar that ends by the split's hour is divided by its ratio.
 * A bar that holds the hour, such as the four-hour and daily bars of the
 * split day, is rebuilt from its hours in the new units, as the store
 * rebuilds a Dukascopy split day.
 */

const HOUR = 3_600_000
const DAY = 86_400_000
/** How long a market's split list stands before it is looked at again. */
const CHECK_MS = 60 * 60_000
/** All the daily bars Hyperliquid keeps, about thirteen years. */
const DAILY_BARS_KEPT = 5_000
/** Daily bars further apart than this cross a hole, and a step across one is not read. */
const DAYS_APART_MOST = 5

type Check = { at: number; splits: Promise<CandleSplit[]> }
const checks = new Map<MarketKey, Check>()
/** Rebuilt bars that hold a split's hour, by market, timeframe and open time. Finished bars only. */
const rebuilt = new Map<string, CandleBar>()

/**
 * The bars as Hyperliquid sent them, folded into today's units when the
 * market is a stock with a split on record. Never throws: a split list that
 * cannot be read leaves the bars as they came.
 */
export async function hyperliquidBarsInTodaysUnits(
  network: NetworkId,
  marketId: string,
  interval: CandleInterval,
  bars: CandleBar[]
): Promise<CandleBar[]> {
  if (bars.length === 0 || !marketId.startsWith("xyz:")) return bars
  const key = marketKey({ protocol: "hyperliquid", network, marketId })
  let splits: CandleSplit[]
  try {
    splits = await splitsFor(key, network, marketId)
  } catch (error) {
    console.warn(`[stock-splits] ${key}: split list not read, bars left as sent`, error)
    return bars
  }
  if (splits.length === 0) return bars
  return foldBars(key, network, marketId, interval, bars, splits)
}

/** The market's splits, from memory for an hour, else checked again. */
function splitsFor(
  key: MarketKey,
  network: NetworkId,
  marketId: string
): Promise<CandleSplit[]> {
  const held = checks.get(key)
  if (held && Date.now() - held.at < CHECK_MS) return held.splits
  const at = Date.now()
  const splits = checkSplits(key, network, marketId)
  // A failure is not remembered, so the next read tries again.
  splits.catch(() => {
    if (checks.get(key)?.at === at) checks.delete(key)
  })
  checks.set(key, { at, splits })
  return splits
}

async function checkSplits(
  key: MarketKey,
  network: NetworkId,
  marketId: string
): Promise<CandleSplit[]> {
  const catalog = await fetchHyperliquidMarkets(network)
  const row = catalog.rows.find((market) => market.marketId === marketId)
  if (row?.category !== "stocks") return []

  const now = Date.now()
  const daily = await fetchHyperliquidCandleHistory(
    network,
    marketId,
    "1d",
    now - DAILY_BARS_KEPT * DAY,
    now
  )
  let recorded = await recordedSplits(key)
  for (const found of dailySteps(daily)) {
    if (recorded.some((split) => Math.abs(split.at - found.day) <= 2 * DAY)) continue
    const hour = await splitHour(network, marketId, found)
    // A step inside one day stands only when one hour holds it.
    if (hour === null && found.insideDay) continue
    const split = { at: hour ?? found.day, ratio: found.ratio }
    await recordSplit(key, network, marketId, split)
    recorded = await recordedSplits(key)
  }
  return recorded
}

type DailyStep = {
  /** Midnight UTC of the day the new units start, or the day the step is inside. */
  day: number
  ratio: number
  insideDay: boolean
}

/** Every whole-number step in the daily bars, between days or inside one. */
function dailySteps(daily: readonly CandleBar[]): DailyStep[] {
  const sorted = [...daily].sort((left, right) => left.openTime - right.openTime)
  const steps: DailyStep[] = []
  for (let index = 0; index < sorted.length; index += 1) {
    const bar = sorted[index]
    const prev = sorted[index - 1]
    const between =
      prev && bar.openTime - prev.openTime <= DAYS_APART_MOST * DAY
        ? wholeNumberStep(prev.close, bar.open)
        : null
    if (between !== null) {
      steps.push({ day: bar.openTime, ratio: between, insideDay: false })
      continue
    }
    const inside = wholeNumberStep(bar.open, bar.close)
    if (inside !== null) steps.push({ day: bar.openTime, ratio: inside, insideDay: true })
  }
  return steps
}

/**
 * The open time of the first hourly bar in the new units, or null when
 * Hyperliquid no longer keeps the hours or no one hour holds the step.
 */
async function splitHour(
  network: NetworkId,
  marketId: string,
  found: DailyStep
): Promise<number | null> {
  const hours = await fetchHyperliquidCandleHistory(
    network,
    marketId,
    "1h",
    found.day - DAY,
    found.day + DAY
  )
  return splitHourIn(hours, found.ratio)
}

/** The first hourly bar whose step from the hour before is the split, or null. */
function splitHourIn(hours: readonly CandleBar[], ratio: number): number | null {
  const sorted = [...hours].sort((left, right) => left.openTime - right.openTime)
  for (let index = 1; index < sorted.length; index += 1) {
    const prev = sorted[index - 1]
    const bar = sorted[index]
    if (bar.openTime - prev.openTime > 6 * HOUR) continue
    if (wholeNumberStep(prev.close, bar.open) === ratio) return bar.openTime
  }
  return null
}

async function recordedSplits(key: MarketKey): Promise<CandleSplit[]> {
  return db
    .select({ at: tradeCandleSplits.at, ratio: tradeCandleSplits.ratio })
    .from(tradeCandleSplits)
    .where(eq(tradeCandleSplits.marketKey, key))
    .orderBy(asc(tradeCandleSplits.at))
}

/**
 * Writes a split down and folds the bars the store already holds under this
 * market (a backtest's) into the new units, in one transaction. Only the
 * insert that went in folds, so two checks at once never divide twice, and a
 * fold that fails (the hours for a bar holding the split did not load) takes
 * the record with it, so the next check finds the split again.
 */
async function recordSplit(
  key: MarketKey,
  network: NetworkId,
  marketId: string,
  split: CandleSplit
): Promise<void> {
  const recorded = await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(tradeCandleSplits)
      .values({ marketKey: key, at: split.at, ratio: split.ratio })
      .onConflictDoNothing()
      .returning({ at: tradeCandleSplits.at })
    if (inserted.length === 0) return false

    const stored = await tx
      .selectDistinct({ interval: tradeCandles.interval })
      .from(tradeCandles)
      .where(and(eq(tradeCandles.marketKey, key), lt(tradeCandles.openTime, split.at)))
    for (const { interval } of stored) {
      const step = intervalMs(interval as CandleInterval)
      await tx
        .update(tradeCandles)
        .set({
          open: sql`${tradeCandles.open} / ${split.ratio}`,
          high: sql`${tradeCandles.high} / ${split.ratio}`,
          low: sql`${tradeCandles.low} / ${split.ratio}`,
          close: sql`${tradeCandles.close} / ${split.ratio}`,
          volume: sql`${tradeCandles.volume} * ${split.ratio}`,
        })
        .where(
          and(
            eq(tradeCandles.marketKey, key),
            eq(tradeCandles.interval, interval),
            lte(tradeCandles.openTime, split.at - step)
          )
        )
      // The one stored bar that holds the hour, rebuilt from its hours.
      const [holding] = await tx
        .select()
        .from(tradeCandles)
        .where(
          and(
            eq(tradeCandles.marketKey, key),
            eq(tradeCandles.interval, interval),
            gt(tradeCandles.openTime, split.at - step),
            lt(tradeCandles.openTime, split.at)
          )
        )
      if (!holding) continue
      const bar = await barFromHours(network, marketId, holding.openTime, step, [split])
      if (!bar) throw new Error(`no hours for the ${interval} bar holding the split`)
      await tx
        .update(tradeCandles)
        .set({ open: bar.open, high: bar.high, low: bar.low, close: bar.close, volume: bar.volume })
        .where(
          and(
            eq(tradeCandles.marketKey, key),
            eq(tradeCandles.interval, interval),
            eq(tradeCandles.openTime, holding.openTime)
          )
        )
    }
    return true
  })
  if (!recorded) return
  console.info(
    `[stock-splits] ${key}: split of ${split.ratio} at ${new Date(split.at).toISOString().slice(0, 16)}, older bars folded into today's units`
  )
}

/** Every bar in today's units; see the note at the top. */
async function foldBars(
  key: MarketKey,
  network: NetworkId,
  marketId: string,
  interval: CandleInterval,
  bars: readonly CandleBar[],
  splits: readonly CandleSplit[]
): Promise<CandleBar[]> {
  const step = intervalMs(interval)
  return Promise.all(
    bars.map(async (bar) => {
      const holds = splits.some(
        (split) => bar.openTime < split.at && split.at < bar.openTime + step
      )
      if (!holds) return foldWholeBar(bar, step, splits)
      const finished = bar.openTime + step <= Date.now()
      const cacheKey = `${key}|${interval}|${bar.openTime}`
      const held = finished ? rebuilt.get(cacheKey) : undefined
      if (held) return held
      const fresh = await barFromHours(network, marketId, bar.openTime, step, splits).catch(
        () => null
      )
      // Hours that would not load leave the bar as the earlier splits make it.
      if (!fresh) return foldWholeBar(bar, step, splits)
      if (finished) rebuilt.set(cacheKey, fresh)
      return fresh
    })
  )
}

/** A bar divided by every split it ends by. */
function foldWholeBar(bar: CandleBar, step: number, splits: readonly CandleSplit[]): CandleBar {
  let out = bar
  for (const split of splits) {
    if (bar.openTime + step <= split.at) out = scaledBar(out, split.ratio)
  }
  return out
}

/** One bar built from its hourly bars, each in today's units. Null when no hours load. */
async function barFromHours(
  network: NetworkId,
  marketId: string,
  openTime: number,
  step: number,
  splits: readonly CandleSplit[]
): Promise<CandleBar | null> {
  const hours = await fetchHyperliquidCandleHistory(
    network,
    marketId,
    "1h",
    openTime,
    openTime + step
  )
  return barFromFoldedHours(
    hours.map((hour) => foldWholeBar(hour, HOUR, splits)),
    openTime
  )
}

/** Hours already in today's units, added up into one bar. */
function barFromFoldedHours(
  hours: readonly CandleBar[],
  openTime: number
): CandleBar | null {
  const sorted = [...hours].sort((left, right) => left.openTime - right.openTime)
  if (sorted.length === 0) return null
  return {
    openTime,
    open: sorted[0].open,
    high: Math.max(...sorted.map((hour) => hour.high)),
    low: Math.min(...sorted.map((hour) => hour.low)),
    close: sorted[sorted.length - 1].close,
    volume: sorted.reduce((sum, hour) => sum + hour.volume, 0),
  }
}

/** For tests: forget every market's split list and rebuilt bars. */
export function forgetStockSplitChecks(): void {
  checks.clear()
  rebuilt.clear()
}
