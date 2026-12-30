import { describe, expect, it } from "vitest"

import {
  VWAP_SETUPS,
  readVwapSettings,
  vwapChartLines,
  vwapChartReach,
  vwapIndicator,
  vwapNotes,
} from "@/lib/trade/indicators/vwap"
import type { IndicatorParams } from "@/lib/trade/indicators/contract"
import type { VwapCandles } from "@/lib/trade/vwap"

const DAY = 86_400_000
const NOW = Date.UTC(2026, 11, 24, 12)

const candles = (extra: Partial<VwapCandles>): VwapCandles => ({
  bars: [{ openTime: NOW - 900_000, high: 1, low: 1, close: 1, volume: 1 }],
  barMs: 900_000,
  loadedFrom: NOW - 10 * DAY,
  through: NOW,
  fine: null,
  stock: false,
  source: "recent",
  ...extra,
})
const ready = (extra: Partial<VwapCandles> = {}, from = NOW - 40 * DAY) => ({
  status: "ready" as const,
  from,
  candles: candles(extra),
})

describe("why a VWAP line isn't on the chart", () => {
  it("asks for nothing on 1d with the starting settings, and says why", () => {
    expect(vwapChartLines(readVwapSettings({}), "1d")).toEqual([])
    expect(vwapNotes({}, "1d", null)).toEqual([
      "The day line is off on 1d. Change it under Timeframes.",
    ])
    expect(vwapNotes({}, "1w", null)).toHaveLength(1)
  })

  it("names a line whose first candle isn't there", () => {
    const month = { dayLine: false, monthLine: true }
    expect(vwapNotes(month, "4h", ready())[0]).toContain(
      "The month line can't be drawn yet"
    )
    // The month line was just switched on, and only the day's candles are here.
    expect(
      vwapNotes(month, "4h", ready({ source: "stored" }, NOW - 10 * DAY))
    ).toEqual(["The month line's candles are still loading."])
    // A coin listed this month.
    expect(
      vwapNotes(month, "4h", ready({ source: "stored" }))[0]
    ).toContain("This market's candles start after it.")
  })

  it("says a coin without volume gets a plain average", () => {
    expect(vwapNotes({}, "1h", ready({ source: "recorded" }))[0]).toContain(
      "no recorded volume"
    )
  })
})

describe("how far back a chart reads", () => {
  it("doesn't make the lines wait for the arrows' long history", () => {
    const reach = (params: IndicatorParams) => {
      const { first, all } = vwapChartReach(readVwapSettings(params), "4h", NOW)
      return [(NOW - first) / DAY, (NOW - all) / DAY].map(Math.round)
    }
    const [plain, plainAll] = reach({})
    expect(plainAll).toBe(plain)
    expect(plain).toBeLessThan(20)
    for (const key of ["arrows", "rollingLine"]) {
      const [first, all] = reach({ [key]: true })
      expect(first).toBe(plain)
      expect(all).toBeGreaterThan(200)
    }
  })
})

describe("the settings window", () => {
  const context = { zone: "UTC", interval: "1h" } as const

  it("hides settings that do nothing", () => {
    const shows = (key: string, params = {}, trades = false) =>
      vwapIndicator.shows!(key, params, { ...context, trades })
    expect(shows("nearSpread")).toBe(false)
    expect(shows("nearSpread", { nearBands: true, bandKind: "spread" })).toBe(true)
    expect(shows("startTime", { dayStart: "custom" })).toBe(true)
    // An automation trades every arrow, and draws nothing else.
    expect(shows("arrows", {}, true)).toBe(false)
    expect(shows("nearBands", {}, true)).toBe(false)
  })

  it("has setups that never touch the arrows' switch or the look", () => {
    const look = vwapIndicator.groups.find(({ title }) => title === "Look")!.keys
    const known = new Set(vwapIndicator.fields.map(({ key }) => key))
    for (const { params } of VWAP_SETUPS) {
      for (const key of Object.keys(params)) {
        expect(known.has(key)).toBe(true)
        expect([...look, "arrows"]).not.toContain(key)
      }
    }
  })
})
