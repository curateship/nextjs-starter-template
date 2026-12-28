import { describe, expect, it } from "vitest"

import {
  drawTrendLinePair,
  drawTrendLinePartner,
  isSameTrendLine,
  trendLineKey,
  trendLinePrice,
  trendLineTurns,
  trendLineWindow,
  usualCandle,
  type DrawnTrendLine,
  type TrendLineCandle,
  type TrendLineRules,
} from "./trend-lines"
import fixture from "./trend-lines.fixture.json"

const HOUR = 3_600_000

/** The settings the original code had built in. It knew nothing of volume. */
const RULES: TrendLineRules = {
  lookback: 150,
  turn: 4,
  through: "wicks",
  ignoreCrashWicks: false,
  strongVolume: 0,
  fewestTouches: 2,
  weakDistance: Infinity,
  farthest: Infinity,
}

function draw(
  candles: readonly TrendLineCandle[],
  end: number,
  rules: TrendLineRules = RULES
) {
  const window = trendLineWindow(candles, end, rules)
  return window && drawTrendLinePair(window)
}

const series = fixture.series.map((one) => ({
  ...one,
  candles: one.candles.map(([open, high, low, close], index) => ({
    openTime: one.start + index * one.step,
    open,
    high,
    low,
    close,
    volume: 1,
  })),
}))

const btc = series[0].candles
/** A candle with a strong line on both sides, and another top to swap to. */
const BOTH = btc.findIndex((_, end) => {
  const window = trendLineWindow(btc, end, RULES)
  if (!window) return false
  const pair = drawTrendLinePair(window)
  if (!pair?.top || !pair.bottom) return false
  const gone = [trendLineKey("top", pair.top)]
  return drawTrendLinePartner(window, "top", pair.bottom, gone) !== null
})

describe("the lines against the code they were ported from", () => {
  it("picks the same points on every saved window", () => {
    let lines = 0
    let tooSteep = 0
    for (const { coin, candles, answers } of series) {
      for (const [end, ...points] of answers) {
        const pair = draw(candles, end)
        if (points.length === 0) expect(pair, `${coin} at ${end}`).toBeNull()
        const [top, bottom] = [points.slice(0, 2), points.slice(2)]
        for (const [side, theirs] of [["top", top], ["bottom", bottom]] as const) {
          if (theirs.length === 0) continue
          const line = pair?.[side]
          // The original drew steep lines too, which are left out here.
          if (!line) {
            tooSteep += 1
            continue
          }
          expect(
            [line.from.time, line.to.time],
            `${coin} ${side} at ${end}`
          ).toEqual(theirs.map((index) => candles[index].openTime))
          lines += 1
        }
      }
    }
    expect(lines).toBeGreaterThan(400)
    expect(tooSteep).toBeLessThan(lines / 10)
  })

  it("never reads a candle after the one it draws at", () => {
    const spoiled = btc.map((candle, index) =>
      index <= 200 ? candle : { ...candle, high: 1e9, low: 1, close: 5e8 }
    )
    expect(draw(spoiled, 200)).toEqual(draw(btc, 200))
  })
})

describe("prices that do not move", () => {
  const flat = Array.from({ length: 500 }, (_, index) => ({
    openTime: index * HOUR,
    open: 5,
    high: 5,
    low: 5,
    close: 5,
    volume: 1,
  }))
  const rules = { ...RULES, lookback: 500, turn: 10 }

  it("draws nothing, at once", () => {
    const started = performance.now()
    expect(draw(flat, 499, rules)).toBeNull()
    expect(performance.now() - started).toBeLessThan(50)
  })

  it("gives up at once when only the newest candles moved", () => {
    // The usual candle is above 0 here, so only the cap on lines stops it.
    const woken = flat.map((candle, index) =>
      index < 499 ? candle : { ...candle, high: 5.1, low: 4.9 }
    )
    const started = performance.now()
    expect(draw(woken, 499, rules)).toBeNull()
    expect(performance.now() - started).toBeLessThan(50)
  })
})

describe("the settings", () => {
  it("draws nothing with fewer candles than it looks back on", () => {
    expect(draw(btc, 148)).toBeNull()
    expect(draw(btc, 149)).not.toBeNull()
  })

  it("runs a line through closes when asked", () => {
    const pair = draw(btc, 200, { ...RULES, through: "closes" })!
    const from = btc.find((c) => c.openTime === pair.top!.from.time)!
    expect(pair.top!.from.price).toBe(from.close)
  })

  it("cuts a crash wick back to the body", () => {
    const usual = 1_000
    const quiet = btc.map((candle, index) =>
      index === 120
        ? { ...candle, low: Math.min(candle.open, candle.close) - 20 * usual }
        : candle
    )
    const atCrash = (ignoreCrashWicks: boolean) =>
      trendLineWindow(quiet, 200, { ...RULES, ignoreCrashWicks })!.prices
        .bottom[120 - 51]
    expect(atCrash(false)).toBe(quiet[120].low)
    expect(atCrash(true)).toBe(Math.min(quiet[120].open, quiet[120].close))
  })

  it("leaves out only the weak line of a pair", () => {
    let halves = 0
    for (const { candles } of series) {
      for (let end = 149; end < candles.length; end += 10) {
        const all = draw(candles, end)
        const strong = draw(candles, end, { ...RULES, weakDistance: 5 })
        for (const side of ["top", "bottom"] as const) {
          if (strong?.[side]) expect(strong[side]).toEqual(all![side])
        }
        if (strong && (!strong.top || !strong.bottom)) halves += 1
      }
    }
    expect(halves).toBeGreaterThan(0)
  })

  it("calls a line with too few touches weak", () => {
    for (const { candles } of series) {
      const pair = draw(candles, 300, {
        ...RULES,
        fewestTouches: 4,
      })
      for (const line of [pair?.top, pair?.bottom]) {
        if (line) expect(line.touches.length).toBeGreaterThanOrEqual(4)
      }
    }
  })
})

describe("the volume a high or low needs", () => {
  /**
   * Flat at 100, with two lows and a high between them. A candle with its own
   * volume also moves price.
   */
  const lows = { 30: 90, 60: 92 } as Record<number, number>
  const chart = (strong: Record<number, number>, length = 70) =>
    Array.from({ length }, (_, index) => {
      const up = index - 1 in lows || index - 2 in lows || index % 2 === 0
      const move = index in strong ? 3 : 1
      return {
        openTime: index * HOUR,
        open: up ? 100 : 100 + move,
        close: up ? 100 + move : 100,
        high: index === 45 ? 112 : 103,
        low: lows[index] ?? 98,
        volume: strong[index] ?? 10,
      }
    })
  const bottomOf = (candles: TrendLineCandle[]) => {
    const window = trendLineWindow(candles, candles.length - 1, {
      ...RULES,
      lookback: 50,
      strongVolume: 1.5,
    })
    return window && drawTrendLinePartner(window, "bottom", null)
  }

  it("uses a low only once price was pushed off it on strong volume", () => {
    const both = bottomOf(chart({ 31: 16, 61: 16 }))
    expect([both?.from.price, both?.to.price]).toEqual([90, 92])
    expect(bottomOf(chart({ 31: 16, 61: 14 }))).toBeNull()
    // Selling on strong volume is no push up.
    expect(bottomOf(chart({ 31: 16, 63: 16 }))).toBeNull()
  })

  it("does not mind how old the low is", () => {
    expect(bottomOf(chart({ 31: 16, 61: 16 }, 62))?.to.price).toBe(92)
    expect(bottomOf(chart({ 31: 16 }, 78))).toBeNull()
  })

  it("needs the candle to move price, not only to be busy", () => {
    const busy = chart({ 31: 16, 61: 16 })
    busy[61] = { ...busy[61], close: busy[61].open + 1 }
    expect(bottomOf(busy)).toBeNull()
  })

  it("asks only for the move where nobody records volume", () => {
    const silent = (moves: Record<number, number>) =>
      chart(moves).map((candle) => ({ ...candle, volume: 0 }))
    expect(bottomOf(silent({ 31: 1, 61: 1 }))?.to.price).toBe(92)
    expect(bottomOf(silent({ 31: 1 }))).toBeNull()
  })
})

describe("the next best line", () => {
  it("never offers a line that was swapped away, and runs out", () => {
    const window = trendLineWindow(btc, BOTH, RULES)!
    const { top, bottom } = drawTrendLinePair(window)!
    const gone = [trendLineKey("top", top!)]
    for (;;) {
      const next = drawTrendLinePartner(window, "top", bottom, gone)
      if (!next) break
      const key = trendLineKey("top", next)
      expect(gone).not.toContain(key)
      expect(trendLinePrice(next, btc[BOTH].openTime)).toBeGreaterThan(
        trendLinePrice(bottom!, btc[BOTH].openTime)
      )
      gone.push(key)
    }
    expect(gone.length).toBeGreaterThan(1)
  })

  it("reaches farther only when asked", () => {
    const apart = (line: DrawnTrendLine, end: number) =>
      Math.abs(trendLinePrice(line, btc[end].openTime) - btc[end].close) /
      usualCandle(btc, end)
    let farther = 0
    for (let end = 299; end < btc.length; end += 1) {
      const window = trendLineWindow(btc, end, {
        ...RULES,
        weakDistance: 5,
        farthest: 8,
      })!
      const near = drawTrendLinePartner(window, "bottom", null)
      if (near) expect(apart(near, end)).toBeLessThanOrEqual(5)
      const far = drawTrendLinePartner(window, "bottom", null, [], true)
      if (far) expect(apart(far, end)).toBeLessThanOrEqual(8)
      if (far && !near) farther += 1
    }
    expect(farther).toBeGreaterThan(0)
  })

  it("lets the lines spread apart only when asked", () => {
    let spread = 0
    for (let end = 299; end < btc.length; end += 1) {
      const window = trendLineWindow(btc, end, RULES)!
      const top = drawTrendLinePartner(window, "top", null)
      const widens = (farther: boolean) => {
        const bottom =
          top && drawTrendLinePartner(window, "bottom", top, [], farther)
        if (!bottom) return false
        const gap = (time: number) =>
          trendLinePrice(top, time) - trendLinePrice(bottom, time)
        const start = Math.max(top.from.time, bottom.from.time)
        return gap(btc[end].openTime) > 1.1001 * gap(start)
      }
      expect(widens(false)).toBe(false)
      if (widens(true)) spread += 1
    }
    expect(spread).toBeGreaterThan(0)
  })

  it("finds the same line the pair had when nothing was swapped", () => {
    const window = trendLineWindow(btc, BOTH, RULES)!
    const { top, bottom } = drawTrendLinePair(window)!
    expect(drawTrendLinePartner(window, "top", bottom)).toEqual(top)
  })
})

describe("a line that is already drawn", () => {
  const line = {
    from: { time: 0, price: 100 },
    to: { time: 10 * HOUR, price: 110 },
  }
  const shape = (by: number) => ({
    kind: "trendline" as const,
    from: { time: 0, price: 100 + by },
    to: { time: 10 * HOUR, price: 110 + by },
  })

  it("matches within half a usual candle at both ends", () => {
    expect(isSameTrendLine(line, shape(0.9), 20 * HOUR, 2)).toBe(true)
    expect(isSameTrendLine(line, shape(1.1), 20 * HOUR, 2)).toBe(false)
  })

  it("does not match a line that only crosses it", () => {
    const crossing = { ...shape(0), to: { time: 10 * HOUR, price: 105 } }
    expect(isSameTrendLine(line, crossing, 20 * HOUR, 2)).toBe(false)
  })

  it("never matches a level", () => {
    expect(isSameTrendLine(line, { kind: "level", price: 100 }, 0, 50)).toBe(
      false
    )
  })
})

describe("the points a hand-drawn line snaps to", () => {
  it("offers every point the lines were drawn through", () => {
    const points = trendLineTurns(btc.slice(0, BOTH + 1), RULES)
    const pair = draw(btc, BOTH)!
    for (const point of [pair.top!.from, pair.top!.to, pair.bottom!.from]) {
      expect(points).toContainEqual(point)
    }
  })
})
