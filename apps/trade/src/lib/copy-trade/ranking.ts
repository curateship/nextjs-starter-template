import {
  periodDays,
  TRADER_PERIODS,
  type TraderPeriod,
  type TraderRules,
} from "@/lib/copy-trade/rules"

/**
 * Who is ranked, in what order, and the sentence for a wallet that is not.
 *
 * Tyler, 30 Dec 2026: "By moonth and by amount made doesnt tell us anything.
 * We need to know something like top 500 traders with highest win rate,
 * average amounts in trade and account age". Since 1 Jan 2027 the order is the
 * Rating (`rating.ts`), which is made of those, and win rate settles a tie. A
 * wallet has to have made money for either to count: one that wins 91 of 100
 * and loses it all on the other nine is not a good trader. Nor is one
 * that closes its winners and holds on to its losers, so the whole account has
 * to be up too, open trades included (Tyler, 31 Dec 2026: "2 is fine").
 *
 * Nothing here talks to a database or a clock; `now` is handed in.
 */

const DAY_MS = 86_400_000
const LONGEST_PERIOD_DAYS = Math.max(...TRADER_PERIODS.map((period) => periodDays(period) ?? 0))

/** What ranking needs to know about one wallet for the period picked. */
export type RankFacts = {
  address: string
  /** Null until Trade has read the wallet's trades. */
  readAt: number | null
  accountValue: number | null
  /** Dollars traded in Hyperliquid's own month. */
  monthVolume: number | null
  /** Dollars made since the account began. */
  allPnl: number | null
  /** The wallet's first day on Hyperliquid. */
  firstDay: number | null
  /**
   * Where the record starts when Hyperliquid's limit cut it, or null when it
   * goes back to the wallet's first trade.
   */
  recordStart: number | null
  /** Finished trades that count, over the whole record. */
  allTrades: number
  /** Inside the period picked. */
  trades: number
  won: number
  averageWin: number
  /** Null when no trade lost money. */
  averageLoss: number | null
  /** From every trade, however small. */
  pnl: number
  /** Percent the whole account made in the period, open trades included, as the Made column shows it. */
  made: number | null
}

/** Whole days since the wallet's first day on Hyperliquid. */
export function accountAgeDays(
  firstDay: number | null,
  now: number
): number | null {
  return firstDay === null ? null : Math.max(0, Math.floor((now - firstDay) / DAY_MS))
}

/** Trades that made money out of 100, or null with none finished. */
export function wonPer100(won: number, trades: number): number | null {
  return trades > 0 ? Math.round((won / trades) * 100) : null
}

/** "62 of 100", or a dash when nothing has finished. */
export function winRateText(won: number, trades: number): string {
  const per100 = wonPer100(won, trades)
  return per100 === null ? "-" : `${per100} of 100`
}

const count = (value: number, one: string, many: string) =>
  `${value.toLocaleString("en-US")} ${value === 1 ? one : many}`

const dollars = (value: number) =>
  `$${Math.floor(value).toLocaleString("en-US")}`

/** Why this wallet is not ranked for the period, or null when it is. */
export function whyNotRanked(
  wallet: RankFacts,
  rules: TraderRules,
  period: TraderPeriod,
  now: number
): string | null {
  if (wallet.readAt === null) return "Trade has not read this wallet yet."
  const age = accountAgeDays(wallet.firstDay, now)
  if (age === null) return "Hyperliquid has no account history for this wallet."
  if (age < rules.daysOldNeeded) {
    return `Account is ${count(age, "day", "days")} old. Ranking needs ${rules.daysOldNeeded}.`
  }
  if ((wallet.accountValue ?? 0) < rules.smallestAccountUsd) {
    return `Account holds ${dollars(wallet.accountValue ?? 0)}. Ranking needs ${dollars(rules.smallestAccountUsd)}.`
  }
  if (!((wallet.monthVolume ?? 0) > 0)) return "Has not traded in the last month."
  if (!((wallet.allPnl ?? 0) > 0)) {
    return "The account has lost money since it began."
  }
  const finished = (trades: number) =>
    `Finished ${count(trades, "trade", "trades")}${rules.smallestTradeUsd > 0 ? ` of ${dollars(rules.smallestTradeUsd)} or more` : ""}`
  if (wallet.allTrades < rules.tradesNeeded) {
    return `${finished(wallet.allTrades)}. Ranking needs ${rules.tradesNeeded}.`
  }
  const days = periodDays(period)
  // All needs what 90 days does, or a few days of a very busy wallet would sit
  // beside years of the others.
  const covered = days ?? LONGEST_PERIOD_DAYS
  if (wallet.recordStart !== null && wallet.recordStart > now - covered * DAY_MS) {
    const covers = Math.max(0, Math.floor((now - wallet.recordStart) / DAY_MS))
    return `It trades so often that its record covers only ${count(covers, "day", "days")}. Ranking here needs ${covered}.`
  }
  if (days !== null && wallet.trades < rules.periodTradesNeeded) {
    return `${finished(wallet.trades)} in the last ${days} days. Ranking needs ${rules.periodTradesNeeded}.`
  }
  if (!(wallet.pnl > 0)) {
    return `Won ${winRateText(wallet.won, wallet.trades)} trades and lost money overall.`
  }
  const when = days === null ? "since it began" : `in the last ${days} days`
  if (wallet.made === null) return `What the whole account made ${when} is not known.`
  if (!(wallet.made > 0)) {
    const result = wallet.made < 0 ? `is down ${(-wallet.made).toFixed(1)}%` : "made nothing"
    return `Won ${winRateText(wallet.won, wallet.trades)} trades, but the whole account ${result} ${when}.`
  }
  return null
}

/**
 * The higher win rate first, then the wallet with more trades. The rate
 * compared is the exact one, not the rounded one on screen, except that two
 * rows showing the same number are a tie and the trades decide it, so what is
 * on screen always explains its own order.
 */
export function compareByWinRate(
  left: Pick<RankFacts, "address" | "won" | "trades">,
  right: Pick<RankFacts, "address" | "won" | "trades">
): number {
  return (
    (wonPer100(right.won, right.trades) ?? -1) -
      (wonPer100(left.won, left.trades) ?? -1) ||
    right.trades - left.trades ||
    left.address.localeCompare(right.address)
  )
}
