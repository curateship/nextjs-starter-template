import { minutesOf } from "@/lib/travel/board"
import { timeOfMinutes } from "@/lib/travel/day-hours"
import { freeStretches, hoursOfTrip, takenSpan, type Span } from "@/lib/travel/day-times"
import type { TripRepeats } from "@/lib/travel/repeat-cards"

/**
 * The free time on a trip's days, and fitting AI's ideas into it, for Fill
 * this day (More Travel features part 6; Tyler: "Timed, in the gaps"), Fill
 * every gap and Draft a plan. Pure, so the dropdown lists the same days the
 * server fills, and the fitting can be tested without an AI.
 */

/** The most days one draft plans, which keeps the answer, and its cost, bounded. */
export const DRAFT_DAYS_MAX = 14
/** The most places one Suggest more with AI brings back. */
export const SUGGESTED_MAX = 5
/** How many activities a person can ask for on a day (Travel features 9, part 154). */
export const FILL_COUNTS = [1, 2, 3, 4] as const
/** A gap shorter than this isn't worth filling. */
const SMALLEST_FILL_GAP = 45
/** A card cut to fit its gap must still last this long, or it is dropped. */
const SHORTEST_FILL = 30
const DAY_MINUTES = 24 * 60

type TimedCard = { startTime: string | null; durationMinutes: number | null }

/** The gaps of 45 minutes or more between a day's timed cards, in the day's own hours (Travel features 9, part 151). A stay's check-in is a card like the rest. */
export function freeWindows(cards: readonly TimedCard[], hours: Span & { gap?: number }): Span[] {
  const taken = cards.flatMap(({ startTime, durationMinutes }) => takenSpan({ startTime, durationMinutes }) ?? [])
  return freeStretches(taken, hours).filter(({ start, end }) => end - start >= SMALLEST_FILL_GAP)
}

/** The repeats that take time on a day. One that can be booked over takes none (Travel features 9, part 129). */
const busyRepeats = (repeats: Pick<TripRepeats, "on">, day: number) => repeats.on(day).filter((card) => !card.repeat.bookOver)

/**
 * Every day of the trip as the AI may fill it. `planned` is whether it has an
 * activity: a day with only repeats is an empty one (part 155). `cards` are
 * its activities and its repeats, and `windows` its free time around them.
 */
export function daysToFill<T extends TimedCard & { day: number | null }>(
  trip: Parameters<typeof hoursOfTrip>[0] & { days: number },
  cards: readonly T[],
  repeats: Pick<TripRepeats, "on">
) {
  const { on: hoursOn } = hoursOfTrip(trip)
  return Array.from({ length: trip.days }, (_, index) => {
    const day = index + 1
    const own = cards.filter((card) => card.day === day)
    const all = [...own, ...busyRepeats(repeats, day)]
    return { day, planned: own.length > 0, cards: all, windows: freeWindows(all, hoursOn(day)) }
  })
}

/** The days ticked at first: the next 14 from today, or from the trip's start while it isn't on. */
export const firstTicked = (days: readonly number[], today: number | null) => days.filter((day) => day >= (today ?? 1)).slice(0, DRAFT_DAYS_MAX)

/** 1470 minutes as "00:30 the next day", and midnight at the end of a day as "24:00". */
const clock = (minutes: number) => (minutes > DAY_MINUTES ? `${timeOfMinutes(minutes - DAY_MINUTES)} the next day` : timeOfMinutes(minutes))

/** "09:00 to 11:30", for telling the AI where the gaps are. */
export function windowText(window: Span) {
  return `${clock(window.start)} to ${clock(window.end)}`
}

/** Where a time the AI gave starts, in minutes, inside one of the gaps: "00:30" is that night's on a day that runs past midnight. Undefined outside them all. */
const startIn = (time: string, windows: readonly Span[]) =>
  [minutesOf(time), minutesOf(time) + DAY_MINUTES].find((start) => windows.some((gap) => start >= gap.start && start < gap.end))

/**
 * The AI's ideas that fit the gaps, earliest first. An idea must start inside
 * a gap; one that runs past the gap's end is cut to fit, and dropped when
 * less than 30 minutes would be left. Ideas never overlap each other: each
 * one placed takes its time out of the gap. An idea with no start time or no
 * length is dropped.
 */
export function fitIntoWindows<T extends TimedCard>(ideas: readonly T[], windows: readonly Span[]): T[] {
  const open = windows.map((window) => ({ ...window }))
  const fitted: T[] = []
  const timed = ideas
    .flatMap((idea) => {
      const start = idea.startTime === null ? undefined : startIn(idea.startTime, windows)
      return start === undefined || idea.durationMinutes === null ? [] : { idea, start, minutes: idea.durationMinutes }
    })
    .sort((a, b) => a.start - b.start)
  for (const { idea, start, minutes } of timed) {
    const window = open.find((gap) => start >= gap.start && start < gap.end)
    if (!window) continue
    const length = Math.min(minutes, window.end - start)
    if (length < minutes && length < SHORTEST_FILL) continue
    fitted.push({ ...idea, startTime: timeOfMinutes(start), durationMinutes: length })
    window.start = start + length
  }
  return fitted
}

/**
 * The same for a whole day the AI drafts, in the AI's own order. There an idea
 * with no time stays as it is, to be given one there, and so does one with no
 * length that starts in a gap.
 */
export function fitDayPlan<T extends TimedCard>(ideas: readonly T[], windows: readonly Span[]): T[] {
  const fitted = new Map(fitIntoWindows(ideas.map((idea, at) => ({ ...idea, at })), windows).map((idea) => [idea.at, idea]))
  return ideas.flatMap((idea, at) => {
    if (idea.startTime === null) return idea
    const start = startIn(idea.startTime, windows)
    if (start !== undefined && idea.durationMinutes === null) return { ...idea, startTime: timeOfMinutes(start) }
    const placed = fitted.get(at)
    return placed ? { ...idea, startTime: placed.startTime, durationMinutes: placed.durationMinutes } : []
  })
}
