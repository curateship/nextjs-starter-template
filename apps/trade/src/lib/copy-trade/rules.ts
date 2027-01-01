import { z } from "zod"

/**
 * The numbers behind Copy trade's list of traders, all of them editable in
 * Copy trade's left ⋮. Tyler picked every starting value on 31 Dec 2026.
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

/**
 * What Smallest trade that counts can be set to, in dollars. A wallet's daily
 * totals count its small trades between these steps, so another step needs no
 * wallet read again. Only ever add one past the last.
 */
export const TRADE_SIZE_STEPS = [0, 10, 25, 50, 100, 250, 500, 1_000, 2_500, 5_000, 10_000] as const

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
  /** A trade that held less than this at its biggest counts in the money and nowhere else. */
  smallestTradeUsd: z
    .number()
    .refine((value) => TRADE_SIZE_STEPS.some((step) => step === value))
    .catch(100),
  /** Typical trade under this many hours: "Holds for minutes". */
  minutesUnderHours: z.number().min(0.1).max(24).catch(1),
  /** Typical trade over this many hours: "Holds for days". */
  daysOverHours: z.number().min(1).max(720).catch(24),
  /** Trades of 100 on one side before it is "Mostly long" or "Mostly short". */
  oneSidePer100: whole(51, 100).catch(70),
  /** Coins traded up to this many are "2 to 5 coins"; past it, "Many coins". */
  fewCoins: whole(2, 100).catch(5),
  /** Trades of 100 on stocks or stock indexes before it "Trades stocks". */
  stocksPer100: whole(1, 100).catch(30),
  /** The most points each part of the Rating gives. Together they make 100. */
  ratingWinRate: whole(0, 100).catch(40),
  ratingTrades: whole(0, 100).catch(30),
  ratingWinLoss: whole(0, 100).catch(20),
  ratingAge: whole(0, 100).catch(10),
  /** Where three of the parts reach their most. Win rate does at 100 of 100. */
  fullMarksTrades: whole(1, 100_000).catch(1_000),
  fullMarksWinLoss: z.number().min(0.1).max(100).catch(2),
  fullMarksDays: whole(1, 3_650).catch(730),
})

export type TraderRules = z.infer<typeof traderRulesSchema>

export const DEFAULT_TRADER_RULES: TraderRules = traderRulesSchema.parse({})

const RATING_WEIGHTS = ["ratingWinRate", "ratingTrades", "ratingWinLoss", "ratingAge"] as const

/** What is wrong with the four weights together, or null when they make 100. */
export function ratingWeightsProblem(rules: TraderRules): string | null {
  const sum = RATING_WEIGHTS.reduce((total, key) => total + rules[key], 0)
  return sum === 100 ? null : `The four weights add up to ${sum}. They have to make 100, and then they save.`
}

export function readTraderRules(stored: unknown): TraderRules {
  const parsed = traderRulesSchema.safeParse(stored ?? {})
  if (!parsed.success) return DEFAULT_TRADER_RULES
  if (ratingWeightsProblem(parsed.data) === null) return parsed.data
  // One unreadable weight would leave a Rating out of 90, so all four start again.
  const weights = Object.fromEntries(RATING_WEIGHTS.map((key) => [key, DEFAULT_TRADER_RULES[key]]))
  return { ...parsed.data, ...weights }
}
