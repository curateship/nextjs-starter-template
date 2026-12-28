import type { BuiltinType } from "@/lib/travel/activity-types"
import { minutesOf } from "@/lib/travel/board"
import { timeOfMinutes } from "@/lib/travel/day-hours"
import { nextFreeTime, type DayHours, type Span } from "@/lib/travel/day-times"
import type { RepeatPattern } from "@/lib/travel/typed-times"
import { WORKDAYS } from "@/lib/travel/repeat-rules"

/** The repeats New activity has ready (Travel features 9, part 48). One fills the form, and nothing is made until Create activity. */
export type RepeatStart = { name: string; startTime: string; durationMinutes: number; workdays?: boolean; builtin?: BuiltinType }

export const REPEAT_STARTS: readonly RepeatStart[] = [
  { name: "Breakfast", startTime: "08:00", durationMinutes: 30, builtin: "food" },
  { name: "Lunch", startTime: "12:00", durationMinutes: 60, builtin: "food" },
  { name: "Gym", startTime: "18:00", durationMinutes: 60 },
  { name: "Work", startTime: "09:00", durationMinutes: 240, workdays: true, builtin: "work" },
]

/** Work is on weekdays, or every day on a trip with no dates, which has none. */
export const startPattern = ({ workdays }: RepeatStart, dated: boolean): RepeatPattern =>
  workdays && dated ? { kind: "weekdays", weekdays: [...WORKDAYS], every: 2 } : { kind: "daily", weekdays: [], every: 2 }

/** Its own time, or the day's first free one when that is outside the day's hours. */
export function startWithin({ startTime, durationMinutes }: RepeatStart, taken: readonly Span[], hours: DayHours): string | null {
  const minutes = minutesOf(startTime)
  if (minutes >= hours.start && minutes < hours.end) return startTime
  const free = nextFreeTime(taken, hours, durationMinutes)
  return free === null ? null : timeOfMinutes(free)
}
