import { minutesOf, partOfCard, sortColumn, type BoardActivity } from "@/lib/travel/board"
import { dateOfDay, weekday } from "@/lib/travel/dates"
import { timeOfMinutes } from "@/lib/travel/day-hours"
import { DAY_PARTS, partOfTime, readTripHours, type DayInfo, type HoursSpan, type TripHours } from "@/lib/travel/rules"

/**
 * The half-hour times a day lists on the Board, and where its cards sit among
 * them (Travel features 9, part 1; Tyler, 27 Dec 2026: "List the times in 30
 * minute increments like 8:00 AM, 8:30 AM and I can click on the time to add
 * an activity"). Pure, so the rules can be tested without a screen.
 *
 * Everything is in minutes after the day's own midnight. A time after the next
 * midnight is past 1440, so 12:30 AM at the foot of a long day is 1470.
 */

const DAY_MINUTES = 24 * 60
/** A card with no length holds this long, as the Day tab draws it and the AI counts it. */
const NO_LENGTH_MINUTES = 60
/** A time with less room than this before the next card isn't listed. */
const LEAST_ROOM = 15

export type Span = { start: number; end: number }
/** The hours one day uses, the minutes from one of its times to the next, and the minutes kept free around a card. */
export type DayHours = Span & Pick<TripHours, "step" | "gap">

/** From and To as minutes. */
export function spanOfHours({ from, to }: HoursSpan): Span {
  const start = minutesOf(from)
  const end = to === "00:00" ? DAY_MINUTES : minutesOf(to)
  return { start, end: end > start ? end : end + DAY_MINUTES }
}

type HoursTrip = { startDate: string | null; hours?: unknown; dayInfo?: readonly DayInfo[] }

/**
 * The hours of each of a trip's days (Travel features 9, parts 74 and 75): a
 * day's own win, then Saturday's and Sunday's when the trip has some, then the
 * trip's. The trip's are read once, however many days are asked for.
 */
export function hoursOfTrip(trip: HoursTrip) {
  const { weekend, from, to, step, gap } = readTripHours(trip)
  /** What a day has with none of its own. */
  const usual = (day: number): HoursSpan => {
    const date = weekend && dateOfDay(trip.startDate, day)
    return date && [0, 6].includes(weekday(date)) ? weekend : { from, to }
  }
  /** A day's own, or null when they are what it would have anyway (part 82). */
  const own = (day: number): HoursSpan | null => {
    const hours = trip.dayInfo?.[day - 1]?.hours
    return hours && !sameHours(hours, usual(day)) ? hours : null
  }
  return {
    usual,
    own,
    /** The hours to plan a day in. Ideas, with no day, has the trip's. */
    on: (day: number | null): DayHours => ({ ...spanOfHours(day === null ? { from, to } : (own(day) ?? usual(day))), step, gap }),
  }
}

export const sameHours = (a: HoursSpan, b: HoursSpan) => a.from === b.from && a.to === b.to

/** The two ends of a day's hours. */
export type DayEdge = "start" | "end"

/**
 * Where a day would start or end with that end of it pulled down `lines` of its times, or up for fewer than none (part
 * 81). At least one time stays. It starts no earlier than midnight, and no more than 24 hours before its end. It ends no
 * later than the next midnight, unless it already did.
 */
export function pulledEdge({ start, end, step }: DayHours, edge: DayEdge, lines: number) {
  if (edge === "end") return Math.min(Math.max(end, DAY_MINUTES), Math.max(start + step, end + lines * step))
  // On the same minutes of the hour as the day's own times, and before midnight, since that is where a day can start.
  const least = -Math.floor((start - Math.max(0, end - DAY_MINUTES)) / step)
  const most = Math.ceil((Math.min(end, DAY_MINUTES) - start) / step) - 1
  return start + Math.min(most, Math.max(least, lines)) * step
}

type TimedCard = Pick<BoardActivity, "startTime" | "durationMinutes"> & { nights?: number | null }

/** The part of the day a card takes, or null for one with no time and for a stay, whose nights aren't hours of the day. */
export function takenSpan(card: TimedCard): Span | null {
  if (!card.startTime || card.nights) return null
  const start = minutesOf(card.startTime)
  return { start, end: start + (card.durationMinutes ?? NO_LENGTH_MINUTES) }
}

/** The times that are free: inside the hours, outside every card, with 15 minutes or more before the next one. */
export function freeTimes(taken: readonly Span[], { start, end, step, gap }: DayHours): number[] {
  const busy = taken.map((span) => ({ start: span.start - gap, end: span.end + gap }))
  const times: number[] = []
  for (let time = start; time < end; time += step) {
    if (busy.every((span) => span.end <= time || span.start >= time + LEAST_ROOM)) times.push(time)
  }
  return times
}

/** The stretches of a day's hours with nothing on, each 15 minutes or longer (Travel features 9, part 136). */
export function freeStretches(taken: readonly Span[], { start, end, gap = 0 }: Span & { gap?: number }): Span[] {
  const stretches: Span[] = []
  let from = start
  const busy = taken.map((span) => ({ start: span.start - gap, end: span.end + gap })).sort((a, b) => a.start - b.start)
  for (const span of [...busy, { start: end, end }]) {
    const until = Math.min(span.start, end)
    if (until - from >= LEAST_ROOM) stretches.push({ start: from, end: until })
    from = Math.max(from, span.end)
  }
  return stretches
}

/** A day's free time added up, one number for the Calendar, Filter and the box under a day's bar (part 139). */
export const freeMinutes = (taken: readonly Span[], hours: Span & { gap?: number }) =>
  freeStretches(taken, hours).reduce((sum, { start, end }) => sum + end - start, 0)

/**
 * A day's rows on the List with its free time among them (part 136). A stretch goes under the last thing that starts
 * before it, so the rows with no time stay where they are.
 */
export function withFreeTime<T extends { startTime: string | null }>(rows: readonly T[], stretches: readonly Span[]): (T | Span)[] {
  const drawn: (T | Span)[] = [...rows]
  for (const stretch of stretches) {
    const startsBefore = (row: T | Span) => ("startTime" in row ? row.startTime !== null && minutesOf(row.startTime) <= stretch.start : row.start < stretch.start)
    let at = 0
    drawn.forEach((row, index) => {
      if (startsBefore(row)) at = index + 1
    })
    drawn.splice(at, 0, stretch)
  }
  return drawn
}

/**
 * What is free from a time on (Travel features 9, part 152): up to the next thing on, or to the end of the day's hours,
 * or to midnight for a time after them. Null when something is on then, or starts within 15 minutes.
 */
export function roomFrom(start: number, taken: readonly Span[], { end: hoursEnd, gap = 0 }: Span & { gap?: number }): Span | null {
  if (taken.some((span) => span.start <= start && start < span.end)) return null
  const last = start < hoursEnd ? hoursEnd : Math.max(DAY_MINUTES, start + NO_LENGTH_MINUTES)
  const end = Math.min(last, ...taken.filter((span) => span.start > start).map((span) => span.start - gap))
  return end - start < LEAST_ROOM ? null : { start, end }
}

/** Whether something is on at the same time as another. One ending as the other starts is not. */
export const clashes = (span: Span, taken: readonly Span[]) => taken.some((other) => span.start < other.end && other.start < span.end)

/**
 * The next free time with room for something this long: the first one listed from `from` on that ends inside the
 * day's hours and before the next card. Null with none.
 */
export function nextFreeTime(taken: readonly Span[], hours: DayHours, length: number | null, from = hours.start): number | null {
  const { gap } = hours
  const minutes = length ?? NO_LENGTH_MINUTES
  const fits = (time: number) => time + minutes <= hours.end && !clashes({ start: time - gap, end: time + minutes + gap }, taken)
  return freeTimes(taken, hours).find((time) => time >= from && fits(time)) ?? null
}

/**
 * A card, the cards at one time that are as tall as the times they take, a run of free times with no card between them,
 * or the bar at an end of the day's hours that is pulled.
 * `part` is its place in `DAY_PARTS`, or -1 for a card with no time and no part of the day.
 */
export type DayRow<T> = { part: number } & (
  | { kind: "card"; card: T }
  | { kind: "blocks"; cards: T[] }
  | { kind: "times"; times: number[] }
  | { kind: "edge"; edge: DayEdge }
)

/** The cards on a line of a day, none on one of its times. */
export const cardsOfRow = <T>(row: { kind: string } | DayRow<T>): readonly T[] =>
  "card" in row ? [row.card] : "cards" in row ? row.cards : []

/** Where something at these minutes sits in its day. After the next midnight it is still that night. */
const partRankOf = (minutes: number) => DAY_PARTS.indexOf(partOfTime(timeOfMinutes(minutes)))

/**
 * A day that lists its times, from the top: cards with no time and no part of
 * the day (Tyler, 27 Dec 2026: "Top of the day"), then each part in turn, its
 * cards with no time first, then its times and timed cards by the clock. Cards
 * that tie keep the order they came in. A card outside the hours still shows,
 * in clock order. `edges` are the day's hours when they can be pulled, for a
 * bar just before the first time and one just after the last. With `byPart` a
 * run of times ends with its part of the day, for the heading over the next one.
 * A timed card that `fills` says is as tall as its time is a block, and those
 * that overlap are one row, in the part of the day the first of them starts in.
 */
export function dayRows<T extends BoardActivity>(
  cards: readonly T[],
  times: readonly number[],
  { byPart = false, edges, fills }: { byPart?: boolean; edges?: Span; fills?: (card: T) => boolean } = {}
): DayRow<T>[] {
  // Between two times, and in the part of the day of the one it is beside.
  const bars = edges
    ? [
        { part: partRankOf(edges.start), minutes: edges.start - 0.5, card: null, edge: "start" as const },
        { part: partRankOf(edges.end - 1), minutes: edges.end - 0.5, card: null, edge: "end" as const },
      ]
    : []
  const items = [
    ...cards.map((card) => {
      const part = partOfCard(card)
      const minutes = card.startTime ? minutesOf(card.startTime) : -1
      return { part: part ? DAY_PARTS.indexOf(part) : -1, minutes, card, edge: null }
    }),
    ...bars,
    ...times.map((minutes) => ({ part: partRankOf(minutes), minutes, card: null, edge: null })),
  ].sort((a, b) => a.part - b.part || a.minutes - b.minutes)
  const rows: DayRow<T>[] = []
  // The last blocks drawn, and when the last of them ends.
  let blocks: { cards: T[]; end: number } | null = null
  for (const { part, card, minutes, edge } of items) {
    const last = rows.at(-1)
    const span = card && fills?.(card) ? takenSpan(card) : null
    if (card && span && blocks && span.start < blocks.end) {
      blocks.cards.push(card)
      blocks.end = Math.max(blocks.end, span.end)
    } else if (card && span) {
      blocks = { cards: [card], end: span.end }
      rows.push({ part, kind: "blocks", cards: blocks.cards })
    } else if (card) rows.push({ part, kind: "card", card })
    else if (edge) rows.push({ part, kind: "edge", edge })
    else if (last?.kind === "times" && (!byPart || last.part === part)) last.times.push(minutes)
    else rows.push({ part, kind: "times", times: [minutes] })
  }
  return rows
}

/**
 * The order to save after a drop on a day that lists its times. The screen has
 * the cards with no time on top, which isn't the order the rest of Travel
 * reads a day in (`sortColumn`), so each card keeps its place among the ones
 * it is told apart from by hand, and the rest go back to the usual order.
 */
export function savedOrder<T extends BoardActivity>(shown: readonly T[], day: number | null): string[] {
  return sortColumn(shown.map((card, position) => ({ ...card, day, position }))).map((card) => card.id)
}
