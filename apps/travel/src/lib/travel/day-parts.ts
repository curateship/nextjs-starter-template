import { minutesInto, todaysDay } from "@/lib/travel/dates"
import { timeOfMinutes } from "@/lib/travel/day-hours"
import { cardsOfRow, freeMinutes, type DayHours, type DayRow, type Span } from "@/lib/travel/day-times"
import { DAY_PARTS, PART_STARTS, partOfTime, type DayPart } from "@/lib/travel/rules"

/**
 * The headings over the parts of a day on the Board, which fold what is under
 * them (Travel features 9, part 87).
 */

/** A part of the day's heading. Folded, it says what is under it. */
export type PartRow = {
  kind: "part"
  part: DayPart
  folded: boolean
  /** How many activities are under it, repeats counted. */
  count: number
  /** The free minutes left in it. */
  free: number
  /** Its first free time, which a card let go on a folded one gets. */
  firstTime: number | null
}

export type BoardRow<T> = DayRow<T> | PartRow

/** One part of one day, such as Day 3's afternoon. */
export type PartOfDay = { day: number; part: DayPart }

/** The part of a trip's day it is right now, by the trip's own clock, or null when the trip isn't on. */
export function partNow(trip: { startDate: string | null; days: number; timeZone: string | null }, at: Date = new Date()): PartOfDay | null {
  const day = todaysDay(trip, at)
  const minutes = day && minutesInto(trip, day, 0, at)
  return day === null || minutes === null ? null : { day, part: partOfTime(timeOfMinutes(minutes)) }
}

/** Where a part of the day starts and ends, in minutes after the day's midnight. Night runs on past the next one. */
function spanOfPart(part: DayPart): Span {
  const next = DAY_PARTS[DAY_PARTS.indexOf(part) + 1]
  return { start: PART_STARTS[part], end: next ? PART_STARTS[next] : Infinity }
}

/**
 * The lines a day draws, from the ones it has. Only a folded part leaves its
 * times out. Today lists the ones already gone too, and so does Compact cards
 * (Tyler, 27 Dec 2026: "Why do I have to click on this to open the times", then
 * "why is today col different"). `keep` are times with something being typed on
 * them, which keep their part open.
 */
export function boardRows<T>(
  rows: readonly DayRow<T>[],
  {
    hours,
    taken,
    isFolded,
    keep = [],
  }: {
    hours: DayHours
    /** The time something is on, for the free time a folded part says. */
    taken: readonly Span[]
    isFolded: (part: DayPart) => boolean
    keep?: readonly number[]
  }
): BoardRow<T>[] {
  return [-1, ...DAY_PARTS.keys()].flatMap((at): BoardRow<T>[] => {
    const own = rows.filter((row) => row.part === at)
    const part = DAY_PARTS[at]
    const count = own.flatMap((row) => cardsOfRow(row)).length
    const times = own.flatMap((row) => (row.kind === "times" ? row.times : []))
    if (!part || (count === 0 && times.length === 0)) return own
    const { start, end } = spanOfPart(part)
    const inside = { start: Math.max(start, hours.start), end: Math.min(end, hours.end) }
    const free = freeMinutes(taken, { ...inside, gap: hours.gap })
    // Something being typed keeps its part open, or the words would go out of sight.
    const folded = isFolded(part) && !times.some((minutes) => keep.includes(minutes))
    return [{ kind: "part", part, folded, count, free, firstTime: times[0] ?? null }, ...(folded ? [] : own)]
  })
}
