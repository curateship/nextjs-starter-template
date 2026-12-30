import type { BuiltinType } from "@/lib/travel/activity-types"
import { clashes, nextFreeTime, type DayHours, type Span } from "@/lib/travel/day-times"

/**
 * The time a place gets on a day when nobody clicked one (Travel features 11,
 * shared rule 5). A restaurant goes at lunch or dinner (Tyler, 29 Dec 2026:
 * "12:00 PM and 6:00 PM", whichever is free), a hotel has nights and no time,
 * and anything else takes the day's next free time.
 */

/** In minutes after midnight. */
const MEALS = [12 * 60, 18 * 60] as const
/** A place just added has no length, and counts as an hour. */
const HOUR = 60

type Builtin = BuiltinType | null | undefined

/** `now` is how far into the day it is when the day is today, and null on any other. A full day gives none. */
export function placeTime(builtin: Builtin, taken: readonly Span[], hours: DayHours, now: number | null = null): number | null {
  if (builtin === "hotel") return null
  const from = now ?? undefined
  if (builtin !== "food") return nextFreeTime(taken, hours, null, from)
  const isFree = (time: number) =>
    time >= Math.max(hours.start, now ?? 0) &&
    time + HOUR <= hours.end &&
    !clashes({ start: time - hours.gap, end: time + HOUR + hours.gap }, taken)
  const [, dinner] = MEALS
  return MEALS.find(isFree) ?? nextFreeTime(taken, hours, null, Math.max(dinner, now ?? 0)) ?? nextFreeTime(taken, hours, null, from)
}

/** A time for each of several added together, each seeing the ones before it. */
export function placeTimes(builtins: readonly Builtin[], taken: readonly Span[], hours: DayHours, now: number | null = null): (number | null)[] {
  const busy = [...taken]
  return builtins.map((builtin) => {
    const time = placeTime(builtin, busy, hours, now)
    if (time !== null) busy.push({ start: time, end: time + HOUR })
    return time
  })
}
