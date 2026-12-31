import { z } from "zod"

/**
 * The numbers behind Copy trade's list of traders, all of them editable in
 * Settings, Copy trade. Tyler picked every starting value on 31 Dec 2026.
 */

/** The periods the Traders table can rank by. */
export const TRADER_PERIODS = ["30", "90", "all"] as const
export type TraderPeriod = (typeof TRADER_PERIODS)[number]
export const DEFAULT_TRADER_PERIOD: TraderPeriod = "90"

export const TRADER_PERIOD_LABELS: Record<TraderPeriod, string> = {
  "30": "Last 30 days",
  "90": "Last 90 days",
  all: "All",
}

/** How many days a period covers, or null for everything on record. */
export function periodDays(period: TraderPeriod): number | null {
  return period === "all" ? null : Number(period)
}

const whole = (min: number, max: number) => z.number().int().min(min).max(max)

/**
 * Each field falls back on its own, so one unreadable number cannot reset the
 * ones beside it.
 */
export const traderRulesSchema = z.object({
  /** Dollars an account needs before Trade reads or ranks it. */
  smallestAccountUsd: z.number().min(0).max(1e9).catch(10_000),
  /** Finished trades a wallet needs over its whole record. */
  tradesNeeded: whole(1, 10_000).catch(100),
  /** Days since the wallet's first day on Hyperliquid. */
  daysOldNeeded: whole(0, 3_650).catch(180),
  /** Finished trades a wallet needs inside the period picked. */
  periodTradesNeeded: whole(1, 10_000).catch(20),
  /** How many ranked wallets the table shows. */
  tableShows: whole(10, 1_000).catch(500),
  /** Typical trade under this many hours: "Holds for minutes". */
  minutesUnderHours: z.number().min(0.1).max(24).catch(1),
  /** Typical trade over this many hours: "Holds for days". */
  daysOverHours: z.number().min(1).max(720).catch(24),
  /** Trades of 100 on one side before it is "Mostly long" or "Mostly short". */
  oneSidePer100: whole(51, 100).catch(70),
  /** Coins traded up to this many are "2 to 5 coins"; past it, "Many coins". */
  fewCoins: whole(2, 100).catch(5),
})

export type TraderRules = z.infer<typeof traderRulesSchema>

export const DEFAULT_TRADER_RULES: TraderRules = traderRulesSchema.parse({})

export function readTraderRules(stored: unknown): TraderRules {
  const parsed = traderRulesSchema.safeParse(stored ?? {})
  return parsed.success ? parsed.data : DEFAULT_TRADER_RULES
}
