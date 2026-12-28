import { and, desc, eq, gte, lt } from "drizzle-orm"

import {
  parseMarketKey,
  type CandleBar,
  type CandleInterval,
  type MarketKey,
} from "@/lib/protocols/contracts"
import { isHyperliquidStockMarket } from "@/lib/protocols/history-source"
import {
  groupCandles,
  intervalMs,
  periodOpenTime,
  storeKeepsFrom,
} from "@/lib/trade/chart-history"
import {
  chartSourceInterval,
  isGroupedChartInterval,
  type ChartInterval,
} from "@/lib/trade/chart-interval"
import { db, type CustomShellDb } from "@/server/db"
import { getProtocol } from "@/server/protocols/registry"
import {
  ensureCandleCoverage,
  fetchableThrough,
} from "@/server/trade/candle-store"
import { resolveHistorySource } from "@/server/trade/history-source"
import { tradeCandles } from "@/server/trade/schema"

/**
 * The closed candles the Trend lines indicator reads.
 *
 * Out of the candle store, the same rows a drawn line's alert is judged on, so
 * a line, its break and its alert can never disagree.
 */

/** Whose candles a market's lines are read from. */
export type TrendLineSource = {
  key: MarketKey
  /** Whether missing candles can be asked for. Recorded ones cannot. */
  fills: boolean
}

/**
 * Null when nothing keeps this market's candles.
 *
 * A Hyperliquid stock is read from Hyperliquid. Its weeks and months are the
 * exception where Dukascopy has the stock: Hyperliquid has listed stocks for
 * too short a time to draw a line through 150 weeks.
 */
export async function trendLineSource(
  marketKey: MarketKey,
  interval: ChartInterval
): Promise<TrendLineSource | null> {
  const own = { key: marketKey, fills: true }
  const stock = isHyperliquidStockMarket(marketKey)
  if (stock && !isGroupedChartInterval(interval)) return own
  const source = await resolveHistorySource(marketKey)
  if (source) return { key: source, fills: true }
  if (stock) return own
  const ref = parseMarketKey(marketKey)
  if (!ref) return null
  const { markets } = getProtocol(ref.protocol)
  if (markets.storesVenueCandles) return own
  if (markets.recordsOwnBars) return { key: marketKey, fills: false }
  return null
}

/**
 * How much more clock time than candles to ask for. A stock trades about 33 of
 * a week's 168 hours, and five of its seven days. Elsewhere a few candles can
 * be missing because nothing traded.
 */
function clockPerCandle(source: MarketKey, interval: CandleInterval): number {
  const { markets } = getProtocol(parseMarketKey(source)!.protocol)
  if (markets.barsOnlyInSession) return interval === "1d" ? 1.6 : 6
  return 1.25
}

/** The end of the newest candle this source could have finished by now. */
export function closedThrough(
  source: MarketKey,
  interval: CandleInterval,
  now: number
): number {
  const step = intervalMs(interval)
  return Math.min(
    Math.floor(now / step) * step,
    fetchableThrough(source, interval, now)
  )
}

/**
 * The newest closed candles, oldest first, at most `count` of them.
 *
 * `fillFrom` says how far back the store may have holes: null for all of it,
 * the last candle read for a chart being carried on. False reads what is
 * there and asks nobody.
 */
export async function loadTrendLineCandles({
  source,
  interval,
  count,
  fillFrom,
  now,
  database = db,
}: {
  source: TrendLineSource
  interval: ChartInterval
  count: number
  fillFrom: number | null | false
  now: number
  database?: CustomShellDb
}): Promise<CandleBar[]> {
  const base = chartSourceInterval(interval)
  const grouped = isGroupedChartInterval(interval)
  const days = interval === "1w" ? 7 : interval === "1M" ? 31 : 1
  // The week or month still going is left out, like any candle still open.
  const to = grouped
    ? Math.min(periodOpenTime(interval, now), closedThrough(source.key, base, now))
    : closedThrough(source.key, base, now)
  const back = count * days * intervalMs(base)
  const from = Math.max(
    storeKeepsFrom(now),
    to - Math.ceil(back * (grouped ? 1 : clockPerCandle(source.key, base)))
  )
  if (source.fills && fillFrom !== false) {
    const ref = parseMarketKey(source.key)!
    const floor =
      getProtocol(ref.protocol).markets.historyFloor?.(ref.marketId, base) ?? 0
    await ensureCandleCoverage(
      source.key,
      base,
      Math.max(from, floor, fillFrom ?? 0),
      to,
      database
    )
  }
  const rows = await database
    .select({
      openTime: tradeCandles.openTime,
      open: tradeCandles.open,
      high: tradeCandles.high,
      low: tradeCandles.low,
      close: tradeCandles.close,
      volume: tradeCandles.volume,
    })
    .from(tradeCandles)
    .where(
      and(
        eq(tradeCandles.marketKey, source.key),
        eq(tradeCandles.interval, base),
        gte(tradeCandles.openTime, from),
        lt(tradeCandles.openTime, to)
      )
    )
    .orderBy(desc(tradeCandles.openTime))
    .limit(count * days)
  const candles = rows.reverse()
  if (!grouped) return candles
  // The oldest week or month may be cut off part way, so it is not used.
  return groupCandles(candles, interval).slice(1)
}
