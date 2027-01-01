import { COPY_BUDGET_MAX } from "@/lib/copy-trade/rule-sets"
import { TRADE_SIZE_STEPS, type TraderRules } from "@/lib/copy-trade/rules"
import { COPY_DOLLARS_MIN } from "@/lib/trade/copy/copy-rules"

/** One number in Copy trade's left ⋮: what it is called, and what it may be. */
export type NumberSetting<Key extends string> = {
  key: Key
  label: string
  hint: string
  min: number
  max: number
  whole?: boolean
  /** May be left empty, which is no limit. */
  optional?: boolean
  placeholder?: string
  /** The only numbers it may be. It is then picked from a list in place of typed. */
  options?: readonly number[]
  /** What the box shows for each 1 saved: 100 for a share written in every $100. */
  shownPer?: number
}

/** The limits are the ones `traderRulesSchema` holds the saved row to. */
export const LIST_SETTINGS: NumberSetting<keyof TraderRules>[] = [
  {
    key: "smallestTradeUsd",
    label: "Smallest trade that counts",
    hint: "By the most dollars a trade held. A smaller one still counts in Made, fees and Months. It leaves the win rate, the number of trades, the averages and the Rating.",
    min: TRADE_SIZE_STEPS[0],
    max: TRADE_SIZE_STEPS[TRADE_SIZE_STEPS.length - 1],
    options: TRADE_SIZE_STEPS,
  },
  {
    key: "smallestAccountUsd",
    label: "Smallest account, in dollars",
    hint: "Trade reads no wallet that holds less.",
    min: 0,
    max: 1e9,
  },
  {
    key: "tradesNeeded",
    label: "Finished trades",
    hint: "How many a wallet needs over its whole record before it is ranked. Only trades that count.",
    min: 1,
    max: 10_000,
    whole: true,
  },
  {
    key: "daysOldNeeded",
    label: "Days old",
    hint: "Counted from the wallet's first day on Hyperliquid.",
    min: 0,
    max: 3_650,
    whole: true,
  },
  {
    key: "periodTradesNeeded",
    label: "Trades in the period picked",
    hint: "So nobody is ranked for 30 days on two lucky trades. Only trades that count.",
    min: 1,
    max: 10_000,
    whole: true,
  },
  {
    key: "tableShows",
    label: "Traders in the table",
    hint: "The best Ratings, up to this many. The ones in it are read again every night.",
    min: 10,
    max: 1_000,
    whole: true,
  },
]

export const STYLE_SETTINGS: NumberSetting<keyof TraderRules>[] = [
  {
    key: "minutesUnderHours",
    label: "Holds for minutes, under this many hours",
    hint: "Half of the trader's trades were shorter than this.",
    min: 0.1,
    max: 24,
  },
  {
    key: "daysOverHours",
    label: "Holds for days, over this many hours",
    hint: "Half of the trader's trades were longer than this.",
    min: 1,
    max: 720,
  },
  {
    key: "oneSidePer100",
    label: "Mostly long or short, trades of 100",
    hint: "How many of 100 trades have to be on one side.",
    min: 51,
    max: 100,
    whole: true,
  },
  {
    key: "fewCoins",
    label: "A few coins, up to",
    hint: "Past this many the label is Many coins. One coin has a label of its own.",
    min: 2,
    max: 100,
    whole: true,
  },
  {
    key: "stocksPer100",
    label: "Trades stocks, trades of 100",
    hint: "How many of 100 trades have to be on a stock or a stock index.",
    min: 1,
    max: 100,
    whole: true,
  },
]

const weight = (key: keyof TraderRules, label: string, hint: string): NumberSetting<keyof TraderRules> => ({
  key,
  label,
  hint,
  min: 0,
  max: 100,
  whole: true,
})

/** The four weights, then where three of them give all their points. */
export const RATING_SETTINGS: NumberSetting<keyof TraderRules>[] = [
  weight("ratingWinRate", "Win rate, points", "Times the share of trades won. 70 of 100 gives 28 of 40 points."),
  weight("ratingTrades", "Trades, points", "More trades give more points, up to the number of trades below."),
  weight(
    "ratingWinLoss",
    "Win against loss, points",
    "The average win divided by the average loss. A trader with no losing trade gets half."
  ),
  weight("ratingAge", "Account age, points", "An older account gives more points, up to the days below."),
  {
    key: "fullMarksTrades",
    label: "All points for trades, at",
    hint: "Trades finished in the period picked. At 1,000, a trader with 500 gets half.",
    min: 1,
    max: 100_000,
    whole: true,
  },
  {
    key: "fullMarksWinLoss",
    label: "All points for win against loss, at",
    hint: "How many times the average loss the average win has to be.",
    min: 0.1,
    max: 100,
  },
  {
    key: "fullMarksDays",
    label: "All points for account age, at",
    hint: "Days since the wallet's first day on Hyperliquid.",
    min: 1,
    max: 3_650,
    whole: true,
  },
]

export const BUDGET_SETTING: NumberSetting<"budgetUsd"> = {
  key: "budgetUsd",
  label: "Most money in all copies",
  hint: "At once, for every copy together. A trade that would go past it is skipped. Practice copies and real ones are counted apart.",
  min: COPY_DOLLARS_MIN,
  max: COPY_BUDGET_MAX,
  optional: true,
  placeholder: "No limit",
}

const plain = (value: number) => String(Number(value.toFixed(4)))

/** A saved number as its box shows it. */
export function shownNumber(setting: NumberSetting<string>, value: number | null): string {
  return value === null ? "" : plain(value * (setting.shownPer ?? 1))
}

/** What was typed, as it is saved, or the sentence that says what it may be. */
export function readNumber(
  setting: NumberSetting<string>,
  typed: string
): { value: number | null } | { problem: string } {
  const per = setting.shownPer ?? 1
  const digits = typed.replace(/[$,\s]/g, "")
  if (digits === "" && setting.optional) return { value: null }
  const value = digits === "" ? Number.NaN : Number(digits) / per
  const wrong =
    !Number.isFinite(value) ||
    value < setting.min ||
    value > setting.max ||
    (setting.whole === true && !Number.isInteger(value))
  if (!wrong) return { value }
  const range = `${(setting.min * per).toLocaleString("en-US")} to ${(setting.max * per).toLocaleString("en-US")}`
  return {
    problem: `${setting.whole ? "A whole number" : "A number"} from ${range}${setting.optional ? ", or nothing" : ""}.`,
  }
}
