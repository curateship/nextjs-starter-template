import {
  alertFirePrice,
  DRAWING_VOLUME_LOOKBACK,
  type Drawing,
} from "@/lib/trade/drawings"
import {
  drawTrendLinePair,
  drawTrendLinePartner,
  isSameTrendLine,
  TREND_LINE_SIDES,
  trendLineKey,
  trendLinePrice,
  trendLineWindow,
  usualCandle,
  type DrawnTrendLine,
  type TrendLineCandle,
  type TrendLineRules,
  type TrendLineWindow,
  type TrendLineSide,
} from "@/lib/trade/trend-lines"

/**
 * How the Trend lines indicator's lines live and die, one closed candle at a
 * time.
 *
 * A line is drawn once and then stays where it is. A line a candle closed past
 * stays too, until the code has a new one for that side. Lines that met, got
 * too old or are far from price go. So everything here is saved, and the chart
 * paints what was saved. Working the lines out on every look would move them
 * whenever older candles loaded.
 *
 * Plain functions with no clock in them: the same candles always give the same
 * answer, however many are handed over at once.
 */

/** The pair drawn from recent candles, and the one from the bigger picture. */
export const TREND_LINE_PAIRS = ["recent", "bigger"] as const
export type TrendLinePairId = (typeof TREND_LINE_PAIRS)[number]

export type TrendLineWalkRules = {
  /** A pair that is switched off is null. */
  pairs: Record<TrendLinePairId, TrendLineRules | null>
  show: "both" | "rising" | "falling"
  /** The most lines on the chart, the best scores first. */
  most: number
  /** A line this many candles old is replaced. */
  replaceAfter: number
  /** How far past a line a candle has to close, in percent of the line. */
  breakBuffer: number
}

type LineEnds = Pick<DrawnTrendLine, "from" | "to">

type TrendLinePair = Record<TrendLineSide, DrawnTrendLine | null> & {
  /** The candle each line was drawn at. */
  drawnAt: Partial<Record<TrendLineSide, number>>
  /**
   * Lines swapped away, so Swap never goes in a circle. A side forgets its own
   * once the line they led to breaks or gets too old.
   */
  swapped: string[]
  /** Whether the squeeze has been called. Once until a new line is drawn. */
  squeezed: boolean
  /** The person's own drawing a side was kept as. */
  kept: Partial<Record<TrendLineSide, string>>
  /** When a candle closed past a side. It stays until a new line takes over. */
  broken: Partial<Record<TrendLineSide, number>>
}

/** A broken line whose alert waits for price to come back to it. */
type TrendLineRetest = {
  side: TrendLineSide
  line: LineEnds
  brokenAt: number
}

/** A close past a line. Both pairs breaking the same way on one candle share it. */
type TrendLineBreak = {
  time: number
  side: TrendLineSide
  /** Whether it started a move, which is what gets an alert. */
  startsMove: boolean
  line: LineEnds
  /** The distance between the two lines, or null when one was missing. */
  gap: number | null
  /** Whether price then moved as far as the gap. Null until it is decided. */
  keptGoing: boolean | null
}

export type TrendLineState = {
  /** The last candle worked through. */
  through: number | null
  pairs: Record<TrendLinePairId, TrendLinePair | null>
  /** Each pair's lines before the newest, so the same one is not called new. */
  before: Record<TrendLinePairId, string[]>
  breaks: TrendLineBreak[]
  retests: TrendLineRetest[]
}

/** Something a closed candle did, for the alerts to choose from. */
export type TrendLineEvent =
  | {
      kind: "break" | "retest"
      time: number
      side: TrendLineSide
      line: LineEnds
    }
  | { kind: "squeeze"; time: number; pair: TrendLinePairId; candles: number }
  | { kind: "new"; time: number }

/** How long price has to come back to a broken line, in candles. */
const RETEST_CANDLES = 30
/** Breaks kept: enough for the track record and any still undecided. */
const MOST_BREAKS = 60
/** How many breaks the track record counts. */
const NEWEST_BREAKS = 20
/** How many candles the usual time between two candles is read from. */
const SPACING_CANDLES = 50

export const EMPTY_TREND_LINES: TrendLineState = {
  through: null,
  pairs: { recent: null, bigger: null },
  before: { recent: [], bigger: [] },
  breaks: [],
  retests: [],
}

/** The most candles before a new one that any rule looks back on. */
export function trendLineCandlesNeeded(rules: TrendLineWalkRules): number {
  return Math.max(
    rules.replaceAfter,
    RETEST_CANDLES,
    // The first candle drawn from needs its usual volume too.
    ...TREND_LINE_PAIRS.map(
      (pair) => (rules.pairs[pair]?.lookback ?? 0) + DRAWING_VOLUME_LOOKBACK
    )
  )
}

const directionOf = (side: TrendLineSide) =>
  side === "top" ? ("above" as const) : ("below" as const)

/** How far a price is past a line, on the side that breaks it. */
const pastBy = (side: TrendLineSide, price: number, line: number) =>
  side === "top" ? price - line : line - price

/** Whether a candle closed past this line, by more than the buffer. */
function closedPast(
  line: LineEnds,
  side: TrendLineSide,
  candle: TrendLineCandle,
  buffer: number
): boolean {
  const fire = alertFirePrice(
    trendLinePrice(line, candle.openTime),
    directionOf(side),
    buffer
  )
  // A close exactly on the line is not past it, and the line's price is worked
  // out, so it can miss by the last digit.
  return pastBy(side, candle.close, fire) > 1e-9 * Math.abs(fire)
}

/** The newest candle at or before a moment, or -1. */
function indexAt(candles: readonly TrendLineCandle[], time: number): number {
  let low = 0
  let high = candles.length - 1
  while (low <= high) {
    const middle = (low + high) >> 1
    if (candles[middle].openTime <= time) low = middle + 1
    else high = middle - 1
  }
  return high
}

/** When two lines closing in on each other meet, or null when they don't. */
export function trendLinesMeetAt(
  top: LineEnds,
  bottom: LineEnds,
  now: number
): number | null {
  const gap = trendLinePrice(top, now) - trendLinePrice(bottom, now)
  const later = now + 1
  const closing =
    gap - (trendLinePrice(top, later) - trendLinePrice(bottom, later))
  return gap > 0 && closing > 0 ? now + gap / closing : null
}

export type ShownTrendLine = {
  pair: TrendLinePairId
  side: TrendLineSide
  line: DrawnTrendLine
  /** When a candle closed past it, or null while it stands. */
  brokenAt: number | null
}

const slopes = (line: LineEnds, show: TrendLineWalkRules["show"]) =>
  show === "both" ||
  (show === "rising"
    ? line.to.price > line.from.price
    : line.to.price < line.from.price)

/**
 * The lines Show and Most lines leave on the chart, best score first. A line
 * left out has no alert.
 */
export function shownTrendLines(
  state: Pick<TrendLineState, "pairs">,
  rules: Pick<TrendLineWalkRules, "show" | "most">
): ShownTrendLine[] {
  return TREND_LINE_PAIRS.flatMap((pair) =>
    TREND_LINE_SIDES.flatMap((side) => {
      const line = state.pairs[pair]?.[side]
      if (!line || !slopes(line, rules.show)) return []
      const brokenAt = state.pairs[pair]?.broken[side] ?? null
      return [{ pair, side, line, brokenAt }]
    })
  )
    .sort((one, two) => two.line.score - one.line.score)
    .slice(0, rules.most)
}

/**
 * Whether a side was kept and then dragged somewhere else. Code draws nothing
 * there and says nothing about it. A kept line that was deleted answers false,
 * which gives the side back to the code.
 */
function keptAndMoved(
  pair: TrendLinePair,
  side: TrendLineSide,
  drawings: readonly Drawing[],
  time: number,
  size: number
): boolean {
  const line = pair[side]
  const own = drawings.find((drawing) => drawing.id === pair.kept[side])
  return !!line && !!own && !isSameTrendLine(line, own.shape, time, size)
}

const EMPTY_PAIR: TrendLinePair = {
  top: null,
  bottom: null,
  drawnAt: {},
  swapped: [],
  squeezed: false,
  kept: {},
  broken: {},
}

/** The pair with lines put in or taken out, or null when none is left. */
function withLines(
  pair: TrendLinePair,
  lines: Partial<Record<TrendLineSide, DrawnTrendLine | null>>,
  time: number
): TrendLinePair | null {
  const next = {
    ...pair,
    drawnAt: { ...pair.drawnAt },
    kept: { ...pair.kept },
    broken: { ...pair.broken },
  }
  for (const side of TREND_LINE_SIDES) {
    const line = lines[side]
    if (line === undefined) continue
    next[side] = line
    delete next.kept[side]
    delete next.broken[side]
    if (line) next.drawnAt[side] = time
    else delete next.drawnAt[side]
  }
  return next.top || next.bottom ? next : null
}

/** The pair without the lines swapped away on these sides. */
const withoutSwaps = (pair: TrendLinePair, sides: readonly TrendLineSide[]) => ({
  ...pair,
  swapped: pair.swapped.filter(
    (key) => !sides.some((side) => key.startsWith(`${side}:`))
  ),
})

/** The line on a side while no candle has closed past it. */
const standing = (pair: TrendLinePair, side: TrendLineSide) =>
  pair.broken[side] === undefined ? pair[side] : null

const otherSide = (side: TrendLineSide) => (side === "top" ? "bottom" : "top")

/**
 * Whether price has moved this far from a line, however good it was when it was
 * drawn. For a broken line that is how far price has run past it. A side the
 * person kept is theirs until it breaks.
 */
function isLeftBehind(
  pair: TrendLinePair,
  side: TrendLineSide,
  candle: TrendLineCandle,
  furthest: number
): boolean {
  const line = pair[side]
  const broken = pair.broken[side] !== undefined
  if (!line || (pair.kept[side] && !broken)) return false
  const past = pastBy(side, candle.close, trendLinePrice(line, candle.openTime))
  return (broken ? Math.abs(past) : -past) > furthest
}

/** The best pair, or the best line on its own when no two fit together. */
function drawFresh(
  window: TrendLineWindow
): Partial<Record<TrendLineSide, DrawnTrendLine | null>> {
  const pair = drawTrendLinePair(window)
  if (pair) return pair
  const [top, bottom] = TREND_LINE_SIDES.map((side) =>
    drawTrendLinePartner(window, side, null)
  )
  if (top && bottom) return top.score >= bottom.score ? { top } : { bottom }
  return { top, bottom }
}

/** Which way each undecided break went, once this candle is known. */
function decideBreaks(
  breaks: readonly TrendLineBreak[],
  candle: TrendLineCandle
): TrendLineBreak[] {
  return breaks.map((one) => {
    if (one.keptGoing !== null || one.gap === null) return one
    const line = trendLinePrice(one.line, candle.openTime)
    if (pastBy(one.side, candle.close, line) < 0) {
      return { ...one, keptGoing: false }
    }
    const furthest = one.side === "top" ? candle.high : candle.low
    return pastBy(one.side, furthest, line) >= one.gap
      ? { ...one, keptGoing: true }
      : one
  })
}

/**
 * Whether a break starts a move, or only carries one on.
 *
 * A coin that keeps running can break one line after another. Only the first
 * counts, until a line breaks the other way.
 */
function isNewMove(
  breaks: readonly TrendLineBreak[],
  time: number,
  side: TrendLineSide
): boolean {
  const last = breaks.at(-1)
  if (last?.side !== side) return true
  // The other pair, on this same candle.
  return last.time === time && last.startsMove
}

/** Adds a break, or joins it to the other pair's on the same candle. */
function withBreak(
  breaks: readonly TrendLineBreak[],
  added: TrendLineBreak
): TrendLineBreak[] {
  const same = breaks.find(
    (one) => one.time === added.time && one.side === added.side
  )
  if (!same) return [...breaks, added].slice(-MOST_BREAKS)
  if (same.gap !== null) return [...breaks]
  return breaks.map((one) => (one === same ? added : one))
}

/**
 * Works one closed candle into the saved lines.
 *
 * In this order: a close past a line breaks it, lines that met, got too old or
 * are far from price go, and an empty place is drawn again from the candles up
 * to this one. A broken line stays until there is a new one for its place (Tyler,
 * 28 Dec 2026: "this trendline should be here"). So does a line price has moved
 * away from, up to `farthest`.
 */
export function stepTrendLines(
  state: TrendLineState,
  candles: readonly TrendLineCandle[],
  index: number,
  rules: TrendLineWalkRules,
  options: { drawings: readonly Drawing[]; squeezeCandles: number }
): { state: TrendLineState; events: TrendLineEvent[] } {
  const candle = candles[index]
  const time = candle.openTime
  const size = usualCandle(candles, index)
  const events: TrendLineEvent[] = []
  const candlesSince = (moment: number) => index - indexAt(candles, moment)
  const showing = (pairs: TrendLineState["pairs"]) =>
    shownTrendLines({ pairs }, rules).filter(({ pair, side }) => {
      const saved = pairs[pair]
      return (
        saved && !keptAndMoved(saved, side, options.drawings, time, size)
      )
    })

  const shownBefore = showing(state.pairs)
  const pairs = { ...state.pairs }
  const before = { ...state.before }
  let breaks = decideBreaks(state.breaks, candle)

  const retests = state.retests.filter((one) => {
    if (candlesSince(one.brokenAt) > RETEST_CANDLES) return false
    const line = trendLinePrice(one.line, time)
    // Closing back on the old side means the break failed.
    if (pastBy(one.side, candle.close, line) <= 0) return false
    const nearest = one.side === "top" ? candle.low : candle.high
    if (pastBy(one.side, nearest, line) > 0) return true
    events.push({ kind: "retest", time, side: one.side, line: one.line })
    return false
  })

  let anythingNew = false
  for (const id of TREND_LINE_PAIRS) {
    const pairRules = rules.pairs[id]
    if (!pairRules) {
      pairs[id] = null
      continue
    }
    let pair = pairs[id]
    const near = pairRules.weakDistance * size
    /** Places open to a new line that is news, not one filling a gap. */
    let renewed: TrendLineSide[] = pair ? [] : [...TREND_LINE_SIDES]
    if (pair) {
      const now = pair
      const top = standing(now, "top")
      const bottom = standing(now, "bottom")
      const gap =
        top && bottom
          ? trendLinePrice(top, time) - trendLinePrice(bottom, time)
          : null
      const past = TREND_LINE_SIDES.filter((side) => {
        const line = standing(now, side)
        return line && closedPast(line, side, candle, rules.breakBuffer)
      })
      // Lines that crossed can both be closed past at once. That is the two
      // lines meeting, and it points neither way.
      const side = past.length === 1 ? past[0] : null
      const line = side && now[side]
      if (
        side &&
        line &&
        shownBefore.some((one) => one.pair === id && one.side === side)
      ) {
        const ends = { from: line.from, to: line.to }
        const startsMove = isNewMove(breaks, time, side)
        if (startsMove) {
          retests.push({ side, line: ends, brokenAt: time })
          events.push({ kind: "break", time, side, line: ends })
        }
        const [added] = decideBreaks(
          [
            {
              time,
              side,
              startsMove,
              line: ends,
              gap: gap !== null && gap > 0 ? gap : null,
              keptGoing: null,
            },
          ],
          candle
        )
        breaks = withBreak(breaks, added)
      }
      if (side) pair = { ...now, broken: { ...now.broken, [side]: time } }

      const met = past.length === 2 || (gap !== null && gap <= 0)
      const { broken, drawnAt } = pair
      const tooOld = TREND_LINE_SIDES.filter(
        (one) =>
          now[one] &&
          candlesSince(broken[one] ?? drawnAt[one] ?? time) >= rules.replaceAfter
      )
      const gone = met ? [...TREND_LINE_SIDES] : tooOld
      pair = withoutSwaps(pair, side ? [...gone, side] : gone)
      // One line breaking opens both places. The other line only makes way for
      // a newer one.
      renewed =
        broken.top !== undefined || broken.bottom !== undefined
          ? [...TREND_LINE_SIDES]
          : gone
      if (renewed.length > 0) {
        before[id] = TREND_LINE_SIDES.flatMap((one) => {
          const old = now[one]
          return old ? [trendLineKey(one, old)] : []
        })
      }
      for (const one of TREND_LINE_SIDES) {
        if (!pair) break
        const furthest =
          pair.broken[one] === undefined ? pairRules.farthest * size : near
        if (gone.includes(one) || isLeftBehind(pair, one, candle, furthest)) {
          pair = withLines(pair, { [one]: null }, time)
        }
      }
    }
    pairs[id] = pair

    const isFar = (side: TrendLineSide) =>
      !!pair && isLeftBehind(pair, side, candle, near)
    const wanted = TREND_LINE_SIDES.filter(
      (side) =>
        !pair ||
        !standing(pair, side) ||
        isFar(side) ||
        (renewed.includes(side) && !pair.kept[side])
    )
    const window =
      wanted.length > 0 ? trendLineWindow(candles, index, pairRules) : null
    if (!window) continue
    const found: Partial<Record<TrendLineSide, DrawnTrendLine | null>> = pair
      ? {}
      : drawFresh(window)
    if (pair) {
      for (const side of wanted) {
        const other = otherSide(side)
        const line = drawTrendLinePartner(
          window,
          side,
          // A far line has no say in which near one is picked.
          found[other] ?? (isFar(other) ? null : standing(pair, other)),
          pair.swapped
        )
        const now = standing(pair, side)
        if (!now || isFar(side) || (line && line.to.time > now.to.time)) {
          found[side] = line
        }
      }
    }
    for (const side of wanted) {
      if (found[side] || pair?.[side]) continue
      const other = otherSide(side)
      found[side] = drawTrendLinePartner(
        window,
        side,
        found[other] ?? (pair && standing(pair, other)),
        pair?.swapped,
        true
      )
    }
    // Nothing found leaves a broken or a far line where it is.
    const fresh = TREND_LINE_SIDES.filter((side) => found[side])
    if (fresh.length === 0) continue
    const next = withLines(
      pair ?? EMPTY_PAIR,
      Object.fromEntries(fresh.map((side) => [side, found[side]])),
      time
    )
    const news = fresh.filter((side) => renewed.includes(side))
    pairs[id] = next && news.length > 0 ? { ...next, squeezed: false } : next
    anythingNew ||= shownTrendLines({ pairs }, rules).some(
      ({ pair: one, side, line }) =>
        one === id &&
        news.includes(side) &&
        !before[id].includes(trendLineKey(side, line))
    )
  }
  if (anythingNew) events.push({ kind: "new", time })

  const shownNow = showing(pairs)
  for (const id of TREND_LINE_PAIRS) {
    const pair = pairs[id]
    const top = pair && standing(pair, "top")
    const bottom = pair && standing(pair, "bottom")
    if (!top || !bottom || pair.squeezed) continue
    if (shownNow.filter((one) => one.pair === id).length < 2) continue
    const meet = trendLinesMeetAt(top, bottom, time)
    if (meet === null) continue
    // The usual time between candles, so a stock's nights and weekends count.
    const from = Math.max(0, index - SPACING_CANDLES)
    const spacing = (time - candles[from].openTime) / (index - from)
    const left = Math.ceil((meet - time) / spacing)
    if (left > options.squeezeCandles) continue
    pairs[id] = { ...pair, squeezed: true }
    events.push({ kind: "squeeze", time, pair: id, candles: left })
  }

  return {
    state: { through: time, pairs, before, breaks, retests },
    events,
  }
}

/** Draws the next best line for one side. Null when no other line fits. */
export function swapTrendLine(
  state: TrendLineState,
  candles: readonly TrendLineCandle[],
  rules: TrendLineWalkRules,
  id: TrendLinePairId,
  side: TrendLineSide
): TrendLineState | null {
  const pair = state.pairs[id]
  const pairRules = rules.pairs[id]
  const line = pair?.[side]
  if (!pair || !pairRules || !line || state.through === null) return null
  const window = trendLineWindow(
    candles,
    indexAt(candles, state.through),
    pairRules
  )
  if (!window) return null
  const swapped = [...pair.swapped]
  const other = standing(pair, otherSide(side))
  let next: DrawnTrendLine | null = line
  do {
    swapped.push(trendLineKey(side, next))
    next =
      drawTrendLinePartner(window, side, other, swapped) ??
      drawTrendLinePartner(window, side, other, swapped, true)
    // A line the Show setting hides would look like Swap deleted it.
  } while (next && !slopes(next, rules.show))
  if (!next) return null
  const changed = withLines({ ...pair, swapped }, { [side]: next }, state.through)
  return { ...state, pairs: { ...state.pairs, [id]: changed } }
}

/** How the newest decided breaks went, for "7 of the last 20". */
export function trendLineTrackRecord(breaks: readonly TrendLineBreak[]): {
  count: number
  keptGoing: number
} {
  const decided = breaks
    .filter((one) => one.keptGoing !== null)
    .slice(-NEWEST_BREAKS)
  return {
    count: decided.length,
    keptGoing: decided.filter((one) => one.keptGoing).length,
  }
}
