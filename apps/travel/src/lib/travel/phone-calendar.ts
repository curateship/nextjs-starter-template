import { dateOfDay } from "@/lib/travel/dates"

/**
 * When an activity shows in the trip's phone calendar, or null when it
 * doesn't: it needs a start time, on one of the trip's days, on a trip with a
 * start date. The calendar file and the count in Add to phone calendar both
 * ask here, so the number is always the events in the file.
 */
export function calendarSlot(
  trip: { startDate: string | null; days: number },
  activity: { day: number | null; startTime: string | null; deletedAt?: Date | string | null }
) {
  if (activity.deletedAt || activity.day === null || activity.day > trip.days || !activity.startTime) return null
  const date = dateOfDay(trip.startDate, activity.day)
  return date ? { date, time: activity.startTime } : null
}

/** What Add to phone calendar says it will show. */
export function calendarCountLine(count: number) {
  if (count === 0) return "No activity has a start time yet, so the calendar will be empty."
  return `${count === 1 ? "1 activity" : `${count} activities`} will show in your calendar.`
}
