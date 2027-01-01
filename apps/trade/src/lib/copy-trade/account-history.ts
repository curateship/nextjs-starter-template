import { periodDays, type TraderPeriod } from "@/lib/copy-trade/rules"

/**
 * What an account made in percent, and its worst stretch, from the two lines
 * Hyperliquid keeps for every wallet: what the account was worth, and what it
 * had made, at the same moments.
 *
 * **The percent is Hyperliquid's own sum.** Its leaderboard divides the
 * dollars made by the most the owner ever had put in, and gives the answer
 * for a day, a week, a month and all time. It has no 90 days, so Trade does
 * that one itself, the same way. Checked against 29 periods of real wallets
 * on 31 Dec 2026: 25 came out within 2 in every 100 of Hyperliquid's figure.
 *
 * Nothing here talks to an exchange or a clock; `now` is handed in.
 */

/** One moment: what the account was worth, and what it had made by then. */
export type AccountPoint = { at: number; value: number; made: number }

const DAY_MS = 86_400_000

/**
 * The long line up to where the short one starts, then the short one. The
 * all-time line of an old account has a point every week or two, and the
 * month's has one or two a day. Each counts what it made from its own start,
 * so the month's is lifted to sit on the end of the long one.
 */
export function joinHistories(
  allTime: readonly AccountPoint[],
  month: readonly AccountPoint[]
): AccountPoint[] {
  if (month.length === 0) return [...allTime]
  const starts = month[0].at
  const before = allTime.filter((point) => point.at < starts)
  if (before.length === 0) return [...month]
  const madeAtEnd = allTime[allTime.length - 1].made
  const lift = madeAtEnd - month[month.length - 1].made
  return [
    ...before,
    ...month.map((point) => ({ ...point, made: point.made + lift })),
  ]
}

/** Several wallets as one account: every line held level between its points. */
export function addHistories(
  histories: readonly (readonly AccountPoint[])[]
): AccountPoint[] {
  const filled = histories.filter((history) => history.length > 0)
  if (filled.length <= 1) return [...(filled[0] ?? [])]
  const moments = [
    ...new Set(filled.flatMap((history) => history.map((point) => point.at))),
  ].sort((a, b) => a - b)
  const next = filled.map(() => 0)
  return moments.map((at) => {
    let value = 0
    let made = 0
    filled.forEach((history, which) => {
      while (history[next[which]]?.at <= at) next[which] += 1
      const point = history[next[which] - 1]
      if (!point) return
      value += point.value
      made += point.made
    })
    return { at, value, made }
  })
}

/** The points inside a period, and the one just before it to measure from. */
function pointsIn(
  history: readonly AccountPoint[],
  period: TraderPeriod,
  now: number
): AccountPoint[] {
  const days = periodDays(period)
  if (days === null) return [...history]
  const since = now - days * DAY_MS
  const first = history.findIndex((point) => point.at >= since)
  if (first < 0) return history.slice(-1)
  return history.slice(Math.max(0, first - 1))
}

/** The most dollars the owner had put in at once, and what came of them. */
function madeOn(points: readonly AccountPoint[]): { made: number; most: number } {
  let putIn = points[0].value
  let most = putIn
  for (let at = 1; at < points.length; at += 1) {
    const grew = points[at].value - points[at - 1].value
    const made = points[at].made - points[at - 1].made
    putIn += grew - made
    most = Math.max(most, putIn)
  }
  return { made: points[points.length - 1].made - points[0].made, most }
}

/**
 * Dollars made for every dollar the owner had put in at the most, as a
 * percent, or null when there was no money in the account to measure by.
 */
export function madePercent(
  history: readonly AccountPoint[],
  period: TraderPeriod,
  now: number
): number | null {
  const points = pointsIn(history, period, now)
  if (points.length < 2) return null
  const { made, most } = madeOn(points)
  return most > 0 ? (made / most) * 100 : null
}

export type AccountLine = {
  /** Percent made since the period began. */
  points: { at: number; percent: number }[]
  /** The worst stretch, from its high to its low, or null when it never fell. */
  worst: Stretch | null
  /** Before this moment the points are days or weeks apart, or null when none are. */
  roughUntil: number | null
}

const FAR_APART_MS = 4 * DAY_MS

/**
 * The account over a period as a line of percent made, or null with nothing to
 * draw. It ends on `shown`, the percent the table and the right panel give,
 * which for 30 days and All is Hyperliquid's own: the same dollars over a
 * slightly different sum of money put in.
 */
export function accountLine(
  history: readonly AccountPoint[],
  period: TraderPeriod,
  now: number,
  shown: number | null
): AccountLine | null {
  const points = pointsIn(history, period, now)
  if (points.length < 2) return null
  const { made, most } = madeOn(points)
  const over = shown !== null && shown * made > 0 ? (made / shown) * 100 : most
  if (!(over > 0)) return null
  const spread = points.filter((point, at) => at > 0 && point.at - points[at - 1].at > FAR_APART_MS)
  const worst = worstStretch(points)
  return {
    points: points.map((point) => ({ at: point.at, percent: ((point.made - points[0].made) / over) * 100 })),
    worst: worst.percent > 0 ? worst : null,
    roughUntil: spread.at(-1)?.at ?? null,
  }
}

/**
 * The biggest fall from a high to the low after it, as a percent of the high.
 *
 * Money paid in or taken out is not a gain or a fall, so each step is what
 * was made over what was there to make it with, and the steps are joined up.
 */
export function worstStretchPercent(
  history: readonly AccountPoint[],
  period: TraderPeriod,
  now: number
): number | null {
  const points = pointsIn(history, period, now)
  return points.length < 2 ? null : worstStretch(points).percent
}

type Stretch = { percent: number; from: number; to: number }

function worstStretch(points: readonly AccountPoint[]): Stretch {
  let level = 1
  let high = 1
  let highAt = points[0].at
  let worst: Stretch = { percent: 0, from: highAt, to: highAt }
  for (let at = 1; at < points.length; at += 1) {
    const before = points[at - 1]
    const after = points[at]
    const made = after.made - before.made
    const base = Math.max(before.value, after.value - made)
    if (base > 0) level *= 1 + Math.max(-1, made / base)
    if (level >= high) {
      high = level
      highAt = after.at
    }
    const fell = (1 - level / high) * 100
    if (fell > worst.percent) worst = { percent: fell, from: highAt, to: after.at }
  }
  return worst
}

/** What the account was worth just before a moment, or null before its first. */
export function worthBefore(
  history: readonly AccountPoint[],
  at: number
): number | null {
  let worth: number | null = null
  for (const point of history) {
    if (point.at >= at) break
    worth = point.value
  }
  return worth
}
