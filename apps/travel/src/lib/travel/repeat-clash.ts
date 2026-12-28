import { minutesOf } from "@/lib/travel/board"
import { clashes, nextFreeTime, takenSpan, type DayHours, type Span } from "@/lib/travel/day-times"
import { timeOfMinutes } from "@/lib/travel/day-hours"
import type { RepeatRun } from "@/lib/travel/repeats"
import type { ClashDays } from "@/lib/travel/repeat-schemas"

/** Where a repeat meets what is already planned, and the answers to it (Travel features 9, parts 19 and 20). */

/** The runs that meet something. A day with its own time was set by hand, so it isn't asked about. */
export function clashingRuns(runs: readonly RepeatRun[], taken: (day: number) => readonly Span[], firstOpenDay = 1): RepeatRun[] {
  return runs.filter((run) => {
    const span = run.changed || run.done || run.day < firstOpenDay ? null : takenSpan(run)
    return span !== null && clashes(span, taken(run.day))
  })
}

/** "Skip those days". */
export const skipClashes = (runs: readonly RepeatRun[]): ClashDays => runs.map(({ day, slot }) => ({ day, slot, skip: "hand" as const }))

/** "Move to the next free time": each day's next one from the repeat's own time on, and a skip where the day has no room. */
export function moveClashes(
  clashing: readonly RepeatRun[],
  runs: readonly RepeatRun[],
  taken: (day: number) => readonly Span[],
  hours: (day: number) => DayHours
): ClashDays {
  const moved = new Map<number, Span[]>()
  return clashing.map((run) => {
    const { day, slot, durationMinutes } = run
    // The repeat's other times on the day hold theirs, the ones just moved included.
    const others = runs.filter((each) => each.day === day && each.slot !== slot && !clashing.includes(each)).flatMap((each) => takenSpan(each) ?? [])
    const start = nextFreeTime([...taken(day), ...others, ...(moved.get(day) ?? [])], hours(day), durationMinutes, minutesOf(run.startTime!))
    if (start === null) return { day, slot, skip: "hand" as const }
    const ownTime = { startTime: timeOfMinutes(start), durationMinutes }
    moved.set(day, [...(moved.get(day) ?? []), takenSpan({ ...run, ...ownTime })!])
    return { day, slot, ownTime }
  })
}
