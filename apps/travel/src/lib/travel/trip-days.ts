import type { DayInfo } from "@/lib/travel/rules"

/** The trip's per-day description, always exactly one entry per day. */
export function readDayInfo(trip: { days: number; dayInfo: DayInfo[] }): DayInfo[] {
  return Array.from({ length: trip.days }, (_, index) => ({ note: trip.dayInfo[index]?.note ?? "" }))
}

/** The day a day becomes once the day `from` is dragged to `to`. */
export function dayAfterMove(day: number, from: number, to: number) {
  if (day === from) return to
  if (from < to && day > from && day <= to) return day - 1
  if (from > to && day >= to && day < from) return day + 1
  return day
}

/** The days' own text after the same drag, so each description goes with its day. */
export function dayInfoAfterMove(info: readonly DayInfo[], from: number, to: number) {
  const moved = [...info]
  info.forEach((each, index) => {
    moved[dayAfterMove(index + 1, from, to) - 1] = each
  })
  return moved
}
