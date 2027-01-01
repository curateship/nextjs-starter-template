import type { PeriodFigures } from "@/lib/copy-trade/day-totals"
import type { TraderRules } from "@/lib/copy-trade/rules"

/**
 * How a wallet trades, in three grey chips worked out from its last 90 days,
 * and a fourth for one that trades stocks. Every trade counts, however small.
 * The labels are fixed and the numbers behind them are in Copy trade's
 * left ⋮, so a filter saved by label keeps working when a number moves.
 */
const STYLE_LABELS = {
  minutes: "Holds for minutes",
  hours: "Holds for hours",
  days: "Holds for days",
  long: "Mostly long",
  short: "Mostly short",
  both: "Both ways",
  "one-coin": "1 coin",
  "few-coins": "A few coins",
  "many-coins": "Many coins",
  stocks: "Trades stocks",
} as const

export type StyleKey = keyof typeof STYLE_LABELS
export const STYLE_KEYS = Object.keys(STYLE_LABELS) as [StyleKey, ...StyleKey[]]

export function isStyleKey(value: string): value is StyleKey {
  return Object.hasOwn(STYLE_LABELS, value)
}

/** The words on the chip. The middle coin label carries its own number. */
export function styleLabel(key: StyleKey, rules: TraderRules): string {
  return key === "few-coins" ? `2 to ${rules.fewCoins} coins` : STYLE_LABELS[key]
}

/** Hold time, side and coins, in that order, then stocks. None with no trades to read. */
export function styleKeys(
  figures: PeriodFigures,
  rules: TraderRules
): StyleKey[] {
  const { everyTrade } = figures
  if (everyTrade === 0 || figures.typicalMinutes === null) return []
  const hours = figures.typicalMinutes / 60
  const hold: StyleKey =
    hours < rules.minutesUnderHours
      ? "minutes"
      : hours <= rules.daysOverHours
        ? "hours"
        : "days"
  const longPer100 = (figures.long / everyTrade) * 100
  const side: StyleKey =
    longPer100 >= rules.oneSidePer100
      ? "long"
      : 100 - longPer100 >= rules.oneSidePer100
        ? "short"
        : "both"
  const coins: StyleKey =
    figures.coinCount === 1
      ? "one-coin"
      : figures.coinCount <= rules.fewCoins
        ? "few-coins"
        : "many-coins"
  const stocks = ((figures.stockTrades ?? 0) / everyTrade) * 100 >= rules.stocksPer100
  return [hold, side, coins, ...(stocks ? (["stocks"] as const) : [])]
}
