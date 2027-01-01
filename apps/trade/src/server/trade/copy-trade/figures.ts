import { addHistories, madePercent, worstStretchPercent, type AccountPoint } from "@/lib/copy-trade/account-history"
import { figuresFor, type CountingRules, type DayTotal } from "@/lib/copy-trade/day-totals"
import type { RankFacts } from "@/lib/copy-trade/ranking"
import { TRADER_PERIODS, type TraderPeriod } from "@/lib/copy-trade/rules"
import type { TraderFigures, TraderFiguresByPeriod } from "@/lib/copy-trade/trader"

/** A wallet and the ones linked under it, worked out as one trader. */

export type ReadWallet = { days: DayTotal[]; history: AccountPoint[] }

export function workOutFigures(
  wallets: readonly ReadWallet[],
  now: number,
  counting: CountingRules
): TraderFiguresByPeriod {
  const days = wallets.flatMap((wallet) => wallet.days)
  const history = addHistories(wallets.map((wallet) => wallet.history))
  const of = (period: TraderPeriod): TraderFigures => ({
    ...figuresFor(days, period, now, counting),
    made: madePercent(history, period, now),
    worstStretch: worstStretchPercent(history, period, now),
  })
  return Object.fromEntries(
    TRADER_PERIODS.map((period) => [period, of(period)])
  ) as TraderFiguresByPeriod
}

type RecordFacts = {
  address: string
  readAt: Date | null
  accountValue: number | null
  monthVolume: number | null
  allPnl: number | null
  firstDay: number | null
  recordStart: number | null
}

type ListingFacts = {
  listed: boolean
  accountValue: number
  monthVolume: number
  allPnl: number
  monthPercent: number
  allPercent: number
}

/**
 * The percent made. Hyperliquid's own while the wallet is in its file, which
 * has the month and all time. The 90 days are always Trade's.
 */
export function madeFor(
  period: TraderPeriod,
  worked: number | null | undefined,
  listing: { listed: boolean; monthPercent: number; allPercent: number } | null | undefined
): number | null {
  if (!listing?.listed || period === "90") return worked ?? null
  return period === "30" ? listing.monthPercent : listing.allPercent
}

/** The figures ranking needs, less the lists it does not. */
export type CountedFigures = Pick<TraderFigures, "trades" | "won" | "averageWin" | "averageLoss" | "pnl" | "made">

/**
 * What the ranking rules look at for one period. The file's row goes first while the wallet
 * is on it: it is an hour old at most and adds the linked wallets in. A
 * wallet that is not on it is judged by what Trade read itself.
 */
export function rankFactsOf(
  record: RecordFacts,
  listing: ListingFacts | null,
  figures: CountedFigures | null | undefined,
  allTrades: number,
  period: TraderPeriod
): RankFacts {
  const from = listing?.listed ? listing : record
  return {
    address: record.address,
    readAt: record.readAt?.getTime() ?? null,
    accountValue: from.accountValue,
    monthVolume: from.monthVolume,
    allPnl: from.allPnl,
    firstDay: record.firstDay,
    recordStart: record.recordStart,
    allTrades,
    trades: figures?.trades ?? 0,
    won: figures?.won ?? 0,
    averageWin: figures?.averageWin ?? 0,
    averageLoss: figures?.averageLoss ?? null,
    pnl: figures?.pnl ?? 0,
    made: madeFor(period, figures?.made, listing),
  }
}
