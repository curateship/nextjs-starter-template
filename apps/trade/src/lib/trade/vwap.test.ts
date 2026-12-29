import { describe, expect, it } from "vitest"

import {
  groupVwapLevels,
  vwapAt,
  vwapLevels,
  vwapPeriodAt,
  vwapReading,
  vwapTracks,
  type VwapBar,
  type VwapCandles,
  type VwapMaths,
} from "@/lib/trade/vwap"

const MINUTE = 60_000
const QUARTER = 15 * MINUTE
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
/** Monday. */
const MONDAY = Date.UTC(2026, 11, 21)

const MIDNIGHT: VwapMaths = {
  zone: "UTC",
  startMinute: 0,
  lengthMinutes: null,
  stockHours: true,
  volumeCap: null,
}

const bar = (openTime: number, price: number, volume: number): VwapBar => ({
  openTime,
  high: price,
  low: price,
  close: price,
  volume,
})

const candlesOf = (
  bars: VwapBar[],
  extra: Partial<VwapCandles> = {}
): VwapCandles => ({
  bars,
  barMs: QUARTER,
  loadedFrom: bars[0].openTime,
  through: bars.at(-1)!.openTime + QUARTER,
  fine: null,
  stock: false,
  source: "stored",
  ...extra,
})

/** A made-up walk, the same one every time. */
function walk(from: number, count: number, step = QUARTER, start = 100) {
  let price = start
  return Array.from({ length: count }, (_, index): VwapBar => {
    price *= 1 + Math.sin(index * 1.7) * 0.004 + Math.cos(index * 0.3) * 0.002
    return {
      openTime: from + index * step,
      high: price * 1.003,
      low: price * 0.996,
      close: price,
      volume: 50 + 40 * Math.sin(index * 0.9),
    }
  })
}

describe("the sum", () => {
  it("counts busy candles for more", () => {
    const candles = candlesOf([bar(MONDAY, 10, 100), bar(MONDAY + QUARTER, 12, 300)])
    const { day } = vwapTracks(candles, MIDNIGHT, ["day"])
    expect(vwapAt(day!, MONDAY + 2 * QUARTER)?.value).toBeCloseTo(11.5, 12)
  })

  it("matches adding every candle up again, on all four lines", () => {
    const bars = walk(MONDAY - 40 * DAY, 41 * 96)
    const candles = candlesOf(bars)
    const tracks = vwapTracks(candles, MIDNIGHT, ["day", "week", "month", "rolling"])
    const now = candles.through - 5 * QUARTER
    const starts = {
      day: MONDAY,
      week: MONDAY,
      month: Date.UTC(2026, 11, 1),
      rolling: now - DAY,
    }
    for (const line of ["day", "week", "month", "rolling"] as const) {
      const used = bars.filter(
        (one) => one.openTime >= starts[line] && one.openTime < now
      )
      const volume = used.reduce((sum, one) => sum + one.volume, 0)
      const middle = (one: VwapBar) => (one.high + one.low + one.close) / 3
      const value =
        used.reduce((sum, one) => sum + middle(one) * one.volume, 0) / volume
      const spread = Math.sqrt(
        used.reduce((sum, one) => sum + (middle(one) - value) ** 2 * one.volume, 0) /
          volume
      )
      const got = vwapAt(tracks[line]!, now)!
      expect(got.value).toBeCloseTo(value, 8)
      expect(got.spread).toBeCloseTo(spread, 6)
    }
  })

  it("limits a freak candle to so many times the 20 before it", () => {
    const bars = Array.from({ length: 21 }, (_, index) =>
      bar(MONDAY + index * QUARTER, 100, 10)
    )
    bars[20] = bar(MONDAY + 20 * QUARTER, 200, 10_000)
    const candles = candlesOf(bars, { loadedFrom: MONDAY - DAY })
    const at = MONDAY + 21 * QUARTER
    const capped = vwapTracks(candles, { ...MIDNIGHT, volumeCap: 5 }, ["day"])
    expect(vwapAt(capped.day!, at)?.value).toBeCloseTo((200 * 100 + 50 * 200) / 250, 8)
    const free = vwapTracks(candles, MIDNIGHT, ["day"])
    expect(vwapAt(free.day!, at)?.value).toBeGreaterThan(190)
  })
})

describe("when a line restarts", () => {
  const newYork: VwapMaths = {
    ...MIDNIGHT,
    zone: "America/New_York",
    startMinute: 570,
    lengthMinutes: 390,
  }

  it("opens a stock's day at 09:30 New York in January and in July", () => {
    const winter = vwapPeriodAt("day", Date.UTC(2026, 0, 14, 16), MIDNIGHT, true)
    expect(winter.start).toBe(Date.UTC(2026, 0, 14, 14, 30))
    expect(winter.end).toBe(Date.UTC(2026, 0, 14, 21))
    const summer = vwapPeriodAt("day", Date.UTC(2026, 6, 15, 16), MIDNIGHT, true)
    expect(summer.start).toBe(Date.UTC(2026, 6, 15, 13, 30))
    expect(summer.end).toBe(Date.UTC(2026, 6, 15, 20))
    const coin = vwapPeriodAt("day", Date.UTC(2026, 6, 15, 16), MIDNIGHT, false)
    expect(coin.start).toBe(Date.UTC(2026, 6, 15))
  })

  it("keeps the open right across the weekend the clocks change", () => {
    const before = vwapPeriodAt("day", Date.UTC(2026, 2, 7, 18), newYork, false)
    const after = vwapPeriodAt("day", Date.UTC(2026, 2, 8, 18), newYork, false)
    expect(before.start).toBe(Date.UTC(2026, 2, 7, 14, 30))
    expect(before.next).toBe(after.start)
    expect(after.start).toBe(Date.UTC(2026, 2, 8, 13, 30))
  })

  it("draws a stock only while New York is open, and nothing on a weekend", () => {
    // Friday 18 to Monday 21 December.
    const friday = MONDAY - 3 * DAY
    const candles = candlesOf(walk(friday - 7 * DAY, 11 * 96), { stock: true })
    const { day, week } = vwapTracks(candles, MIDNIGHT, ["day", "week"])
    expect(vwapAt(day!, friday + 14 * HOUR)).toBeNull()
    expect(vwapAt(day!, friday + 14 * HOUR + 45 * MINUTE)).not.toBeNull()
    expect(vwapAt(day!, friday + 21 * HOUR)).toBeNull()
    // The week line waits overnight where it was, and stops for the weekend.
    const close = vwapAt(week!, friday + 21 * HOUR)?.value
    expect(vwapAt(week!, friday + 23 * HOUR)?.value).toBe(close)
    expect(vwapAt(week!, MONDAY - 6 * HOUR)).toBeNull()
  })

  it("leaves out a period whose start isn't loaded", () => {
    const candles = candlesOf(walk(MONDAY + HOUR, 96 + 20))
    const { day } = vwapTracks(candles, MIDNIGHT, ["day"])
    expect(vwapAt(day!, MONDAY + 20 * HOUR)).toBeNull()
    expect(vwapAt(day!, MONDAY + DAY + 2 * HOUR)).not.toBeNull()
  })

  it("draws a day whose first candle nobody traded in", () => {
    const candles = candlesOf(walk(MONDAY + HOUR, 40), { loadedFrom: MONDAY })
    const { day } = vwapTracks(candles, MIDNIGHT, ["day"])
    expect(vwapAt(day!, MONDAY + 3 * HOUR)).not.toBeNull()
  })
})

describe("a coin with no volume", () => {
  it("gets the plain average, from the first candle there is", () => {
    const candles = candlesOf(
      [10, 20, 60].map((price, index) =>
        bar(MONDAY + HOUR + index * MINUTE, price, 0)
      ),
      { barMs: MINUTE, source: "recorded", through: MONDAY + 2 * HOUR }
    )
    const tracks = vwapTracks(candles, MIDNIGHT, ["day"])
    const reading = vwapReading([MONDAY, MONDAY + HOUR], "1h", candles, tracks)
    expect(reading.lines.day!.value[1]).toBeCloseTo(30, 12)
    expect(reading.lines.day!.plain[1]).toBe(true)
    // A rule can't read it.
    expect(vwapAt(tracks.day!, MONDAY + HOUR + 3 * MINUTE)).toBeNull()
  })
})

describe("what each timeframe reads", () => {
  const minutes = walk(MONDAY - DAY, 2 * 1_440, MINUTE)
  const join = (step: number) => {
    const joined = new Map<number, VwapBar>()
    for (const one of minutes) {
      const openTime = Math.floor(one.openTime / step) * step
      const had = joined.get(openTime)
      joined.set(
        openTime,
        had
          ? {
              openTime,
              high: Math.max(had.high, one.high),
              low: Math.min(had.low, one.low),
              close: one.close,
              volume: had.volume + one.volume,
            }
          : { ...one, openTime }
      )
    }
    return [...joined.values()]
  }
  const through = MONDAY + 12 * HOUR
  const quarters = join(QUARTER).filter((one) => one.openTime < through)

  it("is the same number on every timeframe at a 15m close", () => {
    const values = (["1m", "5m", "15m", "1h", "4h"] as const).map((interval) => {
      const step = { "1m": MINUTE, "5m": 5 * MINUTE, "15m": QUARTER, "1h": HOUR, "4h": 4 * HOUR }[interval]
      const bars = join(step).filter((one) => one.openTime < through)
      const candles = candlesOf(quarters, {
        fine:
          step < QUARTER
            ? { bars, barMs: step, loadedFrom: MONDAY, through }
            : null,
      })
      const reading = vwapReading(
        bars.map((one) => one.openTime),
        interval,
        candles,
        vwapTracks(candles, MIDNIGHT, ["day"])
      )
      return reading.lines.day!.value[bars.length - 1]
    })
    for (const value of values) expect(value).toBe(values[0])
  })

  it("adds 5m candles between two 15m closes, and holds without them", () => {
    const fives = join(5 * MINUTE).filter((one) => one.openTime < through + 10 * MINUTE)
    const opens = fives.map((one) => one.openTime)
    const read = (fine: VwapCandles["fine"]) => {
      const candles = candlesOf(quarters, { fine })
      return vwapReading(opens, "5m", candles, vwapTracks(candles, MIDNIGHT, ["day"]))
    }
    const full = read({
      bars: fives,
      barMs: 5 * MINUTE,
      loadedFrom: MONDAY,
      through: through + 10 * MINUTE,
    })
    const middle = (one: VwapBar) => (one.high + one.low + one.close) / 3
    const used = [
      ...quarters.filter((one) => one.openTime >= MONDAY),
      ...fives.slice(-2),
    ]
    expect(full.lines.day!.value.at(-1)).toBeCloseTo(
      used.reduce((sum, one) => sum + middle(one) * one.volume, 0) /
        used.reduce((sum, one) => sum + one.volume, 0),
      8
    )
    const held = read(null)
    expect(held.lines.day!.value.at(-1)).toBe(held.lines.day!.value.at(-3))
    // Nothing is judged on values that may still change.
    expect(held.judgedFrom).toBe(Number.POSITIVE_INFINITY)
  })

  it("starts the new day on its first 5m candle", () => {
    const early = MONDAY + 5 * MINUTE
    const candles = candlesOf(
      quarters.filter((one) => one.openTime < MONDAY),
      {
        fine: {
          bars: join(5 * MINUTE).filter((one) => one.openTime < early),
          barMs: 5 * MINUTE,
          loadedFrom: MONDAY - DAY,
          through: early,
        },
      }
    )
    const reading = vwapReading(
      [MONDAY - 5 * MINUTE, MONDAY],
      "5m",
      candles,
      vwapTracks(candles, MIDNIGHT, ["day"])
    )
    const first = join(5 * MINUTE).find((one) => one.openTime === MONDAY)!
    expect(reading.lines.day!.startedAt).toEqual([MONDAY - DAY, MONDAY, MONDAY])
    expect(reading.lines.day!.value[1]).toBeCloseTo(
      (first.high + first.low + first.close) / 3,
      8
    )
  })

  it("puts the newest 15m value on the candle that is still open", () => {
    const candles = candlesOf(quarters.slice(0, -3))
    const tracks = vwapTracks(candles, MIDNIGHT, ["day"])
    const opens = [MONDAY, MONDAY + 4 * HOUR, MONDAY + 8 * HOUR]
    const reading = vwapReading(opens, "4h", candles, tracks)
    expect(reading.through).toBeLessThan(MONDAY + 12 * HOUR)
    expect(reading.lines.day!.value[2]).toBe(vwapAt(tracks.day!, reading.through)!.value)
  })

  it("draws nothing after a market has closed for the day", () => {
    const candles = candlesOf(walk(MONDAY, 96), { stock: true, loadedFrom: MONDAY })
    const reading = vwapReading(
      Array.from({ length: 6 }, (_, index) => MONDAY + index * 4 * HOUR),
      "4h",
      candles,
      vwapTracks(candles, MIDNIGHT, ["day"])
    )
    // 14:30 to 21:00 UTC touches the candles from 12:00, 16:00 and 20:00.
    expect(reading.lines.day!.value.map(Number.isNaN)).toEqual([
      true, true, true, false, false, false, true,
    ])
  })
})

describe("past levels", () => {
  const wanted = { day: true, week: false, month: false, older: 0 }
  const day = (index: number) => MONDAY + index * DAY
  const levelsFor = (low: number) => {
    const candles = candlesOf([
      bar(day(0), 100, 10),
      { openTime: day(1), high: 105, low, close: 104, volume: 10 },
    ])
    return vwapLevels(candles, vwapTracks(candles, MIDNIGHT, ["day"]), wanted)
  }

  it("goes when a wick reaches it, and stays a cent away", () => {
    expect(levelsFor(100.01)).toMatchObject([
      { id: `day:${day(0)}`, price: 100, from: day(1), newest: true },
    ])
    expect(levelsFor(100)).toEqual([])
  })

  it("goes when price jumps over it", () => {
    const candles = candlesOf([
      bar(day(0), 100, 10),
      bar(day(0) + QUARTER, 104, 0.0001),
      bar(day(1), 95, 10),
    ])
    expect(
      vwapLevels(candles, vwapTracks(candles, MIDNIGHT, ["day"]), wanted)
    ).toEqual([])
  })

  it("keeps the newest older ones that price has not been back to", () => {
    const candles = candlesOf(
      [100, 110, 120, 130, 140].map((price, index) => bar(day(index), price, 1))
    )
    const tracks = vwapTracks(candles, MIDNIGHT, ["day"])
    const ids = (older: number) =>
      vwapLevels(candles, tracks, { ...wanted, older }).map((one) => one.price)
    expect(ids(0)).toEqual([130])
    expect(ids(2)).toEqual([130, 120, 110])
    expect(ids(10)).toEqual([130, 120, 110, 100])
  })

  it("joins levels that line up at their average price", () => {
    const level = (price: number, startedAt: number) => ({
      id: `day:${startedAt}`,
      line: "day" as const,
      newest: false,
      startedAt,
      from: startedAt + DAY,
      price,
    })
    const levels = [level(100, 1), level(100.2, 2), level(101, 3)]
    expect(groupVwapLevels(levels, 0.2).map((one) => one.price)).toEqual([
      100.1, 101,
    ])
    expect(groupVwapLevels(levels, null)).toHaveLength(3)
  })
})
