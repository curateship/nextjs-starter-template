import { WAIT_MAX_DAYS } from "@/lib/automations/nodes/wait"
import type { SequenceWait } from "@/lib/broadcasts/sequence-graph"

/** The longest wait in a unit: the automations' limit. */
export function waitLimit(unit: SequenceWait["unit"]) {
  return unit === "hours" ? WAIT_MAX_DAYS * 24 : WAIT_MAX_DAYS
}

/**
 * The same wait said in the other unit: 72 hours is 3 days, 2 days is 48
 * hours. Hours that aren't whole days round to the nearest day, at least 1.
 */
export function inUnit(wait: SequenceWait, unit: SequenceWait["unit"]): SequenceWait {
  if (unit === wait.unit) return wait
  const amount = unit === "hours" ? wait.amount * 24 : Math.max(1, Math.round(wait.amount / 24))
  return { ...wait, unit, amount: Math.min(amount, waitLimit(unit)) }
}
