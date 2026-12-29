import { beforeEach, describe, expect, it, vi } from "vitest"

import type { CandleBar, MarketKey } from "@/lib/protocols/contracts"
import {
  defaultIndicatorSettings,
  indicatorPaint,
  indicatorSignals,
} from "@/lib/trade/indicators/registry"
import {
  VWAP,
  readVwapSettings,
  vwapTradeLines,
} from "@/lib/trade/indicators/vwap"
import { vwapReading, vwapTracks } from "@/lib/trade/vwap"

const MINUTE = 60_000
const QUARTER = 15 * MINUTE
const HOUR = 4 * QUARTER
const DAY = 24 * HOUR
const NOW = Date.UTC(2026, 11, 24, 12) + 10_000

const BTC = "hyperliquid:mainnet:BTC" as MarketKey
const LENT = "binance:mainnet:BTCUSDT" as MarketKey
const PURR = "hyperliquid:mainnet:PURR" as MarketKey

const STEPS: Record<string, number> = { "1m": MINUTE, "5m": 5 * MINUTE, "15m": QUARTER, "1h": HOUR }

/** The same made-up walk whenever it is asked for, at any candle size. */
function walk(from: number, to: number, step: number, volume: number): CandleBar[] {
  const priceAt = (time: number) =>
    100 + 4 * Math.sin(time / (5 * HOUR)) + 2 * Math.sin(time / (1.3 * HOUR))
  const bars: CandleBar[] = []
  for (let openTime = Math.ceil(from / step) * step; openTime + step <= to; openTime += step) {
    const open = priceAt(openTime)
    const close = priceAt(openTime + step)
    bars.push({
      openTime,
      open,
      close,
      high: Math.max(open, close) + 0.1,
      low: Math.min(open, close) - 0.1,
      volume: volume * (1 + Math.sin(openTime / HOUR) / 2),
    })
  }
  return bars
}

/** Binance says 1,000 a candle and the exchange 1, so a mix would show. */
const stored = vi.fn(async (_key: string, interval: string, from: number, to: number) =>
  walk(from, to, STEPS[interval], 1_000)
)
const covered = vi.fn(async () => ({}))
const history = vi.fn(
  async (_network: string, _id: string, interval: string, from: number, to: number) =>
    walk(from, to, STEPS[interval], 1)
)
let source: { key: MarketKey; fills: boolean } | null = { key: LENT, fills: true }

vi.mock("@/server/trade/candle-store", () => ({
  loadStoredCandles: (...args: [string, string, number, number]) => stored(...args),
  ensureCandleCoverage: () => covered(),
}))
vi.mock("@/server/trade/trend-line-candles", () => ({
  trendLineSource: async () => source,
  closedThrough: (_key: string, interval: string, now: number) =>
    Math.floor(now / STEPS[interval]) * STEPS[interval],
}))
vi.mock("@/server/trade/history-source", () => ({
  resolveHistorySource: async () => source?.key ?? null,
}))
vi.mock("@/server/protocols/market-catalog", () => ({
  loadRawMarketCatalog: async () => ({ rows: [{ key: BTC, category: "crypto" }] }),
}))
vi.mock("@/server/protocols/registry", () => ({
  getProtocol: () => ({ markets: { history, historyFloor: () => 0 } }),
}))

const { backtestVwap, backtestVwapFrom, loadVwapCandles, loadVwapForRun } =
  await import("@/server/trade/vwap-candles")

beforeEach(() => {
  source = { key: LENT, fills: true }
  stored.mockClear()
  history.mockClear()
})

describe("where VWAP's candles come from", () => {
  it("reads one source for a coin, whichever chart asks", async () => {
    const lent = await loadVwapCandles({
      marketKey: BTC,
      interval: "5m",
      from: NOW - 3 * DAY,
      now: NOW,
    })
    expect(lent.source).toBe("stored")
    expect(history).not.toHaveBeenCalled()
    expect(new Set(stored.mock.calls.map(([key]) => key))).toEqual(new Set([LENT]))
    expect(Math.min(...lent.bars.map((bar) => bar.volume))).toBeGreaterThan(400)
    expect(Math.min(...lent.fine!.bars.map((bar) => bar.volume))).toBeGreaterThan(400)

    source = null
    stored.mockClear()
    const own = await loadVwapCandles({
      marketKey: PURR,
      interval: "1h",
      from: NOW - 3 * DAY,
      now: NOW,
    })
    expect(own.source).toBe("recent")
    expect(stored).not.toHaveBeenCalled()
    expect(Math.max(...own.bars.map((bar) => bar.volume))).toBeLessThan(2)
  })

  it("never reads a stock from Dukascopy on a live chart", async () => {
    source = { key: "dukascopy:mainnet:AAPL.US/USD" as MarketKey, fills: true }
    const own = await loadVwapCandles({
      marketKey: PURR,
      interval: "15m",
      from: NOW - 2 * DAY,
      now: NOW,
    })
    expect(own.source).toBe("recent")
    expect(stored).not.toHaveBeenCalled()
  })
})

describe("candles that aren't there", () => {
  const read = (now: number) =>
    loadVwapCandles({ marketKey: PURR, interval: "15m", from: now - DAY, now })

  it("doesn't count a newest candle the exchange hasn't published", async () => {
    source = null
    // A day later, so nothing is left over from the tests above.
    const now = NOW + DAY
    const closed = Math.floor(now / QUARTER) * QUARTER
    history.mockImplementationOnce(async (_network, _id, interval, from, to) =>
      walk(from, to - QUARTER, STEPS[interval], 1)
    )
    expect((await read(now)).through).toBe(closed - QUARTER)
    // It wasn't kept, so the next look finds the candle.
    expect((await read(now + 1_000)).through).toBe(closed)
    // Two minutes on, a missing candle means nothing traded in it.
    history.mockImplementationOnce(async (_network, _id, interval, from, to) =>
      walk(from, to - QUARTER, STEPS[interval], 1)
    )
    expect((await read(now + QUARTER + 2 * MINUTE)).through).toBe(closed + QUARTER)
  })

  it("tells a run when a line's period starts before the candles do", async () => {
    source = null
    const now = NOW + 2 * DAY
    const opens = walk(now - 2 * DAY, now, HOUR, 1).map((bar) => bar.openTime)
    const run = (arrowLine: string) =>
      loadVwapForRun({
        marketKey: PURR,
        interval: "1h",
        opens,
        settings: readVwapSettings({ arrowLine }),
        now,
      })
    expect((await run("day")).short).toBe(false)
    // About ten days of candles don't reach the 1st from the 26th.
    expect((await run("month")).short).toBe(true)
  })
})

describe("the same arrows everywhere", () => {
  // Every kind of arrow and every check, so nothing is judged by one road only.
  const params = {
    arrows: true,
    arrowKind: "both",
    secondClose: true,
    skipQuiet: true,
    byPercent: true,
    agreeWeek: true,
  }

  it.each(["5m", "15m", "1h"] as const)(
    "on the chart, in a backtest and in a live run, on %s",
    async (interval) => {
      const step = STEPS[interval]
      const from = NOW - 14 * DAY
      const candles = walk(from, NOW, step, 7)
      const opens = candles.map((bar) => bar.openTime)
      const indicators = defaultIndicatorSettings()
      indicators[VWAP] = {
        ...indicators[VWAP],
        on: true,
        params: { ...indicators[VWAP].params, ...params },
      }
      const settings = readVwapSettings(indicators[VWAP].params)
      const lines = vwapTradeLines(settings)
      const deep = backtestVwapFrom(settings, opens[0])

      const loaded = await loadVwapCandles({
        marketKey: BTC,
        interval,
        from: deep,
        now: NOW,
      })
      const chart = vwapReading(
        opens,
        interval,
        loaded,
        vwapTracks(loaded, settings.maths, lines)
      )
      const live = await loadVwapForRun({
        marketKey: BTC,
        interval,
        opens,
        settings,
        now: NOW,
      })
      // A backtest's own candles are the source's.
      const test = await backtestVwap({
        marketKey: BTC,
        source: LENT,
        interval,
        bars: walk(from, NOW, step, 1_000),
        settings,
        to: Math.floor(NOW / step) * step,
      })

      const drawn = indicatorPaint(indicators, candles, {
        zone: "UTC",
        interval,
        vwap: chart,
        trades: true,
      }).marks.map((mark) => mark.time)
      const onChart = indicatorSignals(indicators, candles, chart)
      expect(onChart.length).toBeGreaterThan(2)
      expect([...drawn].sort((a, b) => a - b)).toEqual(onChart.map((one) => one.time))
      expect(indicatorSignals(indicators, candles, live.reading)).toEqual(onChart)
      expect(indicatorSignals(indicators, candles, test!.reading)).toEqual(onChart)

      // A backtest's chart has only the window, and shows every arrow in it.
      const cut = candles.findIndex(
        (bar) => bar.openTime === onChart[1].time
      )
      const windowed = indicatorPaint(indicators, candles.slice(cut), {
        zone: "UTC",
        interval,
        vwap: { ...test!.reading, before: candles.slice(0, cut) },
        trades: true,
      })
      expect(windowed.marks.map((mark) => mark.time)).toEqual(
        onChart.slice(1).map((one) => one.time)
      )
      expect(
        Math.min(...windowed.lines.flatMap((line) => line.points.map((p) => p.time)))
      ).toBeGreaterThanOrEqual(candles[cut].openTime)
    }
  )
})
