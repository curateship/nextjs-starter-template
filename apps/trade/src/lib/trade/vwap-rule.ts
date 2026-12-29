import { z } from "zod"

import { formatPrice } from "@/lib/trade/format"
import {
  vwapLoadFrom,
  type VwapSettings,
} from "@/lib/trade/indicators/vwap"
import {
  VWAP_LINES,
  vwapAt,
  vwapPeriodAt,
  type VwapCandles,
  type VwapLineId,
  type VwapTracks,
} from "@/lib/trade/vwap"

/**
 * The VWAP condition of a trading rule: its shape, its words and its answer.
 *
 * It reads the same line the chart draws, with the chart's own VWAP settings,
 * even while VWAP is switched off there.
 */

export const VWAP_CHECKS = [
  "above",
  "under",
  "within",
  "nearBands",
  "farBands",
  "rising",
  "falling",
] as const
export type VwapCheck = (typeof VWAP_CHECKS)[number]

export const vwapCardSchema = z.object({
  type: z.literal("vwap"),
  line: z.enum(VWAP_LINES),
  check: z.enum(VWAP_CHECKS),
  /** Read by "within" alone, and kept while another check is picked. */
  percent: z.number().min(0.01).max(50),
})
export type VwapCard = z.infer<typeof vwapCardSchema>

export const VWAP_RULE_LINES: Record<VwapLineId, string> = {
  day: "the day's VWAP",
  week: "the week's VWAP",
  month: "the month's VWAP",
  rolling: "the 24-hour VWAP",
}

const HOUR_MS = 3_600_000
/** How far back "rising" looks. The slow lines need longer to say anything. */
const RISING_HOURS: Record<VwapLineId, number> = {
  day: 4,
  rolling: 4,
  week: 24,
  month: 24,
}
/** Candles this old are late, and a rule doesn't trust them. */
const LATE_MS = 40 * 60_000

export type VwapFacts =
  | { status: "loading" }
  | { status: "failed" }
  | {
      status: "ready"
      settings: VwapSettings
      candles: VwapCandles
      tracks: VwapTracks
    }

/** "Price is above the day's VWAP". */
export function describeVwapCard({ line, check, percent }: VwapCard): string {
  const vwap = VWAP_RULE_LINES[line]
  switch (check) {
    case "above":
    case "under":
      return `Price is ${check} ${vwap}`
    case "within":
      return `Price is within ${percent}% of ${vwap}`
    case "nearBands":
      return `Price is inside the near bands of ${vwap}`
    case "farBands":
      return `Price is inside the far bands of ${vwap}`
    case "rising":
      return `${vwap[0].toUpperCase()}${vwap.slice(1)} is higher than ${RISING_HOURS[line]} hours ago`
    case "falling":
      return `${vwap[0].toUpperCase()}${vwap.slice(1)} is lower than ${RISING_HOURS[line]} hours ago`
  }
}

/** The lines the conditions read, and how far back their candles start. */
export function vwapRuleFrom(
  settings: VwapSettings,
  lines: readonly VwapLineId[],
  now: number
): number {
  return vwapLoadFrom(settings, lines, now - RISING_HOURS.rolling * HOUR_MS)
}

type Answer = { state: "yes" | "no" | "unknown"; now: string }

/** Why the line has no value right now, in one sentence. */
function missingWords(
  line: VwapLineId,
  facts: Extract<VwapFacts, { status: "ready" }>,
  now: number
): string {
  const { candles, settings, tracks } = facts
  if (candles.source === "recorded" || tracks[line]?.plain.at(-1)) {
    return "This coin has no recorded volume, so it has no VWAP."
  }
  if (line === "rolling") {
    return "The last 24 hours of candles aren't all there."
  }
  const period = vwapPeriodAt(line, now, settings.maths, candles.stock)
  if (!period.counts || now >= period.end) {
    return "The market is shut, so there is no VWAP right now."
  }
  if (candles.through <= period.start) {
    return `The ${line} just started again, and its first candle hasn't closed.`
  }
  return `The start of this ${line} isn't loaded for this market.`
}

export function judgeVwap(
  card: VwapCard,
  facts: VwapFacts | undefined,
  price: number | null,
  now: number
): Answer {
  const unknown = (words: string): Answer => ({ state: "unknown", now: words })
  if (!facts || facts.status === "loading") {
    return unknown("The VWAP candles are still loading.")
  }
  if (facts.status === "failed") {
    return unknown("The VWAP candles could not be loaded.")
  }
  if (now - facts.candles.through > LATE_MS) {
    return unknown("The VWAP candles are late.")
  }
  const track = facts.tracks[card.line]
  const at = track ? vwapAt(track, now) : null
  if (!track || !at) return unknown(missingWords(card.line, facts, now))
  const vwap = formatPrice(at.value)

  if (card.check === "rising" || card.check === "falling") {
    const hours = RISING_HOURS[card.line]
    const before = vwapAt(track, now - hours * HOUR_MS)
    if (!before || before.startedAt !== at.startedAt) {
      return unknown(
        card.line === "rolling"
          ? `There is no line from ${hours} hours ago to compare with.`
          : `The ${card.line} started again less than ${hours} hours ago.`
      )
    }
    const percent = ((at.value - before.value) / before.value) * 100
    const holds = card.check === "rising" ? percent > 0 : percent < 0
    return {
      state: holds ? "yes" : "no",
      now:
        percent === 0
          ? `It is where it was ${hours} hours ago.`
          : `It is ${Math.abs(percent).toFixed(2)}% ${percent > 0 ? "higher" : "lower"} than ${hours} hours ago.`,
    }
  }

  if (price === null) return unknown("The chart has no price yet.")
  const percent = ((price - at.value) / at.value) * 100
  const side = percent > 0 ? "above" : percent < 0 ? "under" : "on"
  const where =
    side === "on"
      ? `${formatPrice(price)} sits on VWAP at ${vwap}.`
      : `${formatPrice(price)} is ${Math.abs(percent).toFixed(2)}% ${side} VWAP at ${vwap}.`
  if (card.check === "above" || card.check === "under") {
    return { state: side === card.check ? "yes" : "no", now: where }
  }
  if (card.check === "within") {
    return {
      state: Math.abs(percent) <= card.percent ? "yes" : "no",
      now: where,
    }
  }
  const { bands } = facts.settings
  const size = bands.sizes[card.check === "nearBands" ? "near" : "far"]
  const reach = bands.percent ? (at.value * size) / 100 : at.spread * size
  return {
    state: Math.abs(price - at.value) <= reach ? "yes" : "no",
    now: `${where} The bands are at ${formatPrice(at.value - reach)} and ${formatPrice(at.value + reach)}.`,
  }
}
