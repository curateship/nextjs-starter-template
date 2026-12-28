import { dateOfDay, MONTH_NAMES, weekday } from "@/lib/travel/dates"

/** Which week of the trip a day is in. Week 1 has Day 1 in it, and each Monday starts the next. */
const weekOf = (day: number, startWeekday: number) => Math.floor((day - 1 + ((startWeekday + 6) % 7)) / 7) + 1

/**
 * "Week 3 · January" before each Monday on the Board (Travel features 9, part
 * 95), by the day it goes before. With a Monday left out, as one with nothing
 * on it can be, it goes before the first day of its week that shows. The first
 * day on the Board has one only when it is a Monday. A trip with no dates has
 * no weeks.
 */
export function weekMarks(showing: readonly number[], startDate: string | null): ReadonlyMap<number, string> {
  const marks = new Map<number, string>()
  if (!startDate) return marks
  const start = weekday(startDate)
  showing.forEach((day, index) => {
    const date = dateOfDay(startDate, day)!
    const week = weekOf(day, start)
    const starts = index === 0 ? weekday(date) === 1 : week !== weekOf(showing[index - 1], start)
    if (starts) marks.set(day, `Week ${week} · ${MONTH_NAMES[Number(date.split("-")[1]) - 1]}`)
  })
  return marks
}
