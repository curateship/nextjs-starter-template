import { intervalMs, MOST_BARS_A_CHART_ASKS_FOR } from "@/lib/trade/chart-history"
import type { ChartInterval } from "@/lib/trade/chart-interval"
import {
  clockTimeOfMinutes,
  minutesOfClockTime,
  readTradingZone,
  TRADING_ZONES,
} from "@/lib/trade/chart-timezone"
import {
  readIndicatorParams,
  type IndicatorCandle,
  type IndicatorContext,
  type IndicatorDot,
  type IndicatorField,
  type IndicatorLine,
  type IndicatorModule,
  type IndicatorPaint,
  type IndicatorParams,
  type IndicatorSide,
  type IndicatorTint,
} from "@/lib/trade/indicators/contract"
import { TIMEFRAME_NAMES } from "@/lib/trade/indicators/trend-lines"
import { MARKET_SESSIONS } from "@/lib/trade/market-sessions"
import {
  VWAP_LINES,
  vwapPeriodAt,
  vwapReadingFrom,
  type VwapCandles,
  type VwapColumn,
  type VwapLineId,
  type VwapMaths,
  type VwapReading,
} from "@/lib/trade/vwap"
import {
  AGREEING_LINES,
  vwapCrosses,
  type VwapCrossRules,
} from "@/lib/trade/vwap-crosses"

/**
 * VWAP: the menu row, its settings, and what is drawn from them.
 *
 * The numbers come from `vwap.ts` and the arrows from `vwap-crosses.ts`. Past
 * levels are clickable, so `vwap-level-layer.tsx` draws those.
 */

export const VWAP = "vwap"

const LINE_OPTIONS = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "rolling", label: "24 hours" },
]
const LINE_NAMES: Record<VwapLineId, string> = {
  day: "VWAP",
  week: "Week VWAP",
  month: "Month VWAP",
  rolling: "24h VWAP",
}
const AVERAGE_NAMES: Record<VwapLineId, string> = {
  day: "Average",
  week: "Week average",
  month: "Month average",
  rolling: "24h average",
}

/** Every timeframe a line can be on, shortest first. */
const DAY_TIMEFRAMES = ["1m", "5m", "15m", "1h", "4h"] as const
const LONG_TIMEFRAMES = [...DAY_TIMEFRAMES, "1d"] as const

const choices = (values: readonly string[], unit = "") =>
  values.map((value) => ({ value, label: `${value}${unit}` }))

const onOff = (
  key: string,
  label: string,
  hint: string,
  fallback = false
): IndicatorField => ({ key, label, hint, kind: "switch", fallback })

const LINES: IndicatorField[] = [
  onOff(
    "dayLine",
    "Day line",
    "The average price paid since the day started. Busy candles count for more.",
    true
  ),
  onOff("weekLine", "Week line", "The same average since Monday, midnight UTC."),
  onOff(
    "monthLine",
    "Month line",
    "The same average since the 1st of the month, midnight UTC."
  ),
  onOff(
    "rollingLine",
    "24-hour line",
    "At every candle, the average of the 24 hours before it. It never restarts."
  ),
  {
    key: "dayStart",
    label: "The day starts at",
    hint: "Each market's open is in that city's own time, whatever clock the chart is on.",
    kind: "choice",
    options: [
      { value: "utc", label: "Midnight UTC" },
      { value: "newYork", label: "New York, 09:30" },
      { value: "london", label: "London, 08:00" },
      { value: "tokyo", label: "Tokyo, 09:00" },
      { value: "sydney", label: "Sydney, 10:00" },
      { value: "custom", label: "A time I pick" },
    ],
    fallback: "utc",
  },
  {
    key: "startTime",
    label: "Start time",
    hint: "The day line starts again at this time every day.",
    kind: "time",
    fallback: "00:00",
  },
  {
    key: "startZone",
    label: "Start time's timezone",
    hint: "The clock the start time is on. It doesn't follow the chart's clock.",
    kind: "choice",
    options: TRADING_ZONES.map(({ id, label }) => ({ value: id, label })),
    fallback: "UTC",
  },
  onOff(
    "stopAtClose",
    "Stop at the market's close",
    "New York closes at 16:00, London at 16:30, Tokyo at 15:00 and Sydney at 16:00, each in its own time.",
    true
  ),
  onOff(
    "stockHours",
    "Stocks use New York hours",
    "On a stock, the day runs from 09:30 to 16:00 New York time, and the week and month lines count only those hours. Coins aren't affected.",
    true
  ),
  onOff(
    "freakCap",
    "Ignore freak candles",
    "One candle with a huge volume can pull the line toward it. This limits how much one candle counts for. Other charts don't do this, so the line can differ from theirs."
  ),
  {
    key: "freakTimes",
    label: "Most one candle counts for",
    hint: "How many times the average volume of the 20 candles before it.",
    kind: "number",
    min: 2,
    max: 50,
    fallback: 5,
  },
]

const SPREADS = ["0.5", "1", "1.5", "2", "2.5", "3"]
const PERCENTS = ["0.25", "0.5", "1", "1.5", "2", "3", "5"]

const BANDS: IndicatorField[] = [
  onOff("nearBands", "Near bands", "One line above VWAP and one below it."),
  onOff("farBands", "Far bands", "A second pair, farther out."),
  {
    key: "bandLine",
    label: "Bands go around",
    hint: "The line the bands are measured from.",
    kind: "choice",
    options: LINE_OPTIONS,
    fallback: "day",
  },
  {
    key: "bandKind",
    label: "Measured in",
    hint: "Usual spread is how far prices were from the line since it started, so the bands widen when price moves a lot. Percent keeps the same distance.",
    kind: "choice",
    options: [
      { value: "spread", label: "Usual spread" },
      { value: "percent", label: "Percent" },
    ],
    fallback: "spread",
  },
  {
    key: "nearSpread",
    label: "Near bands at",
    hint: "How many times the usual spread.",
    kind: "choice",
    options: choices(SPREADS, "×"),
    fallback: "1",
  },
  {
    key: "farSpread",
    label: "Far bands at",
    hint: "How many times the usual spread.",
    kind: "choice",
    options: choices(SPREADS, "×"),
    fallback: "2",
  },
  {
    key: "nearPercent",
    label: "Near bands at",
    hint: "How far above and below the line.",
    kind: "choice",
    options: choices(PERCENTS, "%"),
    fallback: "1",
  },
  {
    key: "farPercent",
    label: "Far bands at",
    hint: "How far above and below the line.",
    kind: "choice",
    options: choices(PERCENTS, "%"),
    fallback: "2",
  },
  onOff("bandShade", "Shade between the bands", "A faint tint behind the lines."),
]

const LEVELS: IndicatorField[] = [
  onOff(
    "dayLevel",
    "Yesterday's last VWAP",
    "A flat line where yesterday's VWAP finished. On a stock, the last trading day's. Every level here goes once price touches it.",
    true
  ),
  onOff(
    "weekLevel",
    "Last week's VWAP",
    "A flat line where last week's VWAP finished."
  ),
  onOff(
    "monthLevel",
    "Last month's VWAP",
    "A flat line where last month's VWAP finished."
  ),
  onOff(
    "olderLevels",
    "Levels never revisited",
    "The same line for days before yesterday, from the last 30 days, until price touches it."
  ),
  {
    key: "olderCount",
    label: "How many",
    hint: "The newest ones are kept.",
    kind: "number",
    min: 1,
    max: 10,
    fallback: 10,
  },
  onOff(
    "lineUp",
    "Levels that line up",
    "Levels close to each other are drawn as one thicker line, at their average price."
  ),
  {
    key: "lineUpPercent",
    label: "How close",
    hint: "How far apart they can be and still count as lined up.",
    kind: "choice",
    options: choices(["0.1", "0.2", "0.3", "0.5", "1"], "%"),
    fallback: "0.2",
  },
]

const ARROWS: IndicatorField[] = [
  onOff(
    "arrows",
    "Cross arrows",
    "A teal arrow when a candle closes above VWAP after closing below it, and a red one for the other way."
  ),
  {
    key: "arrowKind",
    label: "Arrow when",
    hint: "All lines agree waits for a close above, or below, the day, week and month lines together. It works with those lines hidden.",
    kind: "choice",
    options: [
      { value: "crosses", label: "Price crosses a line" },
      { value: "agree", label: "All lines agree" },
      { value: "both", label: "Both" },
    ],
    fallback: "crosses",
  },
  {
    key: "arrowLine",
    label: "Line to cross",
    hint: "The line the arrows watch, even while it is hidden.",
    kind: "choice",
    options: LINE_OPTIONS,
    fallback: "day",
  },
  onOff("buyArrows", "Buy arrows", "Off means crosses up aren't looked for.", true),
  onOff(
    "sellArrows",
    "Sell arrows",
    "Off means crosses down aren't looked for.",
    true
  ),
  onOff(
    "secondClose",
    "Wait for a second close",
    "The arrow waits for two closes in a row on the new side.",
    true
  ),
  onOff(
    "skipQuiet",
    "Skip quiet crosses",
    "The candle that crossed needs more volume than the average of the ones before it.",
    true
  ),
  {
    key: "quietCandles",
    label: "Compared to the last N candles",
    hint: "How many candles before the cross make the average.",
    kind: "number",
    min: 1,
    max: 200,
    fallback: 20,
  },
  onOff(
    "skipStart",
    "Skip the jumpy start",
    "No arrows just after the line starts again, when a few candles can move it a lot.",
    true
  ),
  {
    key: "skipMinutes",
    label: "Minutes to skip",
    hint: "Candles that close this soon after a restart make no arrow.",
    kind: "number",
    min: 1,
    max: 1_440,
    fallback: 60,
  },
  onOff(
    "byPercent",
    "Cross by a set percent",
    "The close has to be at least this far past the line.",
    true
  ),
  {
    key: "crossPercent",
    label: "How far past",
    hint: "Measured from the line to the candle's close.",
    kind: "choice",
    options: choices(["0.1", "0.2", "0.3", "0.5", "1"], "%"),
    fallback: "0.2",
  },
  onOff(
    "agreeWeek",
    "Agree with the week line",
    "Buy arrows only above the week's VWAP, and sell arrows only below it."
  ),
]

const LOOK: IndicatorField[] = [
  onOff(
    "sideColor",
    "Day line shows the side",
    "Teal while candles close above it, red while they close below.",
    true
  ),
  {
    key: "dayColor",
    label: "Day color",
    hint: "The day line's color when it doesn't show the side, and its bands'.",
    kind: "color",
    fallback: "#0284c7",
  },
  {
    key: "weekColor",
    label: "Week color",
    hint: "The color of the week line and its bands.",
    kind: "color",
    fallback: "#d946ef",
  },
  {
    key: "monthColor",
    label: "Month color",
    hint: "The color of the month line and its bands.",
    kind: "color",
    fallback: "#ca8a04",
  },
  {
    key: "rollingColor",
    label: "24-hour color",
    hint: "The color of the 24-hour line and its bands.",
    kind: "color",
    fallback: "#8b5cf6",
  },
  {
    key: "thickness",
    label: "Thickness",
    hint: "How thick the lines are.",
    kind: "choice",
    options: [
      { value: "thin", label: "Thin" },
      { value: "normal", label: "Normal" },
      { value: "thick", label: "Thick" },
    ],
    fallback: "normal",
  },
  {
    key: "style",
    label: "Style",
    hint: "How the lines are drawn. Bands are always thin.",
    kind: "choice",
    options: [
      { value: "solid", label: "Solid" },
      { value: "dashed", label: "Dashed" },
    ],
    fallback: "solid",
  },
  onOff(
    "tags",
    "Name tag on the line",
    "A small tag at the right end of each line, with its name and price.",
    true
  ),
  {
    key: "past",
    label: "Past days to show",
    hint: "Counts days for the day line, weeks for the week line and months for the month line.",
    kind: "number",
    min: 0,
    max: 10,
    fallback: 0,
  },
  onOff("fade", "Fade older days", "Each older line is fainter.", true),
  onOff(
    "dots",
    "Dots where price touched",
    "A dot where a candle reached the day line and closed back on the side it came from."
  ),
]

const TIMEFRAMES: IndicatorField[] = (
  [
    ["day", "Day line", DAY_TIMEFRAMES, "1m", "4h"],
    ["week", "Week line", LONG_TIMEFRAMES, "15m", "1d"],
    ["month", "Month line", LONG_TIMEFRAMES, "1h", "1d"],
    ["rolling", "24-hour line", DAY_TIMEFRAMES, "1m", "4h"],
  ] as const
).flatMap(([line, name, timeframes, from, to]): IndicatorField[] => {
  const options = timeframes.map((value) => ({
    value,
    label: TIMEFRAME_NAMES[value],
  }))
  return [
    {
      key: `${line}From`,
      label: `${name}: show from`,
      hint: "The shortest timeframe it is drawn on. Its bands and past levels follow it.",
      kind: "choice",
      options,
      fallback: from,
    },
    {
      key: `${line}To`,
      label: `${name}: show up to`,
      hint: "The longest timeframe it is drawn on.",
      kind: "choice",
      options,
      fallback: to,
    },
  ]
})

const FIELDS = [
  ...LINES,
  ...BANDS,
  ...LEVELS,
  ...ARROWS,
  ...LOOK,
  ...TIMEFRAMES,
]
const keysOf = (fields: IndicatorField[]) => fields.map(({ key }) => key)

// --- Reading the settings ----------------------------------------------------

export type VwapSettings = {
  maths: VwapMaths
  lines: Record<
    VwapLineId,
    { on: boolean; color: string; from: ChartInterval; to: ChartInterval }
  >
  bands: {
    line: VwapLineId
    percent: boolean
    /** Null while that pair is switched off. */
    near: number | null
    far: number | null
    /** The sizes themselves, for a rule that reads bands nobody has drawn. */
    sizes: { near: number; far: number }
    shade: boolean
  }
  levels: {
    day: boolean
    week: boolean
    month: boolean
    older: number
    lineUp: number | null
  }
  arrows: boolean
  crosses: VwapCrossRules
  sideColor: boolean
  thickness: number
  dashed: boolean
  tags: boolean
  past: number
  fade: boolean
  dots: boolean
}

/** 09:10 becomes 09:15, the next candle VWAP can start on. */
function startMinuteOf(time: string): number {
  return (Math.ceil((minutesOfClockTime(time) ?? 0) / 15) * 15) % 1_440
}

export function readVwapSettings(params: IndicatorParams): VwapSettings {
  const read = readIndicatorParams(FIELDS, params)
  const isOn = (key: string) => read[key] === true
  const word = (key: string) => String(read[key])
  const count = (key: string) => Number(read[key])

  const session =
    MARKET_SESSIONS[word("dayStart") as keyof typeof MARKET_SESSIONS]
  const opens = session ? minutesOfClockTime(session.start)! : 0
  const custom = word("dayStart") === "custom"
  const percent = word("bandKind") === "percent"
  const sizes = {
    near: count(percent ? "nearPercent" : "nearSpread"),
    far: count(percent ? "farPercent" : "farSpread"),
  }
  const line = (id: VwapLineId) => ({
    on: isOn(`${id}Line`),
    color: word(`${id}Color`),
    from: word(`${id}From`) as ChartInterval,
    to: word(`${id}To`) as ChartInterval,
  })

  return {
    maths: {
      zone: session?.zone ?? (custom ? readTradingZone(read.startZone) : "UTC"),
      startMinute: session ? opens : custom ? startMinuteOf(word("startTime")) : 0,
      lengthMinutes:
        session && isOn("stopAtClose")
          ? minutesOfClockTime(session.end)! - opens
          : null,
      stockHours: isOn("stockHours"),
      volumeCap: isOn("freakCap") ? count("freakTimes") : null,
    },
    lines: {
      day: line("day"),
      week: line("week"),
      month: line("month"),
      rolling: line("rolling"),
    },
    bands: {
      line: word("bandLine") as VwapLineId,
      percent,
      near: isOn("nearBands") ? sizes.near : null,
      far: isOn("farBands") ? sizes.far : null,
      sizes,
      shade: isOn("bandShade"),
    },
    levels: {
      day: isOn("dayLevel"),
      week: isOn("weekLevel"),
      month: isOn("monthLevel"),
      older: isOn("olderLevels") ? count("olderCount") : 0,
      lineUp: isOn("lineUp") ? count("lineUpPercent") : null,
    },
    arrows: isOn("arrows"),
    crosses: {
      kind: word("arrowKind") as VwapCrossRules["kind"],
      line: word("arrowLine") as VwapLineId,
      buys: isOn("buyArrows"),
      sells: isOn("sellArrows"),
      secondClose: isOn("secondClose"),
      quietCandles: isOn("skipQuiet") ? count("quietCandles") : null,
      skipMinutes: isOn("skipStart") ? count("skipMinutes") : null,
      percent: isOn("byPercent") ? count("crossPercent") : null,
      agreeWeek: isOn("agreeWeek"),
    },
    sideColor: isOn("sideColor"),
    thickness: ["thin", "normal", "thick"].indexOf(word("thickness")),
    dashed: word("style") === "dashed",
    tags: isOn("tags"),
    past: count("past"),
    fade: isOn("fade"),
    dots: isOn("dots"),
  }
}

/** Whether a line, its bands and its past levels belong on this timeframe. */
export function vwapLineFits(
  settings: VwapSettings,
  line: VwapLineId,
  interval: ChartInterval
): boolean {
  const { from, to } = settings.lines[line]
  const size = intervalMs(interval)
  return size >= intervalMs(from) && size <= intervalMs(to)
}

/** The lines the arrows read. */
function crossLines(rules: VwapCrossRules): VwapLineId[] {
  return [
    ...(rules.kind === "agree" ? [] : [rules.line]),
    ...(rules.kind === "crosses" ? [] : AGREEING_LINES),
    ...(rules.agreeWeek ? (["week"] as const) : []),
  ]
}

const TIMEFRAMES_WITH_VWAP: readonly ChartInterval[] = LONG_TIMEFRAMES

/** What an automation or a backtest has to work out. */
export function vwapTradeLines(settings: VwapSettings): VwapLineId[] {
  return [...new Set(crossLines(settings.crosses))]
}

/** Every line a chart has to work out for these settings. */
export function vwapChartLines(
  settings: VwapSettings,
  interval: ChartInterval
): VwapLineId[] {
  if (!TIMEFRAMES_WITH_VWAP.includes(interval)) return []
  const { bands, levels } = settings
  const fitting = VWAP_LINES.filter((line) => {
    if (!vwapLineFits(settings, line, interval)) return false
    return (
      settings.lines[line].on ||
      (bands.line === line && (bands.near !== null || bands.far !== null)) ||
      (line !== "rolling" && levels[line]) ||
      (line === "day" && levels.older > 0)
    )
  })
  return [
    ...new Set([
      ...fitting,
      ...(settings.arrows ? crossLines(settings.crosses) : []),
    ]),
  ]
}

const DAY_MS = 86_400_000
/** The longest one period of a line can be, with room for a long weekend. */
const LONGEST: Record<VwapLineId, number> = {
  day: 5 * DAY_MS,
  week: 7 * DAY_MS,
  month: 31 * DAY_MS,
  rolling: DAY_MS,
}
/** The 15m candles the store keeps, which is as far back as VWAP goes. */
const FARTHEST_MS = MOST_BARS_A_CHART_ASKS_FOR * intervalMs("15m")

/** How far back the lines have to be loaded to be right at `time`. */
export function vwapLoadFrom(
  settings: VwapSettings,
  lines: readonly VwapLineId[],
  time: number
): number {
  let from = time
  for (const line of lines) {
    const start =
      line === "rolling"
        ? time - DAY_MS
        : Math.min(
            vwapPeriodAt(line, time, settings.maths, false).start,
            line === "day" ? time - DAY_MS : time
          )
    from = Math.min(from, start)
  }
  // The day before it as well, for what a freak candle is compared with.
  return Math.floor(from / DAY_MS - 1) * DAY_MS
}

/** How far back to read: first enough to draw something, then all of it. */
export type VwapReach = { first: number; all: number }

/**
 * How far back a chart asks for. Arrows and the 24-hour line run the whole
 * length of the chart, which a new coin takes over ten seconds to download, so
 * the newest lines and levels don't wait for them.
 */
export function vwapChartReach(
  settings: VwapSettings,
  interval: ChartInterval,
  now: number
): VwapReach {
  const lines = vwapChartLines(settings, interval)
  let back = 0
  const reach = (ms: number) => {
    back = Math.max(back, ms)
  }
  for (const line of lines) {
    if (line !== "rolling") reach(LONGEST[line] * (settings.past + 1))
  }
  if (lines.includes("day") && settings.levels.day) reach(2 * LONGEST.day)
  if (lines.includes("day") && settings.levels.older > 0) reach(33 * DAY_MS)
  if (lines.includes("week") && settings.levels.week) reach(14 * DAY_MS)
  if (lines.includes("month") && settings.levels.month) reach(62 * DAY_MS)
  const from = () =>
    Math.max(
      vwapLoadFrom(settings, lines, now - back),
      // Rounded so the same settings ask for the same candles all day.
      Math.ceil((now - FARTHEST_MS) / DAY_MS) * DAY_MS
    )
  const first = from()
  if (settings.arrows || lines.includes("rolling")) {
    reach(MOST_BARS_A_CHART_ASKS_FOR * intervalMs(interval))
  }
  return { first, all: from() }
}

// --- What is drawn -----------------------------------------------------------

const WIDTHS = [1, 1.75, 2.5]
const BAND_WIDTH = 1
const BAND_OPACITY = 0.65
const TINTS = { near: 0.09, far: 0.045 }
/** The faintest an older line gets, which still reads in dark mode. */
const FAINTEST = 0.4

/** One stretch of a line with no break in it, as positions in the reading. */
type Run = { startedAt: number; from: number; to: number; age: number }

/** The runs to draw, newest period first, at most `past` periods before it. */
function runsOf(column: VwapColumn, past: number): Run[] {
  const runs: Run[] = []
  let age = -1
  let period = Number.NaN
  let index = column.value.length - 1
  while (index >= 0) {
    if (Number.isNaN(column.value[index])) {
      index -= 1
      continue
    }
    const startedAt = column.startedAt[index]
    if (startedAt !== period) {
      period = startedAt
      age += 1
      if (age > past) break
    }
    const to = index
    while (
      index >= 0 &&
      column.startedAt[index] === startedAt &&
      !Number.isNaN(column.value[index])
    ) {
      index -= 1
    }
    runs.push({ startedAt, from: index + 1, to, age })
  }
  return runs
}

const fadeOf = (settings: VwapSettings, age: number) =>
  settings.fade && settings.past > 0
    ? 1 - (1 - FAINTEST) * (age / settings.past)
    : 1

/** Which side of the line each candle closed on. An open one keeps the last. */
function sidesOf(
  column: VwapColumn,
  reading: VwapReading,
  closes: ReadonlyMap<number, IndicatorCandle>
): IndicatorSide[] {
  let side: IndicatorSide = "up"
  return reading.times.map((time, index) => {
    const candle = closes.get(time)
    const value = column.value[index]
    if (
      candle &&
      !Number.isNaN(value) &&
      time + reading.barMs <= reading.through &&
      candle.close !== value
    ) {
      side = candle.close > value ? "up" : "down"
    }
    return side
  })
}

function paintLine(
  line: VwapLineId,
  column: VwapColumn,
  reading: VwapReading,
  settings: VwapSettings,
  sides: readonly IndicatorSide[] | null
): IndicatorLine[] {
  const drawn: IndicatorLine[] = []
  for (const run of runsOf(column, line === "rolling" ? Infinity : settings.past)) {
    const point = (index: number) => ({
      time: reading.times[index],
      price: column.value[index],
    })
    const look = {
      color: settings.lines[line].color,
      width: WIDTHS[settings.thickness],
      dashed: settings.dashed,
      opacity: line === "rolling" ? 1 : fadeOf(settings, run.age),
    }
    // The line changes color where price changed sides, joined end to end.
    let from = run.from
    while (from <= run.to) {
      let to = from
      while (to < run.to && (!sides || sides[to + 1] === sides[from])) to += 1
      const points = []
      if (from > run.from) points.push(point(from - 1))
      for (let index = from; index <= to; index += 1) points.push(point(index))
      // A line that is one candle old still needs a stroke for its tag.
      if (points.length === 1) {
        points.push({
          time: points[0].time + reading.barMs / 2,
          price: points[0].price,
        })
      }
      const newest = run.age === 0 && to === run.to
      drawn.push({
        id: `vwap-${line}-${run.startedAt}-${reading.times[from]}`,
        points,
        ...look,
        ...(sides ? { side: sides[from] } : {}),
        ...(settings.tags && newest && !drawn.some((one) => one.tag)
          ? { tag: (column.plain[to] ? AVERAGE_NAMES : LINE_NAMES)[line] }
          : {}),
      })
      from = to + 1
    }
  }
  return drawn
}

function paintBands(
  column: VwapColumn,
  reading: VwapReading,
  settings: VwapSettings
): { lines: IndicatorLine[]; tints: IndicatorTint[] } {
  const { bands } = settings
  const { color } = settings.lines[bands.line]
  const lines: IndicatorLine[] = []
  const tints: IndicatorTint[] = []
  const past = bands.line === "rolling" ? Infinity : settings.past
  const awayAt = (index: number, size: number) =>
    bands.percent
      ? (column.value[index] * size) / 100
      : column.spread[index] * size

  for (const run of runsOf(column, past)) {
    if (column.plain[run.to]) continue
    const opacity =
      bands.line === "rolling" ? 1 : fadeOf(settings, run.age)
    const at = (index: number, size: number) => ({
      time: reading.times[index],
      price: column.value[index] + awayAt(index, size),
    })
    const indexes = Array.from(
      { length: run.to - run.from + 1 },
      (_, offset) => run.from + offset
    )
    for (const pair of ["near", "far"] as const) {
      const size = bands[pair]
      if (size === null) continue
      const id = `vwap-band-${pair}-${run.startedAt}-${reading.times[run.from]}`
      for (const sign of [1, -1]) {
        lines.push({
          id: `${id}-${sign}`,
          color,
          width: BAND_WIDTH,
          opacity: BAND_OPACITY * opacity,
          points: indexes.map((index) => at(index, sign * size)),
        })
      }
      if (!bands.shade) continue
      const tint = (name: string, inner: number, outer: number) =>
        tints.push({
          id: `${id}-${name}`,
          color,
          opacity: TINTS[pair] * opacity,
          points: indexes.map((index) => ({
            time: reading.times[index],
            high: at(index, outer).price,
            low: at(index, inner).price,
          })),
        })
      if (pair === "near" || bands.near === null) {
        tint("whole", -size, size)
      } else {
        tint("above", bands.near, size)
        tint("below", -size, -bands.near)
      }
    }
  }
  return { lines, tints }
}

/** A dot where a wick reached the line and the close went back. */
function paintDots(
  column: VwapColumn,
  reading: VwapReading,
  settings: VwapSettings,
  candles: ReadonlyMap<number, IndicatorCandle>
): IndicatorDot[] {
  const dots: IndicatorDot[] = []
  for (const run of runsOf(column, settings.past)) {
    if (column.plain[run.to]) continue
    for (let index = run.from + 1; index <= run.to; index += 1) {
      const time = reading.times[index]
      if (time + reading.barMs > reading.through) break
      const before = candles.get(reading.times[index - 1])
      const candle = candles.get(time)
      if (!before || !candle) continue
      const price = column.value[index]
      const cameFrom = Math.sign(before.close - column.value[index - 1])
      if (cameFrom > 0 && candle.low <= price && candle.close > price) {
        dots.push({ time, price, side: "up" })
      }
      if (cameFrom < 0 && candle.high >= price && candle.close < price) {
        dots.push({ time, price, side: "down" })
      }
    }
  }
  return dots
}

function vwapPaint(
  candles: IndicatorCandle[],
  params: IndicatorParams,
  context: IndicatorContext
): IndicatorPaint {
  const paint: IndicatorPaint = { lines: [], dashes: [], marks: [], boxes: [] }
  const whole = context.vwap
  if (
    !whole ||
    candles.length === 0 ||
    !TIMEFRAMES_WITH_VWAP.includes(context.interval)
  ) {
    return paint
  }
  const from = candles[0].openTime
  const reading = whole.before ? vwapReadingFrom(whole, from) : whole
  const read = readVwapSettings(params)
  const byTime = new Map(candles.map((candle) => [candle.openTime, candle]))

  // A run's chart shows the lines its arrows come from, all the way back, and
  // nothing else.
  const traded = context.trades ? vwapTradeLines(read) : null
  const settings = traded ? { ...read, past: Infinity, fade: false } : read
  const draws = (line: VwapLineId) =>
    traded
      ? traded.includes(line)
      : settings.lines[line].on &&
        vwapLineFits(settings, line, context.interval)

  const { bands } = settings
  const banded = traded ? undefined : reading.lines[bands.line]
  if (banded && vwapLineFits(settings, bands.line, context.interval)) {
    const drawn = paintBands(banded, reading, settings)
    paint.lines.push(...drawn.lines)
    paint.tints = drawn.tints
  }
  // The day line last, so it lies over the slower ones.
  for (const line of ["month", "week", "rolling", "day"] as const) {
    const column = reading.lines[line]
    if (!column || !draws(line)) continue
    const sides =
      line === "day" && settings.sideColor
        ? sidesOf(column, reading, byTime)
        : null
    paint.lines.push(...paintLine(line, column, reading, settings, sides))
    if (line === "day" && settings.dots && !traded) {
      paint.dots = paintDots(column, reading, settings, byTime)
    }
  }
  if (settings.arrows || traded) {
    paint.marks.push(
      ...vwapCrosses(
        [...(whole.before ?? []), ...candles],
        whole,
        settings.crosses
      ).filter((mark) => mark.time >= from)
    )
  }
  return paint
}

// --- The settings in the menu ------------------------------------------------

const DAY_KEYS = new Set(["dayStart", "startTime", "startZone", "stopAtClose"])
/** What an automation's step lists. */
const TRADE_KEYS = new Set([
  ...DAY_KEYS,
  "stockHours",
  "freakCap",
  "freakTimes",
  ...keysOf(ARROWS),
])

/** Which settings another one switches on. Everything else always shows. */
function showsSetting(
  key: string,
  params: IndicatorParams,
  { trades }: IndicatorContext
): boolean {
  const is = (other: string, value: string | boolean = true) =>
    params[other] === value
  const bands = is("nearBands") || is("farBands")
  const arrows = trades === true || is("arrows")
  const crosses = arrows && !is("arrowKind", "agree")
  if (trades) {
    // An automation only reads the arrows and the line they come from.
    if (!TRADE_KEYS.has(key)) return false
    if (
      DAY_KEYS.has(key) &&
      !vwapTradeLines(readVwapSettings(params)).includes("day")
    ) {
      return false
    }
  }
  switch (key) {
    case "startTime":
    case "startZone":
      return is("dayStart", "custom")
    case "stopAtClose":
      return !is("dayStart", "utc") && !is("dayStart", "custom")
    case "freakTimes":
      return is("freakCap")
    case "bandLine":
    case "bandKind":
    case "bandShade":
      return bands
    case "nearSpread":
      return is("nearBands") && is("bandKind", "spread")
    case "nearPercent":
      return is("nearBands") && is("bandKind", "percent")
    case "farSpread":
      return is("farBands") && is("bandKind", "spread")
    case "farPercent":
      return is("farBands") && is("bandKind", "percent")
    case "olderCount":
      return is("olderLevels")
    case "lineUpPercent":
      return is("lineUp")
    // An automation trades every arrow, so there is nothing to switch.
    case "arrows":
      return trades !== true
    case "arrowLine":
      return crosses
    case "agreeWeek":
      return crosses && !is("arrowLine", "week")
    case "quietCandles":
      return arrows && is("skipQuiet")
    case "skipMinutes":
      return arrows && is("skipStart")
    case "crossPercent":
      return arrows && is("byPercent")
    case "arrowKind":
    case "buyArrows":
    case "sellArrows":
    case "secondClose":
    case "skipQuiet":
    case "skipStart":
    case "byPercent":
      return arrows
    case "fade":
      return Number(params.past) > 0
  }
  return true
}

function noteUnder(
  key: string,
  params: IndicatorParams,
  { interval, trades }: IndicatorContext
): string | null {
  if (key === "startTime") {
    const picked = String(params.startTime)
    const starts = clockTimeOfMinutes(startMinuteOf(picked))
    return starts === picked
      ? null
      : `VWAP is built from 15-minute candles, so it starts at ${starts}.`
  }
  if (
    key === "arrowLine" &&
    params.arrowLine === "day" &&
    interval === "4h" &&
    (trades || params.arrows === true)
  ) {
    return "A day has only 6 candles on 4h, so arrows are rare. The week line suits 4h better."
  }
  return null
}

/** The buttons at the top of the settings. None of them touches the look. */
export const VWAP_SETUPS: {
  id: string
  label: string
  hint: string
  params: IndicatorParams
}[] = (() => {
  const plain: IndicatorParams = {
    dayLine: true,
    weekLine: false,
    monthLine: false,
    rollingLine: false,
    dayStart: "utc",
    stopAtClose: true,
    nearBands: false,
    farBands: false,
    bandShade: false,
    bandLine: "day",
    dayLevel: true,
    weekLevel: false,
    monthLevel: false,
    olderLevels: false,
    lineUp: false,
    arrowLine: "day",
  }
  return [
    {
      id: "day",
      label: "Day trading",
      hint: "The day line, both sets of bands with the shade, and yesterday's last VWAP.",
      params: { ...plain, nearBands: true, farBands: true, bandShade: true },
    },
    {
      id: "longer",
      label: "Longer trades",
      hint: "The week and month lines, and last week's and last month's VWAP. Arrows would follow the week line.",
      params: {
        ...plain,
        dayLine: false,
        weekLine: true,
        monthLine: true,
        dayLevel: false,
        weekLevel: true,
        monthLevel: true,
        arrowLine: "week",
      },
    },
    {
      id: "stocks",
      label: "Stocks",
      hint: "The day line from New York 09:30 to 16:00, the week line, near bands, and yesterday's last VWAP.",
      params: {
        ...plain,
        dayStart: "newYork",
        weekLine: true,
        nearBands: true,
      },
    },
  ]
})()

/** Why a line that is switched on isn't on the chart, one sentence each. */
export function vwapNotes(
  params: IndicatorParams,
  interval: ChartInterval,
  loaded:
    | { status: "loading" }
    | { status: "failed" }
    | { status: "ready"; candles: VwapCandles; from: number }
    | null
): string[] {
  if (!TIMEFRAMES_WITH_VWAP.includes(interval)) {
    return [`VWAP isn't drawn on ${TIMEFRAME_NAMES[interval]} candles.`]
  }
  const settings = readVwapSettings(params)
  const names = Object.fromEntries(
    LINE_OPTIONS.map(({ value, label }) => [
      value,
      value === "rolling" ? "24-hour" : label.toLowerCase(),
    ])
  ) as Record<VwapLineId, string>
  const on = VWAP_LINES.filter((line) => settings.lines[line].on)
  const notes = on
    .filter((line) => !vwapLineFits(settings, line, interval))
    .map(
      (line) =>
        `The ${names[line]} line is off on ${interval}. Change it under Timeframes.`
    )
  if (!loaded) return notes
  if (loaded.status === "loading") {
    return [...notes, "VWAP's candles are still loading."]
  }
  if (loaded.status === "failed") {
    return [...notes, "VWAP's candles could not be loaded."]
  }
  const { candles } = loaded
  if (candles.source === "recorded") {
    notes.push(
      "This coin has no recorded volume, so the lines are plain averages. They make no arrows, bands or levels."
    )
    return notes
  }
  if (candles.bars.length === 0) {
    return [...notes, "There are no 15-minute candles for this coin yet."]
  }
  for (const line of on) {
    if (line === "rolling" || !vwapLineFits(settings, line, interval)) continue
    const period = vwapPeriodAt(
      line,
      candles.through,
      settings.maths,
      candles.stock
    )
    if (period.start >= candles.loadedFrom) continue
    // Just switched on, and its older candles are still on their way.
    if (period.start < loaded.from) {
      notes.push(`The ${names[line]} line's candles are still loading.`)
      continue
    }
    const saved = candles.source === "stored"
    notes.push(
      `The ${names[line]} line can't be drawn yet: the first candle of this ${line} isn't loaded. ${saved ? "This market's candles start after it." : "This market has about 10 days of 15-minute candles."}`
    )
  }
  return notes
}

export const vwapIndicator: IndicatorModule = {
  kind: VWAP,
  label: "VWAP",
  description:
    "Draws the average price paid since the day started, where busy candles count for more.",
  fields: FIELDS,
  groups: [
    { title: "Lines", keys: keysOf(LINES) },
    { title: "Bands", keys: keysOf(BANDS) },
    { title: "Past levels", keys: keysOf(LEVELS) },
    { title: "Arrows", keys: keysOf(ARROWS) },
    { title: "Look", keys: keysOf(LOOK) },
    { title: "Timeframes", keys: keysOf(TIMEFRAMES) },
  ],
  startsOffOnSignals: true,
  shows: showsSetting,
  fieldNote: noteUnder,
  compute: vwapPaint,
  /** Read whether or not the arrows are drawn, the same as EMA's. */
  signals: (candles, params, vwap) =>
    vwap
      ? vwapCrosses(candles, vwap, readVwapSettings(params).crosses).map(
          ({ time, side }) => ({ time, side: side === "up" ? "buy" : "sell" })
        )
      : [],
  /** One whole period of the slowest line, and the candles Skip quiet reads. */
  warmupBars: (params, interval) => {
    const settings = readVwapSettings(params)
    const longest = Math.max(
      ...vwapTradeLines(settings).map((line) => LONGEST[line])
    )
    return (
      Math.ceil(longest / intervalMs(interval)) +
      (settings.crosses.quietCandles ?? 0)
    )
  },
}
