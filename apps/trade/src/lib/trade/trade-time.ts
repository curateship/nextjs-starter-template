import { formatClockTime, formatDate, formatMonthDay } from "@/lib/format/format-time"

/** "Dec 30, 5:12 AM", and the day with its year for one 11 months old or more, where the year is needed. */
export function tradeTime(at: number, now = Date.now()) {
  const date = new Date(at)
  return now - at < 334 * 86_400_000 ? `${formatMonthDay(date)}, ${formatClockTime(date)}` : formatDate(date)
}
