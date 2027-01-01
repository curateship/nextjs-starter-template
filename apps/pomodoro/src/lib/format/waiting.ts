/** How many days a request may wait before it turns orange (Tyler, 18 Nov 2026). */
const WAITING_AMBER_DAYS = 3

const DAY_MS = 24 * 60 * 60 * 1000

/** Whole days since a moment, never below zero. */
const daysSince = (at: Date | string, now: number) => Math.max(0, Math.floor((now - new Date(at).getTime()) / DAY_MS))

/** "Today", "1 day", "4 days": how long something has waited. */
export function waitedText(at: Date | string, now = Date.now()): string {
  const days = daysSince(at, now)
  if (days === 0) return "Today"
  return days === 1 ? "1 day" : `${days} days`
}

/** The same with its verb: "Waiting since today", "Waiting 4 days". */
export function waitingWords(at: Date | string, now = Date.now()): string {
  return daysSince(at, now) === 0 ? "Waiting since today" : `Waiting ${waitedText(at, now)}`
}

/** Whether a wait has gone on long enough to stand out. */
export const waitedTooLong = (at: Date | string, now = Date.now()) => daysSince(at, now) >= WAITING_AMBER_DAYS
