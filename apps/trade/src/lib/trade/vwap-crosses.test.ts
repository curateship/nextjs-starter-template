import { describe, expect, it } from "vitest"

import type { VwapLineId, VwapReading } from "@/lib/trade/vwap"
import { vwapCrosses, type VwapCrossRules } from "@/lib/trade/vwap-crosses"

const HOUR = 3_600_000

/** Every check off: a plain cross of the day line. */
const PLAIN: VwapCrossRules = {
  kind: "crosses",
  line: "day",
  buys: true,
  sells: true,
  secondClose: false,
  quietCandles: null,
  skipMinutes: null,
  percent: null,
  agreeWeek: false,
}
/** The four that are on once arrows are switched on. */
const CHECKED: VwapCrossRules = {
  ...PLAIN,
  secondClose: true,
  quietCandles: 3,
  skipMinutes: 60,
  percent: 0.2,
}

/**
 * Hourly closes against lines that stand still at 100, so a close of 101 is
 * 1% above. `restarts` are candles a new day starts on.
 */
function scene(
  closes: number[],
  {
    volume = closes.map((_, index) => 10 + index),
    restarts = [0],
    lines = {},
  }: {
    volume?: number[]
    restarts?: number[]
    lines?: Partial<Record<VwapLineId, number[]>>
  } = {}
) {
  const times = closes.map((_, index) => index * HOUR)
  const started = closes.map(
    (_, index) => restarts.filter((one) => one <= index).at(-1)! * HOUR
  )
  const column = (value: number[], startedAt: number[]) => ({
    value,
    spread: value.map(() => 1),
    startedAt,
    plain: value.map(() => false),
  })
  const reading: VwapReading = {
    times,
    barMs: HOUR,
    through: closes.length * HOUR,
    judgedFrom: 0,
    volume,
    lines: {
      day: column(closes.map(() => 100), started),
      ...Object.fromEntries(
        Object.entries(lines).map(([line, value]) => [
          line,
          column(value, value.map(() => 0)),
        ])
      ),
    },
  }
  const candles = closes.map((close, index) => ({
    openTime: times[index],
    close,
  }))
  return (rules: Partial<VwapCrossRules> = {}, base = PLAIN) =>
    vwapCrosses(candles, reading, { ...base, ...rules }).map(
      ({ time, side }) => `${side} ${time / HOUR}`
    )
}

describe("a plain cross", () => {
  it("arrows the first close on the new side, once", () => {
    expect(scene([99, 98, 101, 102, 103, 97, 96])()).toEqual(["up 2", "down 5"])
  })

  it("only records the side at the first close it can see", () => {
    expect(scene([101, 102])()).toEqual([])
  })

  it("doesn't call a restart a cross", () => {
    // The line jumps from under price to over it at candle 2.
    const run = scene([101, 101, 99, 99, 99], { restarts: [0, 2] })
    expect(run()).toEqual([])
    expect(run({}, CHECKED)).toEqual([])
    expect(scene([100, 100, 100, 100], { restarts: [0, 2] })()).toEqual([])
  })

  it("doesn't count a close exactly on the line as a side", () => {
    expect(scene([99, 100, 99, 100, 101])()).toEqual(["up 4"])
  })

  it("makes no arrow on a candle that is still open", () => {
    const candles = [99, 101].map((close, index) => ({
      openTime: index * HOUR,
      close,
    }))
    const reading: VwapReading = {
      times: [0, HOUR],
      barMs: HOUR,
      through: 1.75 * HOUR,
      judgedFrom: 0,
      volume: [1, 1],
      lines: {
        day: {
          value: [100, 100],
          spread: [1, 1],
          startedAt: [0, 0],
          plain: [false, false],
        },
      },
    }
    expect(vwapCrosses(candles, reading, PLAIN)).toEqual([])
    expect(
      vwapCrosses(candles, { ...reading, through: 2 * HOUR }, PLAIN)
    ).toHaveLength(1)
  })

  it("forgets everything where there is no line", () => {
    const gap = [100, 100, Number.NaN, 100, 100]
    expect(
      scene([99, 99, 99, 101, 101], { lines: { day: gap } })()
    ).toEqual([])
  })
})

describe("each check", () => {
  it("waits for a second close in a row", () => {
    const run = scene([99, 99, 101, 99, 101, 102])
    expect(run({ secondClose: true })).toEqual(["up 5"])
    expect(run({}, CHECKED)).toEqual(["up 5"])
  })

  it("drops a quiet cross for good, and an equal one with it", () => {
    const quiet = scene([99, 99, 99, 101, 102, 103], {
      volume: [10, 10, 10, 10, 99, 99],
    })
    expect(quiet({ quietCandles: 3 })).toEqual([])
    expect(quiet({}, CHECKED)).toEqual([])
    const busy = scene([99, 99, 99, 101, 102, 103], {
      volume: [10, 10, 10, 11, 1, 1],
    })
    expect(busy({ quietCandles: 3 })).toEqual(["up 3"])
    expect(busy({}, CHECKED)).toEqual(["up 4"])
    // Not enough candles before it to know what is usual.
    expect(busy({ quietCandles: 4 })).toEqual([])
  })

  it("starts nothing in the first hour after a restart", () => {
    // Candle 3 closes 60 minutes into the new day, candle 4 closes at 120.
    const run = scene([99, 99, 99, 99, 101, 102], { restarts: [0, 3] })
    expect(run({ skipMinutes: 60 })).toEqual(["up 4"])
    expect(run({ skipMinutes: 120 })).toEqual([])
    expect(run({ skipMinutes: 120 }, CHECKED)).toEqual([])
    expect(run({ skipMinutes: 60 }, CHECKED)).toEqual(["up 5"])
  })

  it("waits until a close is far enough past the line", () => {
    const run = scene([99, 99, 99, 100.1, 100.19, 100.2])
    expect(run({ percent: 0.2 })).toEqual(["up 5"])
    expect(run({}, CHECKED)).toEqual(["up 5"])
    expect(scene([99, 99, 99, 100.1, 99.9, 100.1])({ percent: 0.2 })).toEqual([])
  })

  it("agrees with the week line, except when it is the line", () => {
    const week = [105, 105, 105, 105, 100.5, 100.5]
    const run = scene([99, 99, 99, 101, 102, 102], { lines: { week } })
    expect(run({ agreeWeek: true })).toEqual(["up 4"])
    expect(run({ agreeWeek: true }, CHECKED)).toEqual(["up 4"])
    expect(run({ agreeWeek: true, line: "week" })).toEqual(["up 4"])
  })

  it("leaves out a side that is switched off", () => {
    const run = scene([99, 99, 99, 101, 102, 98, 97])
    expect(run({ sells: false })).toEqual(["up 3"])
    expect(run({ buys: false })).toEqual(["down 5"])
  })
})

describe("all lines agree", () => {
  const lines = {
    week: [99, 99, 99, 99, 99, 99, 99],
    month: [102, 102, 102, 102, 102, 102, 102],
  }

  it("arrows the first close over all three, or under all three", () => {
    const run = scene([98, 101, 103, 104, 101, 103, 98], { lines })
    // 101 is over two of them, so the second 103 is a new agreement.
    expect(run({ kind: "agree" })).toEqual(["up 2", "up 5", "down 6"])
  })

  it("puts one arrow where both kinds fire together", () => {
    const run = scene([98, 98, 103, 104], { lines })
    expect(run({ kind: "both" })).toEqual(["up 2"])
  })

  it("says nothing without all three lines", () => {
    expect(scene([98, 98, 103])({ kind: "agree" })).toEqual([])
  })
})
