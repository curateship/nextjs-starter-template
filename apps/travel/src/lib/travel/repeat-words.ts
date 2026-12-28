import { formatTime } from "@/lib/travel/board"
import { weekday } from "@/lib/travel/dates"
import type { RepeatCard } from "@/lib/travel/repeat-cards"
import { WORKDAYS, type RepeatRule } from "@/lib/travel/repeat-rules"
import type { LeftOut, Repeat } from "@/lib/travel/repeats"
import { weekToShow } from "@/lib/travel/trip-weeks"

/** How a repeat's days read (Travel features 9, stage 2). */

/** Monday first, as a week starts there on the trip. 0 is Sunday. */
export const WEEK: readonly { value: number; short: string; long: string }[] = [
  { value: 1, short: "Mon", long: "Monday" },
  { value: 2, short: "Tue", long: "Tuesday" },
  { value: 3, short: "Wed", long: "Wednesday" },
  { value: 4, short: "Thu", long: "Thursday" },
  { value: 5, short: "Fri", long: "Friday" },
  { value: 6, short: "Sat", long: "Saturday" },
  { value: 0, short: "Sun", long: "Sunday" },
]

/** "Mon, Wed and Fri". */
export function listOf(words: readonly string[]) {
  return words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`
}

export const isWorkdays = (weekdays: readonly number[]) => weekdays.length === WORKDAYS.length && WORKDAYS.every((day) => weekdays.includes(day))

/** "Every day", "Weekdays", "Every other Mon and Wed", "Every 3 days", "3 times a week" or "Its own days". */
export function kindWords({ kind, weekdays, everyOther, every, perWeek }: Pick<RepeatRule, "kind" | "weekdays" | "everyOther" | "every" | "perWeek">) {
  if (kind === "every") return `Every ${every} days`
  if (kind === "weekly") return perWeek === 1 ? "Once a week" : `${perWeek} times a week`
  if (kind === "daily") return "Every day"
  if (kind === "days") return "Its own days"
  const days = isWorkdays(weekdays) ? "weekdays" : listOf(WEEK.filter((each) => weekdays.includes(each.value)).map((each) => each.short))
  if (everyOther) return days === "weekdays" ? "Weekdays, every other week" : `Every other ${days}`
  return days === "weekdays" ? "Weekdays" : days
}

/** "Day 3 to Day 20", "from Day 3", "until Day 20", "10 times", or null for the whole trip. */
export function stretchWords({ from, to, after }: Pick<RepeatRule, "from" | "to" | "after">) {
  const days = from !== null && to !== null ? `Day ${from} to Day ${to}` : from !== null ? `from Day ${from}` : to !== null ? `until Day ${to}` : null
  return [days, after !== null ? (after === 1 ? "once" : `${after} times`) : null].filter(Boolean).join(", ") || null
}

/** "Days 9, 12, 30 and 57 more": the days themselves up to `most`. */
export function dayNumbers(days: readonly number[], most = 3) {
  if (days.length === 1) return `Day ${days[0]}`
  if (days.length <= most + 1) return `Days ${listOf(days.map(String))}`
  return `Days ${days.slice(0, most).join(", ")} and ${days.length - most} more`
}

/** "4 of 10" on a day of a repeat that stops after a number of times (part 116). */
export const nthWords = ({ repeat, run }: Pick<RepeatCard, "repeat" | "run">) =>
  run && repeat.rule.after !== null ? `${run.nth} of ${repeat.rule.after}` : null

/** "0 of 3 this week", and before the trip "0 of 3 in the week of 21 Dec" (part 117). */
export function perWeekWords(repeat: Pick<Repeat, "rule">, runs: readonly { day: number | null }[], trip: Parameters<typeof weekToShow>[0], at?: Date) {
  const { perWeek } = repeat.rule
  const countIn = ({ from, to }: { from: number; to: number }) => runs.filter(({ day }) => day! >= from && day! <= to).length
  const week = weekToShow(trip, (each) => countIn(each) >= perWeek, at)
  const count = `${countIn(week)} of ${perWeek}`
  return week.now ? `${count} this week` : `${count} ${trip.startDate ? "in" : "on"} ${week.name}`
}

/** Why it isn't on a day, after "Day 9 " in its panel's list and after "Not on Day 9: ". */
const WHY: Record<LeftOut["why"], string> = {
  hand: "skipped by hand",
  card: "a card of its own",
  booked: "something else is on then",
  off: "switched off",
  holiday: "a public holiday",
  flight: "a flight day",
  closed: "its place is closed",
  city: "spent somewhere else",
  rain: "rain",
}
export const whyWords = ({ why, rain }: Pick<LeftOut, "why" | "rain">) => (why === "rain" && rain !== null ? `${rain}% rain` : WHY[why])

/** The weekday of a trip's day, for a rule that starts with that day ticked. */
export const weekdayOf = (date: string | null) => (date ? weekday(date) : null)

/** "Every day, from Day 3 · 1:00 PM", for a list of repeats. A repeat cut in two says both its times. */
export function repeatLine(halves: readonly { rule: RepeatRule }[]) {
  const { rule } = halves.at(-1)!
  const times = [...new Set(halves.flatMap((half) => half.rule.times.flatMap((time) => (time.startTime ? formatTime(time.startTime) : []))))]
  return [[kindWords(rule), stretchWords(rule)].filter(Boolean).join(", "), times.join(", ")].filter(Boolean).join(" · ")
}
