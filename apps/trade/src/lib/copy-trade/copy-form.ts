import type { CopyDefaults } from "@/lib/copy-trade/copy-defaults"
import type { CopyWallet } from "@/lib/copy-trade/copies"
import type { CopySettings, CopySide } from "@/lib/trade/copy/copy-rules"

/** Every coin, only the ones listed, or all but those. */
export const COIN_CHOICES = ["every", "only", "not"] as const
export type CoinChoice = (typeof COIN_CHOICES)[number]
export const COIN_CHOICE_LABELS: Record<CoinChoice, string> = {
  every: "Every coin",
  only: "Only these coins",
  not: "All but these coins",
}

/** What the boxes hold while they are typed in: text, so a half-typed number stays put. */
export type CopyForm = {
  walletId: string
  dollars: string
  maxOpen: string
  maxLeverage: string
  side: CopySide
  minTrader: string
  coinChoice: CoinChoice
  coins: string
  allowance: string
  lossLimit: string
}

const text = (value: number | null | undefined) => (value == null ? "" : String(value))
/** 0.01 as the box writes it: 1 dollar in every 100. */
const inHundred = (share: number) => String(Number((share * 100).toFixed(2)))

/**
 * A copy not started yet. It starts on a real wallet once real money is on,
 * because practice has a button of its own, and otherwise on a practice one.
 */
export function newCopyForm(defaults: CopyDefaults, wallets: readonly CopyWallet[]): CopyForm {
  const usable = wallets.filter((wallet) => wallet.refusal === null)
  const wallet = usable.find((one) => one.money === "real") ?? usable[0] ?? wallets[0]
  return {
    walletId: wallet?.id ?? "",
    dollars: text(defaults.dollarsPerTrade),
    maxOpen: text(defaults.maxOpenUsd),
    maxLeverage: text(defaults.maxLeverage),
    side: "both",
    minTrader: "",
    coinChoice: "every",
    coins: "",
    allowance: inHundred(defaults.priceAllowance),
    lossLimit: text(defaults.lossLimitUsd),
  }
}

/** A running copy, as it is saved. */
export function copyFormOf(settings: CopySettings): CopyForm {
  return {
    walletId: settings.walletId,
    dollars: text(settings.dollarsPerTrade),
    maxOpen: text(settings.maxOpenUsd),
    maxLeverage: text(settings.maxLeverage),
    side: settings.side ?? "both",
    minTrader: text(settings.minTraderUsd),
    coinChoice: settings.coins ? "only" : settings.coinsOut ? "not" : "every",
    coins: (settings.coins ?? settings.coinsOut ?? []).join(", "),
    allowance: inHundred(settings.priceAllowance),
    lossLimit: text(settings.lossLimitUsd),
  }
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
    // Hyperliquid writes its coins in capitals, but for the k of kPEPE.
    const name = coin === coin.toLowerCase() ? coin.toUpperCase() : coin
    if (!seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), name)
  }
  return [...seen.values()]
}

/** What the form says, ready to check and to send. */
export function copyChoicesOf(form: CopyForm): Required<CopySettings> {
  const coins = coinList(form.coins)
  return {
    walletId: form.walletId,
    dollarsPerTrade: typedNumber(form.dollars),
    maxOpenUsd: typedNumber(form.maxOpen),
    maxLeverage: typedNumber(form.maxLeverage),
    side: form.side,
    minTraderUsd: optional(form.minTrader),
    coins: form.coinChoice === "only" ? coins : null,
    coinsOut: form.coinChoice === "not" ? coins : null,
    priceAllowance: typedNumber(form.allowance) / 100,
    lossLimitUsd: optional(form.lossLimit),
  }
}

/** "Only BTC, ETH", "Not DOGE" or "Every coin", as a copy's facts say it. */
export function coinWords(choices: Pick<CopySettings, "coins" | "coinsOut">): string {
  if (choices.coins) return `Only ${choices.coins.join(", ")}`
  if (choices.coinsOut) return `Not ${choices.coinsOut.join(", ")}`
  return "Every coin"
}
