import type { IndicatorSide } from "@/lib/trade/indicators/contract"
import type { VwapLineId, VwapReading } from "@/lib/trade/vwap"

/**
 * The arrows a VWAP makes. The chart draws them and an automation trades them,
 * out of this one pass, so the two can't disagree.
 */

export type VwapCrossRules = {
  kind: "crosses" | "agree" | "both"
  /** The line price has to cross. "agree" reads day, week and month instead. */
  line: VwapLineId
  buys: boolean
  sells: boolean
  secondClose: boolean
  /** The crossing candle needs more volume than the average of this many. */
  quietCandles: number | null
  /** No arrow this soon after a restart. */
  skipMinutes: number | null
  /** How far past the line a close has to be. */
  percent: number | null
  /** Buys only above the week's line, sells only below it. */
  agreeWeek: boolean
}

type VwapCross = { time: number; price: number; side: IndicatorSide }

/** Where one close sits: over (1), under (-1), or neither (0). */
type Stance = { side: -1 | 0 | 1; startedAt: number; past: number }

/** So a close exactly 0.2% past the line counts, whatever the sum makes of it. */
const ROUNDING = 1e-9

/** What the all-lines arrow needs to agree. */
export const AGREEING_LINES = ["day", "week", "month"] as const

function stanceOf(
  reading: VwapReading,
  lines: readonly VwapLineId[],
  index: number,
  close: number
): Stance | null {
  let side: Stance["side"] | null = null
  let startedAt = 0
  let past = Number.POSITIVE_INFINITY
  for (const line of lines) {
    const column = reading.lines[line]
    const value = column?.value[index]
    if (!column || value === undefined || Number.isNaN(value)) return null
    if (column.plain[index]) return null
    const here = Math.sign(close - value) as Stance["side"]
    side = side === null || side === here ? here : 0
    startedAt = Math.max(startedAt, column.startedAt[index])
    past = Math.min(past, Math.abs(close - value) / value)
  }
  return side === null ? null : { side, startedAt, past }
}

function crossesOf(
  candles: readonly { openTime: number; close: number }[],
  reading: VwapReading,
  rules: VwapCrossRules,
  agree: boolean
): VwapCross[] {
  const found: VwapCross[] = []
  const lines = agree ? AGREEING_LINES : [rules.line]
  const checksWeek = rules.agreeWeek && !agree && rules.line !== "week"
  let side: Stance["side"] | null = null
  let startedAt = Number.NaN
  let cross: { side: 1 | -1; closes: number } | null = null
  let at = 0

  const busy = (index: number) => {
    const count = rules.quietCandles
    if (count === null) return true
    if (index < count) return false
    let sum = 0
    for (let back = index - count; back < index; back += 1) {
      sum += reading.volume[back]
    }
    // Not a number when any of them is missing, and then this is false.
    return reading.volume[index] > sum / count
  }

  for (const candle of candles) {
    const closesAt = candle.openTime + reading.barMs
    if (closesAt > reading.through) break
    while (at < reading.times.length && reading.times[at] < candle.openTime) {
      at += 1
    }
    const now =
      reading.times[at] === candle.openTime &&
      candle.openTime >= reading.judgedFrom
        ? stanceOf(reading, lines, at, candle.close)
        : null
    if (!now) {
      startedAt = Number.NaN
      side = null
      cross = null
      continue
    }
    // The line jumps to the price when it restarts, so the first close only
    // says which side price is on.
    const restarted = now.startedAt !== startedAt
    const early =
      rules.skipMinutes !== null &&
      closesAt - now.startedAt <= rules.skipMinutes * 60_000
    if (restarted || early) {
      startedAt = now.startedAt
      if (restarted) side = null
      if (now.side !== 0 || agree) side = now.side
      cross = null
      continue
    }
    // A close exactly on the line is on neither side of it.
    if (now.side === 0 && !agree) {
      if (cross) cross.closes = 0
      continue
    }
    if (now.side !== side) {
      const before = side
      side = now.side
      const wanted = side === 1 ? rules.buys : side === -1 && rules.sells
      cross =
        side !== 0 && before !== null && wanted && busy(at)
          ? { side, closes: 0 }
          : null
    }
    if (!cross) continue
    cross.closes += 1
    if (rules.secondClose && cross.closes < 2) continue
    if (rules.percent !== null && now.past * 100 < rules.percent - ROUNDING) {
      continue
    }
    if (
      checksWeek &&
      stanceOf(reading, ["week"], at, candle.close)?.side !== cross.side
    ) {
      continue
    }
    found.push({
      time: candle.openTime,
      price: candle.close,
      side: cross.side === 1 ? "up" : "down",
    })
    cross = null
  }
  return found
}

export function vwapCrosses(
  candles: readonly { openTime: number; close: number }[],
  reading: VwapReading,
  rules: VwapCrossRules
): VwapCross[] {
  const crosses =
    rules.kind === "agree" ? [] : crossesOf(candles, reading, rules, false)
  const agreed =
    rules.kind === "crosses" ? [] : crossesOf(candles, reading, rules, true)
  // Both can fire on one candle, and that is still one arrow.
  const first = new Set(crosses.map(({ time, side }) => `${time} ${side}`))
  return [
    ...crosses,
    ...agreed.filter(({ time, side }) => !first.has(`${time} ${side}`)),
  ].sort((one, two) => one.time - two.time)
}
