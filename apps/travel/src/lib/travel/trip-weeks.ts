import { addDays, formatDayDate, todaysDay, tripHasEnded, weekday } from "@/lib/travel/dates"

export type WeekTrip = { startDate: string | null; days: number; timeZone: string | null }

/** Some days of a trip in a row, and what to call them: "this week", "the week of 21 Dec", or "Days 8 to 14". */
type TripWeek = { from: number; to: number; now: boolean; name: string }

/** How many days of its week come before a date. Weeks start on a Monday. */
export const placeInWeek = (date: string | null) => (date ? (weekday(date) + 6) % 7 : 0)

/**
 * A trip's weeks. Each starts on a Monday, as the Board's week marks do, so the
 * first and last can be short. With no dates they are Days 1 to 7, 8 to 14 and
 * so on.
 */
export function tripWeeks({ startDate, days }: Pick<WeekTrip, "startDate" | "days">): Omit<TripWeek, "now">[] {
  const before = placeInWeek(startDate)
  return Array.from({ length: Math.ceil((days + before) / 7) }, (_, index) => {
    const from = Math.max(1, index * 7 - before + 1)
    const to = Math.min(days, index * 7 - before + 7)
    const monday = startDate && addDays(startDate, index * 7 - before)
    // "Mon 21 Dec" without its weekday, which is always Monday.
    const name = monday ? `the week of ${formatDayDate(monday).split(" ").slice(1).join(" ")}` : from === to ? `Day ${from}` : `Days ${from} to ${to}`
    return { from, to, name }
  })
}

/**
 * The week a repeat's count is for (Travel features 9, shared rule 9): today's
 * during the trip, the last one after it, and before it the first that `isFull`
 * doesn't call full, or the last when every one is.
 */
export function weekToShow(trip: WeekTrip, isFull: (week: Pick<TripWeek, "from" | "to">) => boolean, at?: Date): TripWeek {
  const weeks = tripWeeks(trip)
  const today = todaysDay(trip, at)
  if (today !== null) return { ...weeks.find((week) => today >= week.from && today <= week.to)!, now: true, name: "this week" }
  const last = weeks.at(-1)!
  return { ...(tripHasEnded(trip, at) ? last : (weeks.find((week) => !isFull(week)) ?? last)), now: false }
}
