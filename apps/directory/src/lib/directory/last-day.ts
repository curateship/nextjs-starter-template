import { DAY_MS } from "@/lib/format/format-time"
import { eventMomentText, wallClockAt } from "@/lib/events/event-time"

/** The day a moment falls on by the site's clock: "2027-01-14". */
export const siteDay = (timeZone: string, moment: Date) => wallClockAt(timeZone, moment).slice(0, 10)

/**
 * The moment a job closes or a property ends when an admin picks its last day
 * (Tyler's polish pick, 1 Jan 2027: "Closing days can be changed"): the end of
 * that day on the site's clock, so it stays up for the whole of it. Refused in
 * words for today and before, since nothing would be left of it.
 */
export function lastMomentOf(day: string, timeZone: string, now: Date): Date {
  if (day <= siteDay(timeZone, now)) throw new Error("Pick a day after today.")
  return new Date(eventMomentText(day, "23:59", timeZone))
}

/** In its last week, when its day turns orange. */
export function endsWithinAWeek(at: Date | string | null, now = new Date()): boolean {
  if (!at) return false
  const left = new Date(at).getTime() - now.getTime()
  return left > 0 && left <= 7 * DAY_MS
}
