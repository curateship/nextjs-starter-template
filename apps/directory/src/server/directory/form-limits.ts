import { enforceRateLimit, RateLimitError } from "@/server/auth/rate-limit"

const HOUR = 60 * 60

/**
 * Counts one try of a public form against each of its hourly limits, in order.
 * The first one that is full answers with its own words for the visitor.
 * Used by Suggest a person and Send a tip.
 */
export async function overHourlyLimit(limits: { key: string; max: number; problem: string }[]): Promise<string | null> {
  for (const { key, max, problem } of limits) {
    try {
      await enforceRateLimit(key, { maxAttempts: max, windowSeconds: HOUR })
    } catch (error) {
      if (error instanceof RateLimitError) return problem
      throw error
    }
  }
  return null
}
