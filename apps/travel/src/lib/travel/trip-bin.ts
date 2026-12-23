import { addDays, formatDayDate } from "@/lib/travel/dates"

/**
 * How long a deleted trip waits in the Trips table's bin before it goes for good (Travel features part 8), and
 * a deleted activity or note in its trip's bin (task part 38).
 */
export const TRIP_BIN_DAYS = 30

/** Whole days since it was deleted. */
export function daysInBin(deletedAt: string, now: number = Date.now()) {
  return Math.max(0, Math.floor((now - new Date(deletedAt).getTime()) / (24 * 60 * 60 * 1000)))
}

/**
 * How long a row in a trip's bin has, said only in its last 7 days: "3 days
 * left", then "Goes today" (Travel polish 4, part 27). Before that, null.
 */
export function binTimeLeft(deletedAt: string, now?: number) {
  const left = TRIP_BIN_DAYS - daysInBin(deletedAt, now)
  return left > 7 ? null : left <= 0 ? "Goes today" : left === 1 ? "1 day left" : `${left} days left`
}

/**
 * "Goes for good 3 Dec": a binned trip's or place's line, one copy for the
 * Trips table, Places and the right panel (Travel polish part 24). `deletedOn`
 * is the reader's own date, from `BinGoesLine` in `local-day.tsx`.
 */
export function binGoesLine(deletedOn: string) {
  const gone = formatDayDate(addDays(deletedOn, TRIP_BIN_DAYS))
  return `Goes for good ${gone.split(" ").slice(1).join(" ")}`
}
