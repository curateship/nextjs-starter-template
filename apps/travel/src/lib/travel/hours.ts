import { formatTime, minutesOf } from "@/lib/travel/board"
import { dateOfDay, weekday as weekdayOf } from "@/lib/travel/dates"
import { timeOfMinutes } from "@/lib/travel/day-hours"
import type { OpeningHours } from "@/lib/travel/rules"

const WEEKDAY_PLURAL = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"]
const WEEKDAY_NAME = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]

/** Whether a place is open at a minute of a weekday, counting spans that run past midnight from the day before. */
function isOpenAt(hours: OpeningHours, weekday: number, minute: number) {
  const today = hours[weekday] ?? []
  for (const span of today) {
    const open = minutesOf(span.open)
    const close = minutesOf(span.close)
    if (close > open ? minute >= open && minute < close : minute >= open) return true
  }
  const yesterday = hours[(weekday + 6) % 7] ?? []
  for (const span of yesterday) {
    const open = minutesOf(span.open)
    const close = minutesOf(span.close)
    if (close <= open && minute < close) return true
  }
  return false
}

/**
 * Whether a place is shut for the whole of a weekday: the day is set, with no
 * hours on it. A day nobody set is never shut, nor is any day of a place
 * closed all week, because nothing is known about it.
 */
export function closedAllDay(hours: OpeningHours | null, weekday: number) {
  if (!hours || hours.every((spans) => spans?.length === 0)) return false
  return hours[weekday]?.length === 0
}

/**
 * The warning on a card whose place isn't open for it (task part 21), or null
 * when it's open or there's nothing to check. A card with a start time warns
 * when that time is outside the hours, such as "Closed at 8:00 PM on
 * Tuesdays"; only the start is checked, so a visit that starts before closing
 * doesn't warn. A card with no start time warns only when the place is shut
 * all that day, "Closed on Mondays" (Travel features part 1).
 */
export function hoursWarning(
  hours: OpeningHours | null,
  weekday: number | null,
  startTime: string | null
): string | null {
  if (!hours || weekday === null) return null
  const minutes = startTime ? minutesOf(startTime) : 0
  // After midnight it is the next weekday's hours that count.
  if (minutes >= 24 * 60) return hoursWarning(hours, (weekday + 1) % 7, timeOfMinutes(minutes - 24 * 60))
  if (!startTime) return closedAllDay(hours, weekday) ? `Closed on ${WEEKDAY_PLURAL[weekday]}` : null
  if (!hours[weekday] || hours.every((spans) => spans?.length === 0)) return null
  if (isOpenAt(hours, weekday, minutes)) return null
  if (closedAllDay(hours, weekday)) return `Closed on ${WEEKDAY_PLURAL[weekday]}`
  return `Closed at ${formatTime(startTime)} on ${WEEKDAY_PLURAL[weekday]}`
}

/**
 * The day to move a card to when its place is shut all day on its own day
 * (Travel features part 1: "Warning + Move button"): the nearest day of the
 * trip the place is open, a later day first when two are as near. Null when
 * the card isn't on a shut day, the trip has no dates, or the place is known
 * to be open on none of the trip's days. A day where the card's time `isFree`
 * comes before a nearer one where it is taken (Travel features 9, part 72).
 */
export function nearestOpenDay(
  hours: OpeningHours | null,
  trip: { startDate: string | null; days: number },
  day: number | null,
  isFree: (day: number) => boolean = () => true
): number | null {
  if (day === null || !trip.startDate) return null
  const weekdayOn = (other: number) => weekdayOf(dateOfDay(trip.startDate, other)!)
  if (!closedAllDay(hours, weekdayOn(day))) return null
  let nearest: number | null = null
  for (let step = 1; step < trip.days; step += 1) {
    for (const other of [day + step, day - step]) {
      if (other < 1 || other > trip.days || !hours?.[weekdayOn(other)]?.length) continue
      if (isFree(other)) return other
      nearest ??= other
    }
  }
  return nearest
}

/** What Add hours starts a day's next opening on: an hour after the last closing, for three hours, inside the day. */
export function nextOpening(lastClose: string) {
  const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`
  const open = Math.min(minutesOf(lastClose) + 60, 23 * 60)
  return { open: clock(open), close: clock(Math.min(open + 180, 24 * 60 - 1)) }
}

/** "9:00 AM to 5:00 PM", "Closed", or two spans joined: one line per weekday that is set, for the right panel. `index` is 0 for Sunday. */
export function hoursLines(hours: OpeningHours) {
  // Stored Sunday first, and listed Monday first like every week in Travel.
  return [1, 2, 3, 4, 5, 6, 0].flatMap((weekday) => {
    const spans = hours[weekday]
    return spans
      ? [
          {
            index: weekday,
            weekday: WEEKDAY_NAME[weekday],
            text:
              spans.length === 0
                ? "Closed"
                : spans
                    .map((span) =>
                      span.open === "00:00" && span.close === "23:59"
                        ? "Open 24 hours"
                        : `${formatTime(span.open)} to ${formatTime(span.close)}`
                    )
                    .join(", "),
          },
        ]
      : []
  })
}
