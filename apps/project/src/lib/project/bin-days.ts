import { todayKey } from "@/lib/project/dates"
import { daysBetween } from "@/lib/project/days"
import { BIN_DAYS } from "@/lib/project/rules"

/**
 * How long a deleted task or note still has in the bin: "12 days left", "1 day
 * left", then "Goes today" from the day its 30 days are up, by the reader's
 * own calendar. `emptyOldBins` deletes it on the first pass after that moment.
 */
export function binDaysLeft(deletedAt: string, now = new Date()) {
  const goes = new Date(new Date(deletedAt).getTime() + BIN_DAYS * 24 * 60 * 60 * 1000)
  const left = daysBetween(todayKey(now), todayKey(goes))
  if (left <= 0) return "Goes today"
  return left === 1 ? "1 day left" : `${left} days left`
}
