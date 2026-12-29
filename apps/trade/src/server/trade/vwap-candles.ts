import {
  parseMarketKey,
  type CandleBar,
  type CandleInterval,
  type MarketKey,
} from "@/lib/protocols/contracts"
import { dukascopyCategory } from "@/lib/protocols/dukascopy/naming"
import {
  intervalMs,
  MOST_BARS_A_CHART_ASKS_FOR,
  VENUE_SLICE_BARS,
} from "@/lib/trade/chart-history"
import type { ChartInterval } from "@/lib/trade/chart-interval"
import {
  VWAP_BASE_INTERVAL,
  vwapPeriodAt,
  vwapReading,
  vwapTracks,
  type VwapBar,
  type VwapCandles,
  type VwapReading,
} from "@/lib/trade/vwap"
import {
  vwapLoadFrom,
  vwapTradeLines,
  type VwapSettings,
} from "@/lib/trade/indicators/vwap"
import { loadRawMarketCatalog } from "@/server/protocols/market-catalog"
import { getProtocol } from "@/server/protocols/registry"
import {
  ensureCandleCoverage,
  loadStoredCandles,
} from "@/server/trade/candle-store"
import { resolveHistorySource } from "@/server/trade/history-source"
import {
  closedThrough,
  trendLineSource,
} from "@/server/trade/trend-line-candles"

/**
 * The candles VWAP is built from, for a chart, a rule, a live run and a
 * backtest.
 *
 * Every candle of one coin comes from one source. Two exchanges' volumes are
 * never added together, because the bigger one would decide the line.
 */

const BASE_MS = intervalMs(VWAP_BASE_INTERVAL)
const DAY_MS = 86_400_000
/** An exchange needs a moment to publish the candle that just closed. */
const VWAP_SETTLE_MS = 5_000
/** With no newest candle for this long after its close, nothing traded in it. */
const UNPUBLISHED_MS = 2 * 60_000
/** How many 1m or 5m candles are read. Older ones hold the 15m value. */
const FINE_BARS = 5_000

type VwapSource = {
  key: MarketKey
  from: VwapCandles["source"]
}

/**
 * A stock is read from its own exchange here and not from Dukascopy, which
 * publishes a day late. Backtests do use Dukascopy.
 */
async function vwapSource(marketKey: MarketKey): Promise<VwapSource> {
  const kept = await trendLineSource(marketKey, VWAP_BASE_INTERVAL)
  const lent =
    kept &&
    kept.key !== marketKey &&
    parseMarketKey(kept.key)?.protocol === "dukascopy"
  if (kept && !lent) {
    return { key: kept.key, from: kept.fills ? "stored" : "recorded" }
  }
  const { markets } = getProtocol(parseMarketKey(marketKey)!.protocol)
  if (markets.storesVenueCandles) return { key: marketKey, from: "stored" }
  if (markets.recordsOwnBars) return { key: marketKey, from: "recorded" }
  return { key: marketKey, from: "recent" }
}

/** Lighter doesn't say what is a stock, so Dukascopy's own list decides there. */
async function isStock(marketKey: MarketKey): Promise<boolean> {
  const ref = parseMarketKey(marketKey)!
  const { rows } = await loadRawMarketCatalog(ref.protocol, ref.network)
  const category = rows.find((row) => row.key === marketKey)?.category
  if (category && category !== "other") return category === "stocks"
  const source = await resolveHistorySource(marketKey)
  const known = source ? parseMarketKey(source) : null
  return (
    known?.protocol === "dukascopy" &&
    dukascopyCategory(known.marketId) === "stocks"
  )
}

/** A pool's volume is in dollars. VWAP needs how much of the coin traded. */
function slim(bars: CandleBar[], inDollars: boolean): VwapBar[] {
  return bars.map(({ openTime, high, low, close, volume }) => ({
    openTime,
    high,
    low,
    close,
    volume: inDollars ? volume / ((high + low + close) / 3) : volume,
  }))
}

type Slice = { bars: VwapBar[]; loadedFrom: number; through: number }

/** What an exchange said last time, until the next candle closes. */
const recent = new Map<string, { through: number; bars: Promise<CandleBar[]> }>()
const MOST_RECENT = 200

function recentBars(
  key: MarketKey,
  interval: CandleInterval,
  through: number
): Promise<CandleBar[]> {
  const name = `${key}@${interval}`
  const had = recent.get(name)
  if (had?.through === through) return had.bars
  const ref = parseMarketKey(key)!
  const bars = getProtocol(ref.protocol).markets.history(
    ref.network,
    ref.marketId,
    interval,
    through - VENUE_SLICE_BARS * intervalMs(interval),
    through
  )
  recent.delete(name)
  recent.set(name, { through, bars })
  bars.catch(() => {
    if (recent.get(name)?.bars === bars) recent.delete(name)
  })
  if (recent.size > MOST_RECENT) recent.delete(recent.keys().next().value!)
  return bars
}

/** Where the candles really end. A newest one that isn't out yet doesn't count. */
function publishedThrough(
  bars: readonly { openTime: number }[],
  step: number,
  start: number,
  through: number,
  now: number
): number {
  const newest = through - step
  const missing = newest >= start && (bars.at(-1)?.openTime ?? 0) < newest
  return missing && now - through < UNPUBLISHED_MS ? newest : through
}

async function readSlice(
  source: VwapSource,
  interval: CandleInterval,
  from: number,
  now: number
): Promise<Slice> {
  const step = intervalMs(interval)
  const settled = now - VWAP_SETTLE_MS
  const through =
    source.from === "stored"
      ? closedThrough(source.key, interval, settled)
      : Math.floor(settled / step) * step

  if (source.from === "recent") {
    const bars = (await recentBars(source.key, interval, through)).filter(
      (bar) => bar.openTime + step <= through
    )
    const there = publishedThrough(bars, step, from, through, now)
    // Asked again next time, and not kept until the next candle closes.
    if (there < through) recent.delete(`${source.key}@${interval}`)
    return {
      bars: slim(
        bars.filter((bar) => bar.openTime >= from),
        false
      ),
      loadedFrom: Math.max(from, bars[0]?.openTime ?? through),
      through: there,
    }
  }

  const ref = parseMarketKey(source.key)!
  const { markets } = getProtocol(ref.protocol)
  const floor = markets.historyFloor?.(ref.marketId, interval) ?? null
  const start = Math.ceil(Math.max(from, floor ?? 0) / step) * step
  if (source.from === "stored") {
    await ensureCandleCoverage(source.key, interval, start, through)
  }
  const bars = await loadStoredCandles(source.key, interval, start, through)
  return {
    bars: slim(bars, markets.storesVenueCandles === true),
    // Hyperliquid keeps its newest 5,000 candles and doesn't say so, so what
    // came back is the only word on where its history starts.
    loadedFrom:
      source.from === "stored" && floor === null
        ? Math.max(start, bars[0]?.openTime ?? through)
        : start,
    // Prices the app records itself have a hole wherever nobody was looking.
    through:
      source.from === "stored"
        ? publishedThrough(bars, step, start, through, now)
        : through,
  }
}

/**
 * A coin's candles from `from` on. A chart on 1m or 5m also gets the source's
 * own 1m or 5m ones, so the line moves between two 15m closes.
 */
export async function loadVwapCandles({
  marketKey,
  interval,
  from,
  fineFrom = 0,
  now = Date.now(),
}: {
  marketKey: MarketKey
  interval: ChartInterval
  from: number
  fineFrom?: number
  now?: number
}): Promise<VwapCandles> {
  const deepest = now - MOST_BARS_A_CHART_ASKS_FOR * BASE_MS
  const start = Math.ceil(Math.max(from, deepest) / BASE_MS) * BASE_MS
  const [first, stock] = await Promise.all([
    vwapSource(marketKey),
    isStock(marketKey),
  ])
  let source = first
  if (source.from === "stored") {
    const base = await readSlice(source, VWAP_BASE_INTERVAL, start, now)
    const recorded = getProtocol(parseMarketKey(source.key)!.protocol).markets
      .recordsOwnBars
    if (base.bars.length > 0 || !recorded) {
      return withFine(source, base, interval, stock, fineFrom, now)
    }
    // A coin whose pool has no candles still has the prices the app saw.
    source = { key: source.key, from: "recorded" }
  }
  if (source.from === "recorded") {
    const minute = await readSlice(source, "1m", start, now)
    return {
      ...minute,
      bars: minute.bars.map((bar) => ({ ...bar, volume: 0 })),
      barMs: intervalMs("1m"),
      fine: null,
      stock,
      source: "recorded",
    }
  }
  const base = await readSlice(source, VWAP_BASE_INTERVAL, start, now)
  return withFine(source, base, interval, stock, fineFrom, now)
}

async function withFine(
  source: VwapSource,
  base: Slice,
  interval: ChartInterval,
  stock: boolean,
  fineFrom: number,
  now: number
): Promise<VwapCandles> {
  let fine: VwapCandles["fine"] = null
  if (interval === "1m" || interval === "5m") {
    const step = intervalMs(interval)
    const from = Math.max(fineFrom, now - FINE_BARS * step, base.loadedFrom)
    try {
      fine = {
        ...(await readSlice(
          source,
          interval,
          Math.ceil(from / BASE_MS) * BASE_MS,
          now
        )),
        barMs: step,
      }
    } catch {
      // Without them the line holds its last 15m value and makes no arrows.
    }
  }
  return { ...base, barMs: BASE_MS, fine, stock, source: source.from }
}

/**
 * The lines an automation's arrows need, at each of its candles.
 *
 * Throws when the candles can't be read, so the caller can say so. `short`
 * means a line's own period starts before the market's candles do, so that
 * line has no value and can't make an arrow.
 */
export async function loadVwapForRun({
  marketKey,
  interval,
  opens,
  settings,
  now,
}: {
  marketKey: MarketKey
  interval: ChartInterval
  opens: readonly number[]
  settings: VwapSettings
  now: number
}): Promise<{
  reading: VwapReading
  source: VwapCandles["source"]
  short: boolean
}> {
  const lines = vwapTradeLines(settings)
  const candles = await loadVwapCandles({
    marketKey,
    interval,
    from: vwapLoadFrom(settings, lines, opens[0]),
    now,
  })
  return {
    reading: vwapReading(
      opens,
      interval,
      candles,
      vwapTracks(candles, settings.maths, lines)
    ),
    source: candles.source,
    short: lines.some(
      (line) =>
        (line === "rolling"
          ? candles.through - DAY_MS
          : vwapPeriodAt(line, candles.through, settings.maths, candles.stock)
              .start) < candles.loadedFrom
    ),
  }
}

/** Where a backtest's 15m candles have to start. */
export function backtestVwapFrom(settings: VwapSettings, from: number): number {
  return vwapLoadFrom(settings, vwapTradeLines(settings), from)
}

/**
 * The same lines over a backtest's own window, read from the store. The run
 * has filled it already, and its own candles are the 1m or 5m ones.
 * `loadedFrom` is where the 15m candles start, which can be after the run does.
 */
export async function backtestVwap({
  marketKey,
  source,
  interval,
  bars,
  settings,
  to,
}: {
  marketKey: MarketKey
  source: MarketKey
  interval: ChartInterval
  /** The run's candles, the ones before its window included. */
  bars: readonly CandleBar[]
  settings: VwapSettings
  to: number
}): Promise<{ reading: VwapReading; loadedFrom: number } | null> {
  if (bars.length === 0) return null
  const lines = vwapTradeLines(settings)
  const from = vwapLoadFrom(settings, lines, bars[0].openTime)
  const ref = parseMarketKey(source)!
  const { markets } = getProtocol(ref.protocol)
  const floor = markets.historyFloor?.(ref.marketId, VWAP_BASE_INTERVAL) ?? null
  const inDollars = markets.storesVenueCandles === true
  const base = await loadStoredCandles(source, VWAP_BASE_INTERVAL, from, to)
  const step = intervalMs(interval)
  const candles: VwapCandles = {
    bars: slim(base, inDollars),
    barMs: BASE_MS,
    loadedFrom:
      floor === null
        ? Math.max(from, base[0]?.openTime ?? to)
        : Math.max(from, floor),
    through: Math.floor(to / BASE_MS) * BASE_MS,
    fine:
      step < BASE_MS
        ? {
            bars: slim([...bars], inDollars),
            barMs: step,
            loadedFrom: bars[0].openTime,
            through: Math.floor(to / step) * step,
          }
        : null,
    stock: await isStock(marketKey),
    source: "stored",
  }
  return {
    reading: vwapReading(
      bars.map((bar) => bar.openTime),
      interval,
      candles,
      vwapTracks(candles, settings.maths, lines)
    ),
    loadedFrom: candles.loadedFrom,
  }
}
