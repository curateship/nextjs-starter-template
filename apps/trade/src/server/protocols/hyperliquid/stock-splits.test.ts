import type { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { CandleBar } from "@/lib/protocols/contracts"
import { createTestDatabase, type TestDatabase } from "@/server/test-support"
import { tradeCandleSplits, tradeCandles } from "@/server/trade/schema"
import {
  forgetStockSplitChecks,
  hyperliquidBarsInTodaysUnits,
} from "@/server/protocols/hyperliquid/stock-splits"

/**
 * SanDisk's eight-for-one split on 20 Nov 2026, from Hyperliquid's own bars
 * as they were read on 9 Dec 2026: SNDK sat at $753.69 until 00:59 UTC and
 * opened at $92.58 at 01:00. Every timeframe must come back in today's units
 * with one split on record.
 */

const HOUR = 3_600_000
const t = (iso: string) => Date.parse(`${iso}Z`)
const SPLIT_HOUR = t("2026-11-20T01:00")

function bar(openTime: number, o: number, h: number, l: number, c: number): CandleBar {
  return { openTime, open: o, high: h, low: l, close: c, volume: 1 }
}

/** The daily bars Hyperliquid sent, 30 Oct to 9 Dec 2026. */
const DAILY: CandleBar[] = (
  [
    ["2026-10-30", 1280.6, 1318.3, 1115.7, 1157.7],
    ["2026-10-31", 1158.1, 1165.1, 1140.9, 1151.6],
    ["2026-11-01", 1151.5, 1176.5, 1149.0, 1171.4],
    ["2026-11-02", 1171.7, 1197.2, 1068.5, 1094.2],
    ["2026-11-03", 1094.6, 1153.4, 1074.6, 1133.9],
    ["2026-11-04", 1134.4, 1147.1, 1015.6, 1029.6],
    ["2026-11-05", 1029.6, 1029.6, 793.61, 809.84],
    ["2026-11-06", 810.09, 912.25, 810.09, 837.44],
    ["2026-11-07", 837.44, 845.8, 825.47, 835.68],
    ["2026-11-08", 835.62, 857.73, 804.96, 817.64],
    ["2026-11-09", 817.52, 904.19, 791.41, 896.73],
    ["2026-11-10", 896.34, 915.49, 827.31, 870.93],
    ["2026-11-11", 871.14, 1011.1, 868.76, 954.55],
    ["2026-11-12", 954.68, 977.71, 871.0, 955.82],
    ["2026-11-13", 955.7, 967.1, 849.51, 867.31],
    ["2026-11-14", 867.35, 870.77, 830.34, 847.98],
    ["2026-11-15", 848.11, 886.76, 834.97, 879.07],
    ["2026-11-16", 879.19, 886.52, 795.88, 814.67],
    ["2026-11-17", 813.91, 852.0, 750.61, 838.15],
    ["2026-11-18", 837.16, 845.14, 754.54, 783.23],
    ["2026-11-19", 783.03, 846.87, 751.08, 753.69],
    ["2026-11-20", 92.583, 103.2, 78.279, 80.844],
    ["2026-11-21", 80.919, 81.63, 77.676, 80.956],
    ["2026-11-22", 80.975, 84.779, 79.954, 84.131],
    ["2026-11-23", 84.238, 100.61, 81.068, 88.118],
    ["2026-11-24", 88.074, 90.016, 75.0, 77.245],
    ["2026-11-25", 77.224, 77.759, 67.039, 74.737],
    ["2026-11-26", 74.643, 76.942, 73.988, 74.791],
    ["2026-11-27", 74.798, 86.482, 74.268, 85.49],
    ["2026-11-28", 85.446, 86.088, 84.769, 85.423],
    ["2026-11-29", 85.423, 91.105, 85.263, 88.975],
    ["2026-11-30", 88.965, 94.442, 87.212, 90.294],
    ["2026-12-01", 90.305, 94.145, 85.3, 91.128],
    ["2026-12-02", 91.103, 92.799, 86.065, 87.632],
    ["2026-12-03", 87.7, 107.57, 87.554, 106.58],
    ["2026-12-04", 106.55, 107.72, 94.017, 98.359],
    ["2026-12-05", 98.271, 105.6, 97.465, 103.46],
    ["2026-12-06", 103.46, 107.95, 103.15, 103.95],
    ["2026-12-07", 103.92, 104.28, 88.37, 89.495],
    ["2026-12-08", 89.5, 94.163, 86.03, 87.798],
  ] as const
).map(([day, o, h, l, c]) => bar(t(`${day}T00:00`), o, h, l, c))

/** The real hours either side of the split; the rest of both days held flat. */
const REAL_HOURS: Record<string, [number, number, number, number]> = {
  "2026-11-19T18:00": [772.37, 779.0, 766.6, 770.04],
  "2026-11-19T19:00": [770.55, 777.32, 764.37, 766.0],
  "2026-11-19T20:00": [765.64, 769.52, 754.15, 755.62],
  "2026-11-19T21:00": [755.44, 758.41, 751.08, 753.69],
  "2026-11-19T22:00": [753.69, 753.69, 753.69, 753.69],
  "2026-11-19T23:00": [753.69, 753.69, 753.69, 753.69],
  "2026-11-20T00:00": [753.69, 753.69, 753.69, 753.69],
  "2026-11-20T01:00": [92.583, 103.2, 90.0, 91.95],
  "2026-11-20T02:00": [92.19, 93.0, 90.45, 92.261],
  "2026-11-20T03:00": [92.24, 92.47, 91.0, 91.653],
}
const HOURS: CandleBar[] = Array.from({ length: 48 }, (_, index) => {
  const openTime = t("2026-11-19T00:00") + index * HOUR
  const iso = new Date(openTime).toISOString().slice(0, 16)
  const real = REAL_HOURS[iso]
  if (real) return bar(openTime, ...real)
  return openTime < SPLIT_HOUR
    ? bar(openTime, 772, 772, 772, 772)
    : bar(openTime, 91.6, 91.6, 91.6, 91.6)
})

/** Four-hour bars added up from the hours, as Hyperliquid's own are. */
const FOUR_HOURS: CandleBar[] = Array.from({ length: 12 }, (_, index) => {
  const openTime = t("2026-11-19T00:00") + index * 4 * HOUR
  const inside = HOURS.filter(
    (hour) => hour.openTime >= openTime && hour.openTime < openTime + 4 * HOUR
  )
  return bar(
    openTime,
    inside[0].open,
    Math.max(...inside.map((hour) => hour.high)),
    Math.min(...inside.map((hour) => hour.low)),
    inside[inside.length - 1].close
  )
})

const BY_INTERVAL: Record<string, CandleBar[]> = { "1h": HOURS, "4h": FOUR_HOURS, "1d": DAILY }
const categories: Record<string, string> = { "xyz:SNDK": "stocks", "xyz:EUR": "forex" }

vi.mock("@/server/protocols/hyperliquid/candles", () => ({
  fetchHyperliquidCandleHistory: async (
    _network: string,
    _marketId: string,
    interval: string,
    from: number,
    to: number
  ) =>
    (BY_INTERVAL[interval] ?? []).filter((one) => one.openTime >= from && one.openTime < to),
}))

vi.mock("@/server/protocols/hyperliquid/markets", () => ({
  fetchHyperliquidMarkets: async () => ({
    rows: Object.entries(categories).map(([marketId, category]) => ({ marketId, category })),
  }),
}))

let client: PGlite
let db: TestDatabase

beforeEach(async () => {
  ;({ client, db } = await createTestDatabase())
  forgetStockSplitChecks()
})

afterEach(async () => {
  await client.close()
})

const fold = (marketId: string, interval: "1h" | "4h" | "1d", bars: CandleBar[]) =>
  hyperliquidBarsInTodaysUnits("mainnet", marketId, interval, bars)

describe("SanDisk's eight-for-one split on Hyperliquid", () => {
  it("records one split of 8 at 01:00 UTC on 20 Nov", async () => {
    await fold("xyz:SNDK", "1h", HOURS)
    await fold("xyz:SNDK", "4h", FOUR_HOURS)
    forgetStockSplitChecks()
    await fold("xyz:SNDK", "1d", DAILY)

    const splits = await db.select().from(tradeCandleSplits)
    expect(splits).toHaveLength(1)
    expect(splits[0]).toMatchObject({
      marketKey: "hyperliquid:mainnet:xyz:SNDK",
      at: SPLIT_HOUR,
      ratio: 8,
    })
  })

  it("leaves no hour at the old price, the frozen midnight hour included", async () => {
    const hours = await fold("xyz:SNDK", "1h", HOURS)
    expect(Math.max(...hours.map((hour) => hour.high))).toBeLessThan(110)
    const midnight = hours.find((hour) => hour.openTime === t("2026-11-20T00:00"))
    expect(midnight?.close).toBeCloseTo(753.69 / 8, 6)
    // The first hour in the new units is left as it traded.
    const first = hours.find((hour) => hour.openTime === SPLIT_HOUR)
    expect(first?.open).toBe(92.583)
  })

  it("rebuilds the four-hour bar that holds the split from its hours", async () => {
    const fours = await fold("xyz:SNDK", "4h", FOUR_HOURS)
    expect(Math.max(...fours.map((four) => four.high))).toBeLessThan(110)
    const holding = fours.find((four) => four.openTime === t("2026-11-20T00:00"))
    expect(holding).toMatchObject({ high: 103.2, low: 90.0, close: 91.653 })
    expect(holding?.open).toBeCloseTo(753.69 / 8, 6)
  })

  it("draws the daily bars without the cliff", async () => {
    const days = await fold("xyz:SNDK", "1d", DAILY)
    expect(Math.max(...days.map((day) => day.high))).toBeLessThan(200)
    const before = days.find((day) => day.openTime === t("2026-11-19T00:00"))
    expect(before?.close).toBeCloseTo(753.69 / 8, 6)
    const after = days.find((day) => day.openTime === t("2026-12-08T00:00"))
    expect(after?.close).toBe(87.798)
  })

  it("folds bars a backtest already stored under the market", async () => {
    const key = "hyperliquid:mainnet:xyz:SNDK"
    await db.insert(tradeCandles).values(
      FOUR_HOURS.map((four) => ({ marketKey: key, interval: "4h" as const, ...four }))
    )
    await fold("xyz:SNDK", "4h", FOUR_HOURS)

    const stored = await db.select().from(tradeCandles)
    expect(Math.max(...stored.map((row) => row.high))).toBeLessThan(110)
    const holding = stored.find((row) => row.openTime === t("2026-11-20T00:00"))
    expect(holding?.close).toBe(91.653)
  })

  it("leaves a market that is not a stock as it came", async () => {
    const days = await fold("xyz:EUR", "1d", DAILY)
    expect(days).toBe(DAILY)
    expect(await db.select().from(tradeCandleSplits)).toHaveLength(0)
  })

  it("leaves a main-exchange coin alone without looking", async () => {
    const days = await fold("BTC", "1d", DAILY)
    expect(days).toBe(DAILY)
  })
})

