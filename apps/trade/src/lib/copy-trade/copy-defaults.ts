import { z } from "zod"

import {
  COPY_DOLLARS_MAX,
  COPY_DOLLARS_MIN,
  COPY_PRICE_ALLOWANCE_DEFAULT,
  COPY_PRICE_ALLOWANCE_MAX,
} from "@/lib/trade/copy/copy-rules"

/**
 * What a new copy starts with, and the most money in all copies at once. Both
 * are in Settings, Copy trade. Each field falls back on its own.
 */
export const COPY_BUDGET_MAX = 100_000_000

export const copyDefaultsSchema = z.object({
  dollarsPerTrade: z.number().min(COPY_DOLLARS_MIN).max(COPY_DOLLARS_MAX).catch(200),
  maxOpenUsd: z.number().min(COPY_DOLLARS_MIN).max(COPY_DOLLARS_MAX * 10).catch(1_000),
  maxLeverage: z.number().min(1).max(100).catch(5),
  priceAllowance: z.number().gt(0).max(COPY_PRICE_ALLOWANCE_MAX).catch(COPY_PRICE_ALLOWANCE_DEFAULT),
  /** Null is no limit, which is how it starts. */
  lossLimitUsd: z.number().gt(0).max(COPY_BUDGET_MAX).nullable().catch(null),
  /** A copied trade that would pass it is skipped. Null is no budget. */
  budgetUsd: z.number().min(COPY_DOLLARS_MIN).max(COPY_BUDGET_MAX).nullable().catch(null),
})

export type CopyDefaults = z.infer<typeof copyDefaultsSchema>

export const COPY_DEFAULTS: CopyDefaults = copyDefaultsSchema.parse({})

export function readCopyDefaults(stored: unknown): CopyDefaults {
  const parsed = copyDefaultsSchema.safeParse(stored ?? {})
  return parsed.success ? parsed.data : COPY_DEFAULTS
}
