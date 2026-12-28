import {
  DRAWING_VOLUME_LOOKBACK,
  priceAtTime,
  volumeConfirmsBreak,
  type DrawingPoint,
  type DrawingShape,
} from "@/lib/trade/drawings"

/**
 * The code that draws a trend line, for the Trend lines indicator.
 *
 * It looks at a stretch of finished candles, finds the highs and lows price
 * was pushed away from on strong volume, and tries every line through two of
 * them. A line no candle has closed past is allowed, and the allowed ones are
 * scored. The best top line and bottom line that fit together win. The weights
 * were set by matching the lines a person drew on 100 real charts.
 *
 * **A line is straight in clock time**, the same as a drawn trendline, so
 * `priceAtTime` reads both the same way. Scores count candles instead.
 *
 * Plain functions only. The server draws the saved lines with this, and the
 * browser finds the points a hand-drawn line snaps to.
 */

export type TrendLineSide = "top" | "bottom"
export const TREND_LINE_SIDES = ["top", "bottom"] as const

/** A finished candle. */
export type TrendLineCandle = {
  openTime: number
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export type TrendLineRules = {
  /** How many finished candles the lines are drawn from. */
  lookback: number
  /** How many candles on each side a high or low has to beat. */
  turn: number
  through: "wicks" | "closes"
  ignoreCrashWicks: boolean
  /**
   * How many times the usual volume a candle needs to push price off a high or
   * low, which is what lets a line use it. 0 asks for none.
   */
  strongVolume: number
  /** A line price touched fewer times than this is weak. */
  fewestTouches: number
  /** A line further from price than this many usual candles is weak. */
  weakDistance: number
  /** A line up to this many away may still fill a side with nothing nearer. */
  farthest: number
}

/** One line, as its two points and everything price touched along it. */
export type DrawnTrendLine = {
  from: DrawingPoint
  to: DrawingPoint
  touches: DrawingPoint[]
  score: number
}

/** A usual candle is the average height of this many candles. */
const USUAL_CANDLES = 20
/** How far a candle has to move price to push it anywhere, in usual candles. */
const STRONG_MOVE = 0.5
/** Two points nearer than this many candles do not make a line. */
const FEWEST_CANDLES_APART = 5
/** How near price has to come to count as a touch, in usual candles. */
const TOUCH_DISTANCE = 0.25
/** A wick longer than this many usual candles is a crash wick. */
const CRASH_WICK = 3
/** A line moving more than this share of a usual candle each candle is weak. */
const STEEPEST = 0.2
/** The second line may leave the pair this much wider than it started. */
const WIDEST_FAN = 1.1

/**
 * The most lines one side may have before the chart is given up on.
 *
 * Flat prices make every candle a high and a low. A flat stretch of 500
 * candles allows about 121,000 lines a side, and comparing them all would
 * stop the server, trading included. Real 4h charts had 99 at most.
 */
const MOST_LINES = 400

const WEIGHTS = {
  touch: 0.479,
  poke: -0.607,
  span: -1.887,
  wide: -1.502,
  last: -1.589,
  near: -3.203,
  converging: 0.251,
}

/** A possible line on one side, with what is needed to choose between them. */
type Candidate = {
  side: TrendLineSide
  from: DrawingPoint
  to: DrawingPoint
  score: number
  /** How far from price it is now, in usual candles. */
  away: number
  /** Too steep, or short of the touches in the settings. */
  poor: boolean
}

/** The stretch of candles the lines are drawn from. */
export type TrendLineWindow = {
  times: number[]
  closes: number[]
  prices: Record<TrendLineSide, number[]>
  /** Which candles pushed price off a high, or off a low, on strong volume. */
  pushes: Record<TrendLineSide, boolean[]>
  /** The usual candle at the end of the stretch. */
  size: number
  rules: TrendLineRules
}

const signOf = (side: TrendLineSide) => (side === "top" ? 1 : -1)

/** The average high-to-low height of the last 20 candles up to `end`. */
export function usualCandle(
  candles: readonly TrendLineCandle[],
  end: number
): number {
  let sum = 0
  for (let index = end - USUAL_CANDLES + 1; index <= end; index += 1) {
    const candle = candles[index]
    if (!candle) return 0
    sum += candle.high - candle.low
  }
  return sum / USUAL_CANDLES
}

/**
 * Whether a candle pushed price away from this side on strong volume: down off
 * a high, or up off a low. Volume is measured as a drawn line's volume rule
 * does. Price has to move too: a busy candle that closes where it opened pushed
 * nothing. Where nobody records volume the move is enough, or those markets
 * would never get a line.
 */
function pushedOff(
  candles: readonly TrendLineCandle[],
  index: number,
  side: TrendLineSide,
  strongVolume: number
): boolean {
  const { open, close, volume } = candles[index]
  if (signOf(side) * (close - open) >= 0) return false
  if (index < DRAWING_VOLUME_LOOKBACK) return false
  if (Math.abs(close - open) < STRONG_MOVE * usualCandle(candles, index)) {
    return false
  }
  return (
    volumeConfirmsBreak({
      breaking: volume,
      previous: candles
        .slice(index - DRAWING_VOLUME_LOOKBACK, index)
        .map((candle) => candle.volume),
      multiple: strongVolume,
    }) ?? true
  )
}

/** The price a line on this side would run through at one candle. */
function linePriceOf(
  candle: TrendLineCandle,
  side: TrendLineSide,
  rules: Pick<TrendLineRules, "through" | "ignoreCrashWicks">,
  size: number
): number {
  if (rules.through === "closes") return candle.close
  const tip = side === "top" ? candle.high : candle.low
  if (!rules.ignoreCrashWicks) return tip
  const body =
    side === "top"
      ? Math.max(candle.open, candle.close)
      : Math.min(candle.open, candle.close)
  return Math.abs(tip - body) > CRASH_WICK * size ? body : tip
}

/**
 * The candles ending at `end`, ready to draw from. Null when there are too
 * few of them, or when price has not moved and there is nothing to draw.
 */
export function trendLineWindow(
  candles: readonly TrendLineCandle[],
  end: number,
  rules: TrendLineRules
): TrendLineWindow | null {
  const start = end - rules.lookback + 1
  if (start < 0 || end >= candles.length) return null
  const size = usualCandle(candles, end)
  if (!(size > 0)) return null
  const window: TrendLineWindow = {
    times: [],
    closes: [],
    prices: { top: [], bottom: [] },
    pushes: { top: [], bottom: [] },
    size,
    rules,
  }
  for (let index = start; index <= end; index += 1) {
    const candle = candles[index]
    window.times.push(candle.openTime)
    window.closes.push(candle.close)
    for (const side of TREND_LINE_SIDES) {
      window.prices[side].push(linePriceOf(candle, side, rules, size))
      window.pushes[side].push(
        rules.strongVolume === 0 ||
          pushedOff(candles, index, side, rules.strongVolume)
      )
    }
  }
  return window
}

/**
 * Where price turned: a high no candle within `turn` of it beats, or a low.
 * Near the newest candle only the ones that have closed so far are compared.
 */
function turnsOf(
  prices: readonly number[],
  side: TrendLineSide,
  turn: number
): number[] {
  const sign = signOf(side)
  const last = prices.length - 1
  const turns: number[] = []
  for (let index = Math.floor(turn / 2); index <= last; index += 1) {
    const from = Math.max(0, index - turn)
    const to = Math.min(last, index + turn)
    let beaten = false
    for (let other = from; other <= to && !beaten; other += 1) {
      beaten = sign * (prices[other] - prices[index]) > 0
    }
    if (!beaten) turns.push(index)
  }
  return turns
}

/**
 * The turns a line may use: the ones price was pushed away from on strong
 * volume before anything went past them. A low price only just touched is not
 * a turn yet, however far it stands out (Tyler, 28 Dec 2026: "its more about
 * volume than how old it is").
 */
function establishedTurns(
  { prices, pushes, rules }: TrendLineWindow,
  side: TrendLineSide
): number[] {
  const sign = signOf(side)
  const at = prices[side]
  return turnsOf(at, side, rules.turn).filter((turn) => {
    for (let index = turn; index < at.length; index += 1) {
      if (sign * (at[index] - at[turn]) > 0) return false
      if (pushes[side][index]) return true
    }
    return false
  })
}

/**
 * Every line this side allows, or null when there are too many to compare.
 */
function candidatesOf(
  window: TrendLineWindow,
  side: TrendLineSide
): Candidate[] | null {
  const { times, closes, size, rules } = window
  const prices = window.prices[side]
  const sign = signOf(side)
  const last = times.length - 1
  const near = TOUCH_DISTANCE * size
  const turns = establishedTurns(window, side)
  const found: Candidate[] = []

  for (let one = 0; one < turns.length; one += 1) {
    for (let two = one + 1; two < turns.length; two += 1) {
      const a = turns[one]
      const b = turns[two]
      if (b - a < FEWEST_CANDLES_APART) continue
      const slope = (prices[b] - prices[a]) / (times[b] - times[a])
      const priceAt = (index: number) =>
        prices[a] + slope * (times[index] - times[a])

      let pokes = 0
      let closedPast = false
      for (let index = a; index <= last; index += 1) {
        const price = priceAt(index)
        if (sign * (closes[index] - price) > 1e-9 * Math.abs(price)) {
          closedPast = true
          break
        }
        if (sign * (prices[index] - price) > near) pokes += 1
      }
      if (closedPast) continue
      if (found.length === MOST_LINES) return null

      let touches = 0
      for (const turn of turns) {
        if (turn >= a && Math.abs(prices[turn] - priceAt(turn)) <= near) {
          touches += 1
        }
      }
      const away = (sign * (priceAt(last) - closes[last])) / size
      const perCandle = Math.abs(prices[b] - prices[a]) / (b - a)
      found.push({
        side,
        from: { time: times[a], price: prices[a] },
        to: { time: times[b], price: prices[b] },
        away,
        poor:
          perCandle > STEEPEST * size || touches < rules.fewestTouches,
        score:
          WEIGHTS.touch * touches +
          WEIGHTS.poke * pokes +
          (WEIGHTS.span * (last - a) +
            WEIGHTS.wide * (b - a) +
            WEIGHTS.last * (last - b)) /
            rules.lookback +
          (WEIGHTS.near * Math.min(20, away)) / 20,
      })
    }
  }
  return found
}

type LineEnds = Pick<DrawnTrendLine, "from" | "to">

/** Where a line is at one moment. A line always has two different times. */
export function trendLinePrice(line: LineEnds, time: number): number {
  return (
    line.from.price +
    ((line.to.price - line.from.price) / (line.to.time - line.from.time)) *
      (time - line.from.time)
  )
}

const isRising = (line: LineEnds) => line.to.price > line.from.price
const isFalling = (line: LineEnds) => line.to.price < line.from.price

/** The extra score for a pair closing in from both sides. */
function convergingScore(top: LineEnds, bottom: LineEnds): number {
  return isFalling(top) && isRising(bottom) ? WEIGHTS.converging : 0
}

/**
 * Whether two lines can stand together: top over bottom, and not fanning out
 * more than `widest` times.
 */
function fitsTogether(
  top: LineEnds,
  bottom: LineEnds,
  now: number,
  widest = WIDEST_FAN
): boolean {
  const start = Math.max(top.from.time, bottom.from.time)
  const before = trendLinePrice(top, start) - trendLinePrice(bottom, start)
  const after = trendLinePrice(top, now) - trendLinePrice(bottom, now)
  return before > 0 && after > 0 && after <= widest * before
}

/** The chosen line, with a point for every turn that touched it. */
function drawn(window: TrendLineWindow, line: Candidate): DrawnTrendLine {
  const { times, size } = window
  const prices = window.prices[line.side]
  const touches = establishedTurns(window, line.side).flatMap((index) => {
    const time = times[index]
    if (time < line.from.time) return []
    const away = Math.abs(prices[index] - trendLinePrice(line, time))
    return away <= TOUCH_DISTANCE * size ? [{ time, price: prices[index] }] : []
  })
  return { from: line.from, to: line.to, touches, score: line.score }
}

type TrendLinePairDrawn = Record<TrendLineSide, DrawnTrendLine | null>

/**
 * The best top and bottom line together, or null when none fit.
 *
 * A weak line in the winning pair is left out and the other one stays. Both
 * weak is the same as no pair.
 */
export function drawTrendLinePair(
  window: TrendLineWindow
): TrendLinePairDrawn | null {
  const tops = candidatesOf(window, "top")
  if (!tops?.length) return null
  const bottoms = candidatesOf(window, "bottom")
  if (!bottoms?.length) return null

  const now = window.times[window.times.length - 1]
  let best: { top: Candidate; bottom: Candidate } | null = null
  let bestScore = Number.NEGATIVE_INFINITY
  for (const top of tops) {
    for (const bottom of bottoms) {
      const score = top.score + bottom.score
      if (score + WEIGHTS.converging <= bestScore) continue
      if (!fitsTogether(top, bottom, now)) continue
      const total = score + convergingScore(top, bottom)
      if (total <= bestScore) continue
      bestScore = total
      best = { top, bottom }
    }
  }
  if (!best) return null
  const keep = (line: Candidate) =>
    line.poor || line.away > window.rules.weakDistance
      ? null
      : drawn(window, line)
  const pair = { top: keep(best.top), bottom: keep(best.bottom) }
  return pair.top || pair.bottom ? pair : null
}

/** What tells two lines apart: the side and the two candles they run through. */
export function trendLineKey(side: TrendLineSide, line: LineEnds): string {
  return `${side}:${line.from.time}:${line.to.time}`
}

/**
 * The best line for one side while the other side stays as it is.
 *
 * Fills the empty side of a pair, and finds the next line for Swap, which
 * hands in the lines already swapped away.
 *
 * `farther` is for a side with nothing near price: it allows a line up to
 * `farthest` away, and the two lines may spread apart (Tyler, 28 Dec 2026:
 * "fill the empty side with the farther line").
 */
export function drawTrendLinePartner(
  window: TrendLineWindow,
  side: TrendLineSide,
  other: LineEnds | null,
  leaveOut: readonly string[] = [],
  farther = false
): DrawnTrendLine | null {
  const { weakDistance, farthest } = window.rules
  const limit = farther ? farthest : weakDistance
  const widest = farther ? Infinity : WIDEST_FAN
  const now = window.times[window.times.length - 1]
  let best: Candidate | null = null
  let bestScore = Number.NEGATIVE_INFINITY
  for (const line of candidatesOf(window, side) ?? []) {
    if (line.poor || line.away > limit) continue
    if (leaveOut.includes(trendLineKey(side, line))) continue
    let score = line.score
    if (other) {
      const [top, bottom] = side === "top" ? [line, other] : [other, line]
      if (!fitsTogether(top, bottom, now, widest)) continue
      score += convergingScore(top, bottom)
    }
    if (score <= bestScore) continue
    best = line
    bestScore = score
  }
  return best ? drawn(window, best) : null
}

/**
 * Whether a line somebody drew is the same line as the code's: within half a
 * usual candle of it where the code's line starts, and at the newest candle.
 */
export function isSameTrendLine(
  line: LineEnds,
  shape: DrawingShape,
  newestTime: number,
  size: number
): boolean {
  if (shape.kind !== "trendline") return false
  return [line.from.time, newestTime].every((time) => {
    const price = priceAtTime(shape, time)
    return (
      price !== null && Math.abs(price - trendLinePrice(line, time)) <= size / 2
    )
  })
}

/**
 * Every high and low price turned at, over a whole chart, for a hand-drawn line
 * to snap to. The code itself waits for volume. A person may not want to.
 */
export function trendLineTurns(
  candles: readonly TrendLineCandle[],
  rules: Pick<TrendLineRules, "turn" | "through" | "ignoreCrashWicks">
): DrawingPoint[] {
  return TREND_LINE_SIDES.flatMap((side) => {
    const prices = candles.map((candle, index) =>
      linePriceOf(
        candle,
        side,
        rules,
        // The first candles have no 20 behind them, so no wick is cut there.
        usualCandle(candles, index) || Number.POSITIVE_INFINITY
      )
    )
    return turnsOf(prices, side, rules.turn).map((index) => ({
      time: candles[index].openTime,
      price: prices[index],
    }))
  })
}
