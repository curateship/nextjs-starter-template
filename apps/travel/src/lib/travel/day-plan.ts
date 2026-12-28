import { formatMinutes } from "@/lib/travel/board"
import { clashes, freeTimes, nextFreeTime, takenSpan, type DayHours, type Span } from "@/lib/travel/day-times"
import type { DrawnCard, TripRepeats } from "@/lib/travel/repeat-cards"

/**
 * What is on at each time of a day, by name, for every box that takes a time
 * (Travel features 9, stage 3): the list of start times, "Overlaps Lunch by
 * 30m", "Until 1:00 PM" and the next free time.
 */

export type Taken = Span & { id: string; title: string }

/**
 * The time taken on a day by its cards and its repeats, by the clock. `but` leaves one card out, or every half of one
 * repeat. A repeat that can be booked over takes none.
 */
export function takenOn(
  day: number,
  cards: readonly Pick<DrawnCard, "id" | "title" | "day" | "startTime" | "durationMinutes" | "nights">[],
  repeats: Pick<TripRepeats, "on">,
  { but }: { but?: string | null } = {}
): Taken[] {
  return [
    ...cards.filter((card) => card.day === day && card.id !== but),
    ...repeats.on(day).filter((card) => card.repeat.seriesId !== but && !card.repeat.bookOver),
  ]
    .flatMap((card) => {
      const span = takenSpan(card)
      return span ? { ...span, id: card.id, title: card.title } : []
    })
    .sort((a, b) => a.start - b.start)
}

/** "Overlaps Lunch by 30m", with every one it meets up to two. Null when it meets none. */
export function overlapLine(span: Span | null, taken: readonly Taken[]): string | null {
  const met = span ? taken.filter((other) => clashes(span, [other])) : []
  if (!span || !met.length) return null
  const by = (other: Taken) => `${other.title} by ${formatMinutes(Math.min(span.end, other.end) - Math.max(span.start, other.start))}`
  const [first, second, ...more] = met
  if (!second) return `Overlaps ${by(first)}`
  return `Overlaps ${by(first)} and ${more.length ? `${more.length + 1} more` : by(second)}`
}

/** What starts next after a time, for "Until 1:00 PM". */
export const nextAfter = (start: number, taken: readonly Taken[]): Taken | null => taken.find((other) => other.start > start) ?? null

export type ListedTime = { minutes: number; taken: boolean }

/** Every time of a day's hours, and whether something is on then. */
export function listedTimes(taken: readonly Span[], hours: DayHours): ListedTime[] {
  const free = new Set(freeTimes(taken, hours))
  return freeTimes([], hours).map((minutes) => ({ minutes, taken: !free.has(minutes) }))
}

/** The next free time from a time on, or the day's first when nothing is free after it. */
export const nextOrFirst = (taken: readonly Span[], hours: DayHours, from: number) =>
  nextFreeTime(taken, hours, null, from) ?? nextFreeTime(taken, hours, null)
