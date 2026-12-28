import { dateOfDay, MONTH_NAMES, weekday, WEEKDAY_NAMES } from "@/lib/travel/dates"

/**
 * The days a few typed letters or numbers mean, best first (Travel features 9,
 * part 97): "14 Jan", "jan 14", "14", "Mon" or "day 14". A number alone is
 * that day of the trip first, then that date of any month, then the days it is
 * the start of, so the list narrows as it is typed. Nothing typed is every day.
 */
export function findDays(typed: string, days: readonly number[], startDate: string | null): number[] {
  const words = typed.toLowerCase().match(/[a-z]+|\d+/g) ?? []
  if (words.length === 0) return [...days]
  const saysDay = words[0] === "day"
  const asked = saysDay ? words.slice(1) : words
  if (asked.length === 0) return [...days]

  const dated = days.map((day) => {
    const date = dateOfDay(startDate, day)
    if (!date) return { day, names: [], dateOfMonth: null }
    const [, month, dateOfMonth] = date.split("-").map(Number)
    return { day, names: [WEEKDAY_NAMES[weekday(date)], MONTH_NAMES[month - 1]], dateOfMonth }
  })
  if (asked.length === 1 && /^\d+$/.test(asked[0])) {
    const number = Number(asked[0])
    const lots = [
      dated.filter(({ day }) => day === number),
      saysDay ? [] : dated.filter(({ dateOfMonth }) => dateOfMonth === number),
      dated.filter(({ day }) => String(day).startsWith(String(number))),
    ]
    return [...new Set(lots.flat().map(({ day }) => day))]
  }
  return dated
    .filter(({ names, dateOfMonth }) =>
      asked.every((word) => (/^\d+$/.test(word) ? dateOfMonth === Number(word) : names.some((name) => name.toLowerCase().startsWith(word))))
    )
    .map(({ day }) => day)
}
