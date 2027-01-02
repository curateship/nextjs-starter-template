import { z } from "zod"

import {
  COPY_ADDS,
  COPY_COINS_MAX,
  COPY_DOLLARS_MAX,
  COPY_DOLLARS_MIN,
  COPY_MIN_TRADER_USD_MAX,
  COPY_PART_SALES,
  COPY_PERCENT_MAX,
  COPY_PERCENT_MIN,
  COPY_PRICE_ALLOWANCE_DEFAULT,
  COPY_PRICE_ALLOWANCE_MAX,
  COPY_SIDES,
  COPY_TRADES_PER_DAY_MAX,
  type CopySettings,
} from "@/lib/trade/copy/copy-rules"

/**
 * Trade rules: everything a new copy starts with but its wallet, kept in sets
 * with names in Copy trade's left ⋮ (Tyler, 1 Jan 2027: "THere should be a
 * trade settings in the left 3 dot dropdown to set trade rules"). A copy takes
 * the values. Changing or deleting a set changes no copy.
 */
export type CopyRules = Omit<Required<CopySettings>, "walletId">

const COPY_MONEY_MAX = 100_000_000
const coins = z.array(z.string().min(1).max(64)).min(1).max(COPY_COINS_MAX).nullable().catch(null)

/**
 * Each field falls back on its own. The names are the ones the six numbers of
 * "New copies start with" were saved under, so the first set is read from them.
 */
const copyRulesSchema = z.object({
  dollarsPerTrade: z.number().min(COPY_DOLLARS_MIN).max(COPY_DOLLARS_MAX).catch(200),
  percentPerTrade: z.number().min(COPY_PERCENT_MIN).max(COPY_PERCENT_MAX).nullable().catch(null),
  adds: z.enum(COPY_ADDS).catch("same"),
  partSales: z.enum(COPY_PART_SALES).catch("share"),
  sellsPaused: z.boolean().catch(false),
  maxOpenUsd: z.number().min(COPY_DOLLARS_MIN).max(COPY_DOLLARS_MAX * 10).catch(1_000),
  maxLeverage: z.number().min(1).max(100).catch(5),
  coins,
  coinsOut: coins,
  side: z.enum(COPY_SIDES).catch("both"),
  minTraderUsd: z.number().gt(0).max(COPY_MIN_TRADER_USD_MAX).nullable().catch(null),
  priceAllowance: z.number().gt(0).max(COPY_PRICE_ALLOWANCE_MAX).catch(COPY_PRICE_ALLOWANCE_DEFAULT),
  /** Null is no limit, which is how it starts. */
  lossLimitUsd: z.number().gt(0).max(COPY_MONEY_MAX).nullable().catch(null),
  tradesPerDay: z.number().int().min(1).max(COPY_TRADES_PER_DAY_MAX).nullable().catch(null),
  practiceBell: z.boolean().catch(false),
})

export const COPY_RULES: CopyRules = copyRulesSchema.parse({})

export function readCopyRules(stored: unknown): CopyRules {
  const parsed = copyRulesSchema.safeParse(stored ?? {})
  return parsed.success ? parsed.data : COPY_RULES
}

export type CopyRuleSet = {
  id: string
  name: string
  /** What the Copy form opens on, and what Try with practice money uses. */
  isDefault: boolean
  rules: CopyRules
}

export const RULE_SET_NAME_MAX = 40
/** The set made from what was saved before there were sets. */
export const FIRST_RULE_SET = "My rules"

/** The set new copies start with. */
export const defaultRuleSet = (sets: readonly CopyRuleSet[]): CopyRuleSet | undefined =>
  sets.find((set) => set.isDefault) ?? sets[0]

// ----- The most money in all copies at once ------------------------------------

/** Every running copy counts against it, so it is no part of a set. Null is no budget. */
export const copyBudgetSchema = z.number().min(COPY_DOLLARS_MIN).max(COPY_MONEY_MAX).nullable()
export const COPY_BUDGET_MAX = COPY_MONEY_MAX

/** Kept in the same saved field as the numbers the first set was made from. */
export function readCopyBudget(stored: unknown): number | null {
  const budget = copyBudgetSchema.safeParse((stored as { budgetUsd?: unknown } | null)?.budgetUsd)
  return budget.success ? budget.data : null
}
