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
 * "Goes for good 3 Dec": a line in every Bin, one copy for the
 * Trips table, Places, the right panel and a trip's own Bin (Travel polish part 24). `deletedOn`
 * is the reader's own date, from `BinGoesLine` in `local-day.tsx`.
 */
export function binGoesLine(deletedOn: string) {
  const gone = formatDayDate(addDays(deletedOn, TRIP_BIN_DAYS))
  return `Goes for good ${gone.split(" ").slice(1).join(" ")}`
}
