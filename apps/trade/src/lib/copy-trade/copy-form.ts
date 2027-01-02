import type { CopyWallet } from "@/lib/copy-trade/copies"
import { COPY_RULES, type CopyRules } from "@/lib/copy-trade/rule-sets"
import {
  COPY_DOLLARS_MAX,
  COPY_DOLLARS_MIN,
  copySettingsProblem,
  type CopyAdds,
  type CopyPartSales,
  type CopySettings,
  type CopySide,
} from "@/lib/trade/copy/copy-rules"

/** Every coin, only the ones listed, or all but those. */
export const COIN_CHOICES = ["every", "only", "not"] as const
export type CoinChoice = (typeof COIN_CHOICES)[number]
export const COIN_CHOICE_LABELS: Record<CoinChoice, string> = {
  every: "Every coin",
  only: "Only these coins",
  not: "All but these coins",
}

/** What one buy is counted in. */
export const SIZE_CHOICES = ["dollars", "percent"] as const
export type SizeChoice = (typeof SIZE_CHOICES)[number]
export const SIZE_CHOICE_LABELS: Record<SizeChoice, string> = {
  dollars: "Dollars",
  percent: "Percent of the wallet",
}

/** What a set of trade rules holds while it is typed in: text, so a half-typed number stays put. */
export type RulesForm = {
  sizeIn: SizeChoice
  dollars: string
  percent: string
  adds: CopyAdds
  partSales: CopyPartSales
  sellsPaused: boolean
  maxOpen: string
  maxLeverage: string
  side: CopySide
  minTrader: string
  coinChoice: CoinChoice
  coins: string
  allowance: string
  lossLimit: string
  tradesPerDay: string
  practiceBell: boolean
}

/** The Copy form: the same boxes, and the wallet. */
export type CopyForm = RulesForm & { walletId: string }

const text = (value: number | null | undefined) => (value == null ? "" : String(value))
/** 0.01 as the box writes it: 1 dollar in every 100. */
const inHundred = (share: number) => String(Number((share * 100).toFixed(2)))

/** A set of trade rules, or a copy's own choices, as the boxes show them. */
export function rulesFormOf(rules: CopyRules | CopySettings): RulesForm {
  return {
    sizeIn: rules.percentPerTrade === null ? "dollars" : "percent",
    dollars: text(rules.dollarsPerTrade),
    percent: text(rules.percentPerTrade),
    adds: rules.adds,
    partSales: rules.partSales,
    sellsPaused: rules.sellsPaused,
    maxOpen: text(rules.maxOpenUsd),
    maxLeverage: text(rules.maxLeverage),
    side: rules.side ?? "both",
    minTrader: text(rules.minTraderUsd),
    coinChoice: rules.coins ? "only" : rules.coinsOut ? "not" : "every",
    coins: (rules.coins ?? rules.coinsOut ?? []).join(", "),
    allowance: inHundred(rules.priceAllowance),
    lossLimit: text(rules.lossLimitUsd),
    tradesPerDay: text(rules.tradesPerDay),
    practiceBell: rules.practiceBell,
  }
}

/**
 * A copy not started yet. It starts on a real wallet once real money is on,
 * because practice has a button of its own, and otherwise on a practice one.
 */
export function newCopyForm(rules: CopyRules | CopySettings, wallets: readonly CopyWallet[]): CopyForm {
  const usable = wallets.filter((wallet) => wallet.refusal === null)
  const wallet = usable.find((one) => one.money === "real") ?? usable[0] ?? wallets[0]
  return { walletId: wallet?.id ?? "", ...rulesFormOf(rules) }
}

/** A running copy, as it is saved. */
export function copyFormOf(settings: CopySettings): CopyForm {
  return { walletId: settings.walletId, ...rulesFormOf(settings) }
}

/** "$1,000" and "1000" are the same number. An empty box is not zero. */
export function typedNumber(typed: string): number {
  const digits = typed.replace(/[$,\s]/g, "")
  return digits === "" ? Number.NaN : Number(digits)
}
const optional = (typed: string) => (typed.trim() === "" ? null : typedNumber(typed))

function coinList(typed: string): string[] {
  const seen = new Map<string, string>()
  for (const coin of typed.split(/[\s,]+/).filter(Boolean)) {
    // Hyperliquid writes its coins in capitals, but for the k of kPEPE. The
    // group in front of a hosted market, as in xyz:GOOGL, is in small letters,
    // and saving puts either one in Hyperliquid's own spelling.
    const name = coin === coin.toLowerCase() && !coin.includes(":") ? coin.toUpperCase() : coin
    if (!seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), name)
  }
  return [...seen.values()]
}

/** What the boxes say, ready to check and to save. */
export function rulesOf(form: RulesForm): CopyRules {
  const coins = coinList(form.coins)
  const dollars = typedNumber(form.dollars)
  const inPercent = form.sizeIn === "percent"
  return {
    // Out of sight while the size is a percent, so a bad one there is not refused.
    dollarsPerTrade: inPercent && !(dollars >= COPY_DOLLARS_MIN && dollars <= COPY_DOLLARS_MAX) ? COPY_RULES.dollarsPerTrade : dollars,
    percentPerTrade: inPercent ? typedNumber(form.percent) : null,
    adds: form.adds,
    partSales: form.partSales,
    sellsPaused: form.sellsPaused,
    maxOpenUsd: typedNumber(form.maxOpen),
    maxLeverage: typedNumber(form.maxLeverage),
    side: form.side,
    minTraderUsd: optional(form.minTrader),
    coins: form.coinChoice === "only" ? coins : null,
    coinsOut: form.coinChoice === "not" ? coins : null,
    priceAllowance: typedNumber(form.allowance) / 100,
    lossLimitUsd: optional(form.lossLimit),
    tradesPerDay: optional(form.tradesPerDay),
    practiceBell: form.practiceBell,
  }
}

export const copyChoicesOf = (form: CopyForm): Required<CopySettings> => ({
  walletId: form.walletId,
  ...rulesOf(form),
})

/** What is wrong with a set of trade rules, or null. A set has no wallet to check. */
export const rulesProblem = (rules: CopyRules) => copySettingsProblem({ walletId: "any", ...rules })

/** "Only BTC, ETH", "Not DOGE" or "Every coin", as a copy's facts say it. */
export function coinWords(choices: Pick<CopySettings, "coins" | "coinsOut">): string {
  if (choices.coins) return `Only ${choices.coins.join(", ")}`
  if (choices.coinsOut) return `Not ${choices.coinsOut.join(", ")}`
  return "Every coin"
}
