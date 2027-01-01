import { COPY_BUDGET_MAX, type CopyDefaults } from "@/lib/copy-trade/copy-defaults"
import type { TraderRules } from "@/lib/copy-trade/rules"
import {
  COPY_DOLLARS_MAX,
  COPY_DOLLARS_MIN,
  COPY_PRICE_ALLOWANCE_MAX,
  copySettingsProblem,
} from "@/lib/trade/copy/copy-rules"

/** One number in Settings, Copy trade: what it is called, and what it may be. */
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
  /** What the box shows for each 1 saved: 100 for a share written in every $100. */
  shownPer?: number
}

/** The limits are the ones `traderRulesSchema` holds the saved row to. */
export const LIST_SETTINGS: NumberSetting<keyof TraderRules>[] = [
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
    hint: "How many a wallet needs over its whole record before it is ranked.",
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
    hint: "So nobody is ranked for 30 days on two lucky trades.",
    min: 1,
    max: 10_000,
    whole: true,
  },
  {
    key: "tableShows",
    label: "Traders in the table",
    hint: "The highest win rates, up to this many. The ones in it are read again every night.",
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
]

export const NEW_COPY_SETTINGS: NumberSetting<keyof CopyDefaults>[] = [
  {
    key: "dollarsPerTrade",
    label: "Dollars per trade",
    hint: "Each time the trader opens or adds, this much goes into yours.",
    min: COPY_DOLLARS_MIN,
    max: COPY_DOLLARS_MAX,
  },
  {
    key: "maxOpenUsd",
    label: "Most in copied positions at once",
    hint: "For one copy. A trade that would go past it is skipped.",
    min: COPY_DOLLARS_MIN,
    max: COPY_DOLLARS_MAX * 10,
  },
  {
    key: "maxLeverage",
    label: "Top leverage",
    hint: "A trade the trader makes with more leverage is skipped.",
    min: 1,
    max: 100,
  },
  {
    key: "priceAllowance",
    label: "How far the price may move, in every $100",
    hint: "Past this, worse than the trader's price, a copy is skipped.",
    min: 0.0001,
    max: COPY_PRICE_ALLOWANCE_MAX,
    shownPer: 100,
  },
  {
    key: "lossLimitUsd",
    label: "Pause after losing, in dollars",
    hint: "Copying pauses once a copy has lost this much. A pause closes nothing.",
    min: 1,
    max: COPY_BUDGET_MAX,
    optional: true,
    placeholder: "No limit",
  },
  {
    key: "budgetUsd",
    label: "Most money in all copies at once",
    hint: "For every copy together. Practice copies and real ones are counted apart.",
    min: COPY_DOLLARS_MIN,
    max: COPY_BUDGET_MAX,
    optional: true,
    placeholder: "No limit",
  },
]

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

/** A new copy has to be able to make at least one trade. */
export function newCopyProblem(defaults: CopyDefaults): string | null {
  return copySettingsProblem({ walletId: "any", coins: null, ...defaults })?.message ?? null
}
