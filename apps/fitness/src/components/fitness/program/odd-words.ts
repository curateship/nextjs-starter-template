import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { dateThisWeek } from "@/components/fitness/program/day-groups"
import type { CalendarDay, WeekDay } from "@/lib/api/fitness/programs"
import { formatDay, type Day } from "@/lib/fitness/dates"
import { isLightNow } from "@/lib/fitness/light-week"

/**
 * What this week has on a weekday that the plan doesn't say (Tyler, 1 Jan
 * 2027, part 8): "Light week", "Paused", "Skipped today", "Moved to Thu, Jan
 * 7", or the name of something extra on that date. The plan itself is always
 * the weekday's own; one date is moved on the Calendar.
 */
export function oddWords(
  page: ProgramViewProps["page"],
  weekday: number,
  day: WeekDay | null,
  onDate: CalendarDay | undefined,
  movedFrom: ReadonlyMap<Day, CalendarDay>
): string[] {
  const date = dateThisWeek(page.today, weekday)
  const words: string[] = []
  if (day && isLightNow(page)) words.push("Light week")
  const moved = movedFrom.get(date)
  if (day && moved && moved.dayId === day.id) words.push(`Moved to ${formatDay(moved.day)}`)
  const own = onDate && onDate.dayId === day?.id && !onDate.extra
  if (onDate && !own) words.push(onDate.extra ? `Extra: ${onDate.dayName}` : `${onDate.dayName} is on this date`)
  if (onDate?.status === "paused" || (page.pause && date >= page.pause.fromDay && (!page.pause.untilDay || date <= page.pause.untilDay))) {
    words.push("Paused")
  } else if (onDate?.status === "skipped") {
    words.push(date === page.today ? "Skipped today" : "Skipped")
  }
  return words
}
