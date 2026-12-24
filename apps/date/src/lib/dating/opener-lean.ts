import type { OpenerStyle } from "./options"

/** How many openers of one kind went out, and how many got an answer within three days. */
export type OpenerTally = { style: OpenerStyle; sent: number; replied: number }

/** A kind of opener is only compared once this many of it went out, and leads by this many answers out of 100. */
const LEAN_NEEDS_SENT = 20
const LEAN_NEEDS_LEAD = 15

/**
 * The kind of first message the AI leans to (task "features/10", Part 10):
 * two kinds each have 20 openers or more, and the best got 15 more answers
 * out of 100 than the next. Null while nothing clearly leads, and for
 * "other", which is no kind the AI could aim for.
 */
export function openerLean(tally: readonly OpenerTally[]): OpenerStyle | null {
  const rates = tally
    .filter((row) => row.sent >= LEAN_NEEDS_SENT)
    .map((row) => ({ style: row.style, rate: (row.replied / row.sent) * 100 }))
    .sort((a, b) => b.rate - a.rate)
  if (rates.length < 2 || rates[0].rate - rates[1].rate < LEAN_NEEDS_LEAD) return null
  return rates[0].style === "other" ? null : rates[0].style
}
