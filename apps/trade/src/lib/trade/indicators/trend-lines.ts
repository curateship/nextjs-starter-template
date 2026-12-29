import {
  CHART_INTERVALS,
  type ChartInterval,
} from "@/lib/trade/chart-interval"
import {
  readIndicatorParams,
  type IndicatorField,
  type IndicatorModule,
  type IndicatorParams,
} from "@/lib/trade/indicators/contract"
import { DEFAULT_DRAWING_VOLUME_MULTIPLE } from "@/lib/trade/drawings"
import type { TrendLineWalkRules } from "@/lib/trade/trend-line-walk"
import type { TrendLineRules, TrendLineSide } from "@/lib/trade/trend-lines"

/**
 * Trend lines: a line over the highs and a line under the lows, drawn by code.
 *
 * This file is the menu row and its settings. It draws nothing itself, because
 * these lines are saved on the server and painted by `trend-line-layer.tsx`.
 * That also keeps them off backtest charts. It has no `signals`, so it is not
 * offered in automations: the break rule lost money in every test.
 */

export const TREND_LINES = "trendLines"

/**
 * The menu's colors, close to the red and teal the chart uses. A color left at
 * its starting value is drawn in the chart's own, which suits dark mode too.
 */
const COLORS: Record<TrendLineSide, string> = {
  top: "#dc2626",
  bottom: "#0d9488",
}

/** How many candles each side of a turn, for the recent and bigger pair. */
const TURNS: Record<string, { recent: number; bigger: number }> = {
  small: { recent: 2, bigger: 10 },
  normal: { recent: 4, bigger: 10 },
  big: { recent: 8, bigger: 20 },
}

/** How far from price a line may be, in usual candles, before it is weak. */
const WEAK_DISTANCE = { recent: 5, bigger: 8 }
/** How far a line may be when it fills a side with nothing nearer. */
const FARTHEST = 8

export const TIMEFRAME_NAMES: Record<ChartInterval, string> = {
  "1m": "1 minute",
  "5m": "5 minutes",
  "15m": "15 minutes",
  "1h": "1 hour",
  "4h": "4 hours",
  "1d": "1 day",
  "1w": "1 week",
  "1M": "1 month",
}
const STARTS_ON: readonly ChartInterval[] = ["1h", "4h", "1d"]

/** The timeframes that send alerts, the same ones a drawn line can use. */
const ALERT_TIMEFRAMES = ["15m", "1h", "4h", "1d"] as const
export type TrendLineAlertInterval = (typeof ALERT_TIMEFRAMES)[number]

export function trendLinesAlertOn(
  interval: ChartInterval
): interval is TrendLineAlertInterval {
  return (ALERT_TIMEFRAMES as readonly string[]).includes(interval)
}

const timeframeKey = (interval: ChartInterval) => `on${interval}`

const LINES: IndicatorField[] = [
  {
    key: "bigger",
    label: "Bigger-picture pair",
    hint: "A second pair of lines, drawn from many more candles.",
    kind: "switch",
    fallback: false,
  },
  {
    key: "recentBack",
    label: "How far back, recent",
    hint: "How many candles the recent pair is drawn from.",
    kind: "number",
    min: 50,
    max: 300,
    fallback: 150,
  },
  {
    key: "biggerBack",
    label: "How far back, bigger picture",
    hint: "How many candles the bigger-picture pair is drawn from.",
    kind: "number",
    min: 300,
    max: 1_000,
    fallback: 500,
  },
  {
    key: "turn",
    label: "How big a turn",
    hint: "How far a high or low has to stand out before a line can use it. Price must also have left it with a strong candle on strong volume.",
    kind: "choice",
    options: [
      { value: "small", label: "Small" },
      { value: "normal", label: "Normal" },
      { value: "big", label: "Big" },
    ],
    fallback: "normal",
  },
  {
    key: "through",
    label: "Lines through",
    hint: "Run the lines through the wick tips or through the closes.",
    kind: "choice",
    options: [
      { value: "wicks", label: "Wicks" },
      { value: "closes", label: "Closes" },
    ],
    fallback: "wicks",
  },
  {
    key: "ignoreCrashWicks",
    label: "Ignore crash wicks",
    hint: "Read a wick over 3 usual candles long as if it ended at the body.",
    kind: "switch",
    fallback: true,
  },
  {
    key: "fewestTouches",
    label: "Fewest touches",
    hint: "A line price touched fewer times than this is left out.",
    kind: "number",
    min: 2,
    max: 5,
    fallback: 2,
  },
  {
    key: "show",
    label: "Show",
    hint: "Which way a line has to slope. The others get no alert.",
    kind: "choice",
    options: [
      { value: "both", label: "Both" },
      { value: "rising", label: "Rising" },
      { value: "falling", label: "Falling" },
    ],
    fallback: "both",
  },
  {
    key: "most",
    label: "Most lines on the chart",
    hint: "The best lines stay. The others get no alert.",
    kind: "number",
    min: 1,
    max: 4,
    fallback: 4,
  },
  {
    key: "skipMine",
    label: "Skip lines I already drew",
    hint: "Hide a line when you have drawn the same one yourself.",
    kind: "switch",
    fallback: true,
  },
  {
    key: "replaceAfter",
    label: "Replace after",
    hint: "How many candles a line stays before a new one.",
    kind: "number",
    min: 10,
    max: 300,
    fallback: 60,
  },
]

const TIMEFRAMES: IndicatorField[] = CHART_INTERVALS.map((interval) => ({
  key: timeframeKey(interval),
  label: TIMEFRAME_NAMES[interval],
  hint: trendLinesAlertOn(interval)
    ? `Draw lines on the ${interval} chart.`
    : `Draw lines on the ${interval} chart. This timeframe sends no alerts.`,
  kind: "switch",
  fallback: STARTS_ON.includes(interval),
}))

const LOOK: IndicatorField[] = [
  {
    key: "topColor",
    label: "Top color",
    hint: "The color of the lines over price.",
    kind: "color",
    fallback: COLORS.top,
  },
  {
    key: "bottomColor",
    label: "Bottom color",
    hint: "The color of the lines under price.",
    kind: "color",
    fallback: COLORS.bottom,
  },
  {
    key: "thickness",
    label: "Thickness",
    hint: "The bigger-picture lines are always one step thicker.",
    kind: "choice",
    options: [
      { value: "thin", label: "Thin" },
      { value: "normal", label: "Normal" },
      { value: "thick", label: "Thick" },
    ],
    fallback: "thin",
  },
  {
    key: "style",
    label: "Style",
    hint: "The part past the newest candle is always dashed.",
    kind: "choice",
    options: [
      { value: "solid", label: "Solid" },
      { value: "dashed", label: "Dashed" },
    ],
    fallback: "solid",
  },
  {
    key: "shade",
    label: "Shade between the lines",
    hint: "A light tint between the recent top and bottom line.",
    kind: "switch",
    fallback: true,
  },
  {
    key: "dots",
    label: "Dots where price touched",
    hint: "A small dot at every high or low that touched the line.",
    kind: "switch",
    fallback: true,
  },
]

const ALERTS: IndicatorField[] = [
  {
    key: "breakAlert",
    label: "Line breaks",
    hint: "An alert with sound when a candle closes past a line. After one above a top line, no second until one closes below a bottom line.",
    kind: "switch",
    fallback: true,
  },
  {
    key: "breakBuffer",
    label: "Break buffer",
    hint: "How far past the line the close has to be for an alert.",
    kind: "choice",
    options: ["0", "0.25", "0.5", "1", "2"].map((value) => ({
      value,
      label: `${value}%`,
    })),
    fallback: "0",
  },
  {
    key: "retest",
    label: "Wait for the retest",
    hint: "The alert waits until price comes back to the broken line, up to 30 candles later.",
    kind: "switch",
    fallback: false,
  },
  {
    key: "squeeze",
    label: "Squeeze",
    hint: "An alert with sound before the top and bottom line meet.",
    kind: "switch",
    fallback: true,
  },
  {
    key: "squeezeCandles",
    label: "Candles before the squeeze",
    hint: "How many candles before the lines meet the squeeze alert comes.",
    kind: "number",
    min: 2,
    max: 50,
    fallback: 10,
  },
  {
    key: "newLines",
    label: "New lines",
    hint: "A notice in the bell, with no sound, when a new line is drawn.",
    kind: "switch",
    fallback: true,
  },
  {
    key: "favoritesOnly",
    label: "Favorites only",
    hint: "Alerts come from Fav and the folders picked below. Off also covers coins you opened in the last 7 days.",
    kind: "switch",
    fallback: true,
  },
]

const BY_HAND: IndicatorField[] = [
  {
    key: "snap",
    label: "Snap to the code's points",
    hint: "Your Trendline tool snaps to the highs and lows the code found.",
    kind: "switch",
    fallback: true,
  },
]

const FIELDS = [...LINES, ...TIMEFRAMES, ...LOOK, ...ALERTS, ...BY_HAND]
const keysOf = (fields: IndicatorField[]) => fields.map((field) => field.key)

/** The settings as the rest of the app reads them. */
export type TrendLineSettings = {
  walk: TrendLineWalkRules
  /** The timeframes that are switched on. */
  intervals: ChartInterval[]
  skipMine: boolean
  /** Null means the chart's own red and teal. */
  colors: Record<TrendLineSide, string | null>
  /** 0 is thin, 1 normal and 2 thick. */
  thickness: number
  dashed: boolean
  shade: boolean
  dots: boolean
  breakAlert: boolean
  retest: boolean
  squeeze: boolean
  squeezeCandles: number
  newLines: boolean
  favoritesOnly: boolean
  snap: boolean
}

export function readTrendLineSettings(params: unknown): TrendLineSettings {
  const read = readIndicatorParams(FIELDS, params)
  const isOn = (key: string) => read[key] === true
  const count = (key: string) => Number(read[key])
  const turns = TURNS[String(read.turn)]
  const rulesFor = (pair: "recent" | "bigger"): TrendLineRules => ({
    lookback: count(`${pair}Back`),
    turn: turns[pair],
    through: read.through === "closes" ? "closes" : "wicks",
    ignoreCrashWicks: isOn("ignoreCrashWicks"),
    strongVolume: DEFAULT_DRAWING_VOLUME_MULTIPLE,
    fewestTouches: count("fewestTouches"),
    weakDistance: WEAK_DISTANCE[pair],
    farthest: FARTHEST,
  })
  const colorOf = (side: TrendLineSide) => {
    const picked = String(read[`${side}Color`])
    return picked === COLORS[side] ? null : picked
  }
  return {
    walk: {
      pairs: {
        recent: rulesFor("recent"),
        bigger: isOn("bigger") ? rulesFor("bigger") : null,
      },
      show:
        read.show === "rising" || read.show === "falling" ? read.show : "both",
      most: count("most"),
      replaceAfter: count("replaceAfter"),
      breakBuffer: Number(read.breakBuffer),
    },
    intervals: CHART_INTERVALS.filter((one) => isOn(timeframeKey(one))),
    skipMine: isOn("skipMine"),
    colors: { top: colorOf("top"), bottom: colorOf("bottom") },
    thickness: ["thin", "normal", "thick"].indexOf(String(read.thickness)),
    dashed: read.style === "dashed",
    shade: isOn("shade"),
    dots: isOn("dots"),
    breakAlert: isOn("breakAlert"),
    retest: isOn("retest"),
    squeeze: isOn("squeeze"),
    squeezeCandles: count("squeezeCandles"),
    newLines: isOn("newLines"),
    favoritesOnly: isOn("favoritesOnly"),
    snap: isOn("snap"),
  }
}

export const trendLinesIndicator: IndicatorModule = {
  kind: TREND_LINES,
  label: "Trend lines",
  description:
    "Draws a line over the highs and a line under the lows. Only strong lines are shown, the ones nearest the price first.",
  fields: FIELDS,
  groups: [
    { title: "Lines", keys: keysOf(LINES) },
    { title: "Timeframes", keys: keysOf(TIMEFRAMES) },
    { title: "Look", keys: keysOf(LOOK) },
    { title: "Alerts", keys: keysOf(ALERTS) },
    { title: "Drawing by hand", keys: keysOf(BY_HAND) },
  ],
  compute: () => ({ lines: [], dashes: [], marks: [], boxes: [] }),
}

/** Said at the top of the settings, where somebody missing lines looks. */
export function trendLinesOffNote(
  params: IndicatorParams,
  interval: ChartInterval
): string | null {
  return params[timeframeKey(interval)] === true
    ? null
    : `Trend lines are off on ${interval}.`
}
