import type { NetworkId, ProtocolId } from "@/lib/protocols/contracts"
import type { ChartInterval } from "@/lib/trade/chart-interval"
import type { Drawing } from "@/lib/trade/drawings"
import { formatAway } from "@/lib/trade/format"
import {
  shownTrendLines,
  trendLineTrackRecord,
  type ShownTrendLine,
  type TrendLinePairId,
  type TrendLineState,
  type TrendLineWalkRules,
} from "@/lib/trade/trend-line-walk"
import {
  isSameTrendLine,
  trendLinePrice,
  type DrawnTrendLine,
  type TrendLineSide,
} from "@/lib/trade/trend-lines"

/** What the server hands the chart and the settings window. */

/** Thrown when the clicked line was replaced in the meantime. */
export const TREND_LINE_GONE = "TREND_LINE_GONE"

export type ChartTrendLine = ShownTrendLine & {
  /** The person's own drawing this side was kept as. */
  keptAs: string | null
  /** Whether Swap has another line to offer. */
  canSwap: boolean
}

export type ChartTrendLines = {
  /** The newest closed candle, and the usual candle there. */
  through: number
  size: number
  lines: ChartTrendLine[]
  record: { count: number; keptGoing: number }
}

/** Which line was clicked, by its points, so a newer line is never changed. */
export type TrendLineRef = {
  pair: TrendLinePairId
  side: TrendLineSide
  key: string
}

export type TrendLineFolder = {
  id: string
  name: string
  protocol: ProtocolId
  network: NetworkId
  coins: number
}

export type TrendLineAlertCoins = {
  /** Every folder but Fav, which always sends alerts. */
  folders: TrendLineFolder[]
  picked: string[]
  /** How many coins are watched, and how many there are without the limit. */
  watching: number
  wanted: number
  /** Why this chart is missing lines or sends its alerts late, when it does. */
  notes: string[]
}

export function chartTrendLines(
  state: TrendLineState,
  rules: TrendLineWalkRules,
  size: number,
  canSwap: (pair: TrendLinePairId, side: TrendLineSide) => boolean
): ChartTrendLines | null {
  if (state.through === null) return null
  return {
    through: state.through,
    size,
    lines: shownTrendLines(state, rules).map((one) => ({
      ...one,
      keptAs: state.pairs[one.pair]?.kept[one.side] ?? null,
      canSwap: canSwap(one.pair, one.side),
    })),
    record: trendLineTrackRecord(state.breaks),
  }
}

/** The person's own drawing that sits where this line is, if there is one. */
export function ownSameLine(
  line: Pick<DrawnTrendLine, "from" | "to">,
  drawings: readonly Drawing[],
  { through, size }: Pick<ChartTrendLines, "through" | "size">
): Drawing | null {
  return (
    drawings.find((one) => isSameTrendLine(line, one.shape, through, size)) ??
    null
  )
}

/**
 * Where the code leaves a line to the person: they drew the same one and Skip
 * lines I already drew is on, or they kept this side. A kept line keeps the
 * side however far it is dragged, until it is deleted.
 */
export function leftToThePerson(
  one: Pick<ChartTrendLine, "line" | "keptAs">,
  drawings: readonly Drawing[],
  at: Pick<ChartTrendLines, "through" | "size">,
  skipMine: boolean
): boolean {
  if (one.keptAs && drawings.some((own) => own.id === one.keptAs)) return true
  return skipMine && ownSameLine(one.line, drawings, at) !== null
}

/** "Top line, 1h, recent" */
export function trendLineName(
  { pair, side }: Pick<ShownTrendLine, "pair" | "side">,
  interval: ChartInterval
): string {
  return `${side === "top" ? "Top" : "Bottom"} line, ${interval}, ${pair === "recent" ? "recent" : "bigger picture"}`
}

/** How far the line is from price right now: "1.20% above price". */
export function trendLineAwayWords(
  line: Pick<DrawnTrendLine, "from" | "to">,
  price: number,
  now: number
): string {
  const away = (trendLinePrice(line, now) - price) / price
  return `${formatAway(Math.abs(away))} ${away < 0 ? "below" : "above"} price`
}

/** How often the breaks on one chart kept going, such as "BTC 1h". */
export function trendLineRecordWords(
  { count, keptGoing }: ChartTrendLines["record"],
  where: string
): string {
  if (count === 0) return `No finished breaks on ${where} to count yet.`
  return `Last ${count} ${count === 1 ? "break" : "breaks"} on ${where}: ${keptGoing} moved as far as the gap between the lines before coming back.`
}
