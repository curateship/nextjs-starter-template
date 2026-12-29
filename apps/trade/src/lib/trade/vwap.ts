import type { CandleBar } from "@/lib/protocols/contracts"
import { intervalMs, periodOpenTime } from "@/lib/trade/chart-history"
import type { ChartInterval } from "@/lib/trade/chart-interval"
import {
  minutesOfClockTime,
  zoneOffsetMinutes,
  zoneTimeAt,
  type TradingZoneId,
} from "@/lib/trade/chart-timezone"
import { MARKET_SESSIONS } from "@/lib/trade/market-sessions"

/**
 * VWAP: the average price paid, where busy candles count for more.
 *
 * Built from finished 15m candles of one source, whatever timeframe the chart
 * is on, so the line is the same number everywhere. The chart, a trading rule,
 * a backtest and a live run all come through `vwapTracks` and `vwapReading`.
 */

export const VWAP_LINES = ["day", "week", "month", "rolling"] as const
export type VwapLineId = (typeof VWAP_LINES)[number]

const DAY_MS = 86_400_000
/** What VWAP is built from, everywhere a candle source has it. */
export const VWAP_BASE_INTERVAL = "15m"
/** How many candles before a freak one its volume is compared with. */
const CAP_CANDLES = 20

export type VwapBar = Pick<
  CandleBar,
  "openTime" | "high" | "low" | "close" | "volume"
>

/** The candles a VWAP is built from, all of them from one source. */
export type VwapCandles = {
  /** 15m candles. 1m ones for a coin that only has recorded prices. */
  bars: VwapBar[]
  barMs: number
  /** Nothing from here on is missing. */
  loadedFrom: number
  /** The end of the newest candle that has finished. */
  through: number
  /** The source's 1m or 5m candles, for a chart that is on one of those. */
  fine: {
    bars: VwapBar[]
    barMs: number
    loadedFrom: number
    through: number
  } | null
  /** A stock, which can keep New York hours. */
  stock: boolean
  /**
   * "recent" is an exchange's own last ten days or so, and "recorded" is what
   * the app saw a coin trade at, with no volume.
   */
  source: "stored" | "recent" | "recorded"
}

/** The settings that change the numbers. */
export type VwapMaths = {
  /** When the day restarts, and how many minutes of it count. */
  zone: TradingZoneId
  startMinute: number
  /** Null counts until the next restart. */
  lengthMinutes: number | null
  /** Stocks count New York hours whatever the day is set to. */
  stockHours: boolean
  /** One candle counts for at most this many times the usual volume. */
  volumeCap: number | null
}

type VwapPeriod = {
  start: number
  /** When candles stop counting: the market's close, or the next start. */
  end: number
  /** When the next one starts. */
  next: number
  /** False on a stock's weekend. */
  counts: boolean
}

// --- When a line restarts ----------------------------------------------------

function instantOf(zone: string, dayNumber: number, minute: number): number {
  const wall = dayNumber * DAY_MS + minute * 60_000
  const guess = wall - zoneOffsetMinutes(zone, wall) * 60_000
  return wall - zoneOffsetMinutes(zone, guess) * 60_000
}

/** The day `time` belongs to, for a day that starts at a clock time in a zone. */
function dayPeriodAt(
  time: number,
  zone: string,
  minute: number,
  lengthMinutes: number | null,
  weekdaysOnly: boolean
): VwapPeriod {
  const local = zoneTimeAt(zone, time)
  const dayNumber =
    Date.UTC(local.year, local.month - 1, local.day) / DAY_MS -
    (local.minuteOfDay < minute ? 1 : 0)
  const start = instantOf(zone, dayNumber, minute)
  const next = instantOf(zone, dayNumber + 1, minute)
  const weekday = new Date(dayNumber * DAY_MS).getUTCDay()
  return {
    start,
    next,
    end:
      lengthMinutes === null
        ? next
        : Math.min(next, start + lengthMinutes * 60_000),
    counts: !weekdaysOnly || (weekday !== 0 && weekday !== 6),
  }
}

const NEW_YORK_OPENS = minutesOfClockTime(MARKET_SESSIONS.newYork.start)!
const NEW_YORK_LASTS =
  minutesOfClockTime(MARKET_SESSIONS.newYork.end)! - NEW_YORK_OPENS

function stockDayAt(time: number): VwapPeriod {
  return dayPeriodAt(
    time,
    MARKET_SESSIONS.newYork.zone,
    NEW_YORK_OPENS,
    NEW_YORK_LASTS,
    true
  )
}

/** The period of a line that holds `time`. The 24-hour line has none. */
export function vwapPeriodAt(
  line: Exclude<VwapLineId, "rolling">,
  time: number,
  maths: VwapMaths,
  stock: boolean
): VwapPeriod {
  if (line === "day") {
    return stock && maths.stockHours
      ? stockDayAt(time)
      : dayPeriodAt(
          time,
          maths.zone,
          maths.startMinute,
          maths.lengthMinutes,
          false
        )
  }
  const start = periodOpenTime(line === "week" ? "1w" : "1M", time)
  const date = new Date(start)
  const next =
    line === "week"
      ? start + 7 * DAY_MS
      : Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)
  return { start, end: next, next, counts: true }
}

// --- The running totals ------------------------------------------------------

/**
 * Prices are kept as a distance from the first one, so the spread stays exact
 * on a coin at $100,000 as well as one at a millionth of a dollar.
 */
type Totals = {
  from: number
  volume: number
  paid: number
  squared: number
  prices: number
  count: number
}

const middleOf = (bar: VwapBar) => (bar.high + bar.low + bar.close) / 3

const nothingYet = (from: number): Totals => ({
  from,
  volume: 0,
  paid: 0,
  squared: 0,
  prices: 0,
  count: 0,
})

function add(totals: Totals, price: number, volume: number, sign: 1 | -1 = 1) {
  const away = price - totals.from
  totals.volume += sign * volume
  totals.paid += sign * volume * away
  totals.squared += sign * volume * away * away
  totals.prices += sign * away
  totals.count += sign
}

/** One line worked out at every candle close of its source. */
type VwapTrack = {
  closesAt: number[]
  /** Not a number where there is no line. */
  value: number[]
  /** How far prices usually were from the line since the restart. */
  spread: number[]
  startedAt: number[]
  endsAt: number[]
  /** A plain average, because nothing in the period has a volume. */
  plain: boolean[]
  /** Every period, oldest first, with the last value it had. */
  periods: Array<VwapPeriod & { price: number; plain: boolean }>
}

/**
 * The most volume each candle may count for, Infinity where there is no cap.
 * One longer than the candles, for the one that is still open.
 */
function volumeCaps(bars: readonly VwapBar[], times: number | null): number[] {
  const caps = new Array<number>(bars.length + 1).fill(Number.POSITIVE_INFINITY)
  if (times === null) return caps
  let sum = 0
  for (let index = 0; index <= bars.length; index += 1) {
    if (index >= CAP_CANDLES) {
      if (sum > 0) caps[index] = (sum / CAP_CANDLES) * times
      sum -= bars[index - CAP_CANDLES].volume
    }
    if (index < bars.length) sum += bars[index].volume
  }
  return caps
}

function trackOf(
  line: VwapLineId,
  candles: VwapCandles,
  maths: VwapMaths,
  caps: readonly number[]
): VwapTrack {
  const { bars, barMs, stock } = candles
  const fine = candles.fine?.bars ?? []
  const fineMs = candles.fine?.barMs ?? 0
  const keepsHours = stock && maths.stockHours && line !== "rolling"
  // A capped candle is judged by the ones before it, so they have to be there.
  const wholeFrom =
    candles.loadedFrom +
    (maths.volumeCap === null ? 0 : CAP_CANDLES * barMs)

  const track: VwapTrack = {
    closesAt: [],
    value: [],
    spread: [],
    startedAt: [],
    endsAt: [],
    plain: [],
    periods: [],
  }
  const averages: number[] = []
  const first = bars[0] ?? fine[0]
  if (!first) return track

  let totals = nothingYet(middleOf(first))
  let period: VwapPeriod | null = null
  let periodFrom = 0
  let hours: VwapPeriod | null = null
  /** The oldest candle still inside the 24 hours. */
  let oldest = 0
  /** How many of the candles are in the totals. */
  let added = 0

  const closePeriod = () => {
    if (!period) return
    const to = track.value.length
    const plain = totals.volume === 0 && totals.count > 0
    let price = Number.NaN
    for (let index = periodFrom; index < to; index += 1) {
      if (plain) {
        track.value[index] = averages[index]
        track.plain[index] = true
      } else if (period.start < wholeFrom) {
        track.value[index] = Number.NaN
      }
      if (!Number.isNaN(track.value[index])) price = track.value[index]
    }
    track.periods.push({ ...period, price, plain })
  }

  /** Moves to the period and the market day that hold `time`. */
  const moveTo = (time: number) => {
    if (keepsHours && (!hours || time >= hours.next)) hours = stockDayAt(time)
    if (line === "rolling") return
    if (period && time < period.next) return
    closePeriod()
    period = vwapPeriodAt(line, time, maths, stock)
    periodFrom = track.value.length
    totals = nothingYet(totals.from)
  }

  const counts = (time: number) => {
    if (hours && !(hours.counts && time < hours.end)) return false
    return !period || (period.counts && time < period.end)
  }

  const dropBefore = (time: number) => {
    while (oldest < bars.length && bars[oldest].openTime < time) {
      if (oldest < added) {
        add(
          totals,
          middleOf(bars[oldest]),
          Math.min(bars[oldest].volume, caps[oldest]),
          -1
        )
      }
      oldest += 1
    }
    // Taking candles back off leaves a rounding crumb behind.
    if (totals.count === 0) totals = nothingYet(totals.from)
  }
  const write = (closesAt: number, opened: number, from: Totals) => {
    // Overnight a stock's week and month lines hold where they were. On a
    // weekend, and once a day has ended, there is no line.
    const shut =
      (hours !== null && !hours.counts) ||
      (period !== null && (!period.counts || opened >= period.end))
    const value =
      !shut && from.volume > 0
        ? from.from + from.paid / from.volume
        : Number.NaN
    const whole = line !== "rolling" || closesAt - DAY_MS >= wholeFrom
    const plain =
      line === "rolling" && from.count > 0 && !(from.volume > 0)
    const average =
      !shut && from.count > 0
        ? from.from + from.prices / from.count
        : Number.NaN
    const away = from.volume > 0 ? from.paid / from.volume : 0
    track.closesAt.push(closesAt)
    track.value.push(plain ? average : whole ? value : Number.NaN)
    track.spread.push(
      from.volume > 0
        ? Math.sqrt(Math.max(0, from.squared / from.volume - away * away))
        : Number.NaN
    )
    track.startedAt.push(period ? period.start : 0)
    track.endsAt.push(period ? period.end : Number.POSITIVE_INFINITY)
    track.plain.push(plain)
    averages.push(average)
  }

  let nextFine = 0
  /** Adds the 1m or 5m candles up to `until` onto a copy of the totals. */
  const writeFine = (until: number, blockIsWhole: boolean) => {
    let block = Number.NaN
    let partial = totals
    let room = 0
    while (nextFine < fine.length && fine[nextFine].openTime < until) {
      const bar = fine[nextFine]
      nextFine += 1
      const opens = Math.floor(bar.openTime / barMs) * barMs
      // The candles before this are already in the totals as 15m ones.
      if (added > 0 && opens < bars[added - 1].openTime + barMs) continue
      if (opens !== block) {
        block = opens
        moveTo(bar.openTime)
        if (line === "rolling") dropBefore(opens - DAY_MS)
        partial = { ...totals }
        room = caps[added]
      }
      const closesAt = bar.openTime + fineMs
      if (counts(bar.openTime)) {
        const volume = Math.min(bar.volume, room)
        room -= volume
        add(partial, middleOf(bar), volume)
      }
      // The 15m candle itself writes the end of its own stretch.
      if (blockIsWhole && closesAt >= until) continue
      write(closesAt, bar.openTime, partial)
    }
  }

  for (let index = 0; index < bars.length; index += 1) {
    const bar = bars[index]
    const closesAt = bar.openTime + barMs
    writeFine(bar.openTime, false)
    writeFine(closesAt, true)
    moveTo(bar.openTime)
    if (line === "rolling") dropBefore(closesAt - DAY_MS)
    if (counts(bar.openTime)) {
      add(totals, middleOf(bar), Math.min(bar.volume, caps[index]))
    }
    added = index + 1
    write(closesAt, bar.openTime, totals)
  }
  writeFine(Number.POSITIVE_INFINITY, false)
  closePeriod()
  return track
}

export type VwapTracks = Partial<Record<VwapLineId, VwapTrack>>

/** The lines asked for, each worked out in one pass over the candles. */
export function vwapTracks(
  candles: VwapCandles,
  maths: VwapMaths,
  lines: Iterable<VwapLineId>
): VwapTracks {
  const caps = volumeCaps(candles.bars, maths.volumeCap)
  const tracks: VwapTracks = {}
  for (const line of new Set(lines)) {
    tracks[line] = trackOf(line, candles, maths, caps)
  }
  return tracks
}

/** The last point that had closed by `time`, or -1. */
function pointAt(track: VwapTrack, time: number): number {
  let low = 0
  let high = track.closesAt.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (track.closesAt[middle] <= time) low = middle + 1
    else high = middle
  }
  return low - 1
}

type VwapNow = { value: number; spread: number; startedAt: number }

/** The line at one moment, or null when there is none then. */
export function vwapAt(track: VwapTrack, time: number): VwapNow | null {
  const index = pointAt(track, time)
  if (index < 0 || track.plain[index] || time >= track.endsAt[index]) {
    return null
  }
  const value = track.value[index]
  return Number.isNaN(value)
    ? null
    : {
        value,
        spread: track.spread[index],
        startedAt: track.startedAt[index],
      }
}

// --- What a chart reads ------------------------------------------------------

export type VwapColumn = {
  value: number[]
  spread: number[]
  startedAt: number[]
  plain: boolean[]
}

/** The lines at the close of each chart candle. Every list lines up with `times`. */
export type VwapReading = {
  times: number[]
  barMs: number
  /** A candle that closes after this is still open, and makes no arrow. */
  through: number
  /** Candles before this were built without their 1m or 5m part. */
  judgedFrom: number
  lines: Partial<Record<VwapLineId, VwapColumn>>
  /** The source's volume in each candle. */
  volume: number[]
  /**
   * Candles from before the chart's own first one, so its first arrows match
   * the run's. Nothing is drawn on them.
   */
  before?: readonly { openTime: number; close: number }[]
}

/** The same reading without the candles before `time`. */
export function vwapReadingFrom(reading: VwapReading, time: number): VwapReading {
  const first = reading.times.findIndex((one) => one >= time)
  if (first <= 0) return reading
  const lines: VwapReading["lines"] = {}
  for (const line of VWAP_LINES) {
    const column = reading.lines[line]
    if (!column) continue
    lines[line] = {
      value: column.value.slice(first),
      spread: column.spread.slice(first),
      startedAt: column.startedAt.slice(first),
      plain: column.plain.slice(first),
    }
  }
  return {
    ...reading,
    times: reading.times.slice(first),
    volume: reading.volume.slice(first),
    lines,
  }
}

/**
 * The lines read at the close of every candle, plus one last point for the
 * candle that is still open.
 */
export function vwapReading(
  opens: readonly number[],
  interval: ChartInterval,
  candles: VwapCandles,
  tracks: VwapTracks
): VwapReading {
  const step = intervalMs(interval)
  const inside = step < candles.barMs
  const { fine } = candles
  const through = inside && fine ? fine.through : candles.through
  const judgedFrom = inside
    ? fine
      ? Math.ceil(fine.loadedFrom / candles.barMs) * candles.barMs
      : Number.POSITIVE_INFINITY
    : candles.loadedFrom

  const times = [...opens]
  const newest = times.at(-1)
  if (newest !== undefined && newest + step <= through) {
    times.push(Math.floor(through / step) * step)
  }

  const lines: VwapReading["lines"] = {}
  for (const line of VWAP_LINES) {
    const track = tracks[line]
    if (!track) continue
    const column: VwapColumn = {
      value: [],
      spread: [],
      startedAt: [],
      plain: [],
    }
    let last = -1
    for (const open of times) {
      const closes = open + step
      let point = last
      while (
        last + 1 < track.closesAt.length &&
        track.closesAt[last + 1] <= closes
      ) {
        last += 1
        // A market that shut part way through the candle keeps its last value.
        if (
          !Number.isNaN(track.value[last]) ||
          point < 0 ||
          track.startedAt[last] !== track.startedAt[point]
        ) {
          point = last
        }
      }
      if (point >= 0 && track.closesAt[point] <= open) point = last
      const until = closes > through ? Math.max(open, through) : closes
      const there =
        point >= 0 &&
        (track.closesAt[point] > open ||
          (closes > through
            ? until < track.endsAt[point]
            : until <= track.endsAt[point]))
      column.value.push(there ? track.value[point] : Number.NaN)
      column.spread.push(there ? track.spread[point] : Number.NaN)
      column.startedAt.push(there ? track.startedAt[point] : Number.NaN)
      column.plain.push(there && track.plain[point])
    }
    lines[line] = column
  }

  const source = inside ? (fine?.bars ?? []) : candles.bars
  const volume: number[] = []
  let next = 0
  for (const open of times) {
    while (next < source.length && source[next].openTime < open) next += 1
    let sum = 0
    while (next < source.length && source[next].openTime < open + step) {
      sum += source[next].volume
      next += 1
    }
    volume.push(open >= judgedFrom ? sum : Number.NaN)
  }

  return { times, barMs: step, through, judgedFrom, lines, volume }
}

// --- Past levels -------------------------------------------------------------

/** Where a finished period's VWAP ended, and no candle has been back since. */
export type VwapLevel = {
  /** "day:1766534400000", the line and when its period started. */
  id: string
  line: Exclude<VwapLineId, "rolling">
  /** The newest finished one of its line: yesterday, last week, last month. */
  newest: boolean
  /** When its period started. */
  startedAt: number
  /** Where the flat line is drawn from. */
  from: number
  price: number
}

const LEVEL_DAYS = 30
/** So 100 and 100.2 are 0.2% apart, whatever the sum makes of it. */
const ROUNDING = 1e-9

/**
 * Whether price has been back to a level since its period ended. Read from
 * the candles the VWAP itself is built from, so a level is there or gone on
 * every timeframe alike.
 */
function touchedSince(
  price: number,
  end: number,
  bars: readonly VwapBar[]
): boolean {
  let side = 0
  for (let index = bars.length - 1; index >= 0; index -= 1) {
    if (bars[index].openTime >= end) continue
    side = Math.sign(bars[index].close - price)
    break
  }
  for (let index = bars.length - 1; index >= 0; index -= 1) {
    const bar = bars[index]
    if (bar.openTime < end) break
    if (bar.low <= price && bar.high >= price) return true
    // Price that jumped over the level has been through it too.
    if (side !== 0 && Math.sign(bar.close - price) !== side) return true
  }
  return false
}

export function vwapLevels(
  candles: VwapCandles,
  tracks: VwapTracks,
  wanted: { day: boolean; week: boolean; month: boolean; older: number }
): VwapLevel[] {
  const levels: VwapLevel[] = []
  for (const line of ["month", "week", "day"] as const) {
    const older = line === "day" ? wanted.older : 0
    if (!wanted[line] && older === 0) continue
    const finished = (tracks[line]?.periods ?? []).filter(
      (one) => one.counts && one.end <= candles.through
    )
    let left = older
    for (let index = finished.length - 1; index >= 0; index -= 1) {
      const { start, end, next, price, plain } = finished[index]
      const newest = index === finished.length - 1
      if (!newest) {
        if (left === 0) break
        if (start < candles.through - LEVEL_DAYS * DAY_MS) break
      }
      if (newest && !wanted[line]) continue
      if (plain || Number.isNaN(price)) continue
      if (touchedSince(price, end, candles.bars)) continue
      if (!newest) left -= 1
      levels.push({
        id: `${line}:${start}`,
        line,
        newest,
        startedAt: start,
        // A stock's next day may not have opened yet.
        from: next <= candles.through ? next : end,
        price,
      })
    }
  }
  return levels
}

/** Levels within `percent` of each other, drawn as one at their average. */
export type VwapLevelGroup = { price: number; from: number; levels: VwapLevel[] }

export function groupVwapLevels(
  levels: readonly VwapLevel[],
  percent: number | null
): VwapLevelGroup[] {
  const groups: VwapLevel[][] = []
  for (const level of [...levels].sort((one, two) => one.price - two.price)) {
    const group = groups.at(-1)
    if (
      group &&
      percent !== null &&
      ((level.price - group[0].price) / group[0].price) * 100 <=
        percent + ROUNDING
    ) {
      group.push(level)
    } else {
      groups.push([level])
    }
  }
  return groups.map((group) => ({
    price: group.reduce((sum, one) => sum + one.price, 0) / group.length,
    from: Math.min(...group.map((one) => one.from)),
    levels: [...group].sort((one, two) => two.startedAt - one.startedAt),
  }))
}
