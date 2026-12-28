import { formatTime, type BoardActivity } from "@/lib/travel/board"
import { timeOfMinutes } from "@/lib/travel/day-hours"
import type { OverlapOk, OwnTime } from "@/lib/travel/repeat-rules"
import { LATEST_END } from "@/lib/travel/rules"
import { clashes, nextFreeTime, takenSpan, type DayHours, type Span } from "@/lib/travel/day-times"

/**
 * Where cards go when their times change (Travel features 9, stage 4): dropped
 * on a time, moved off an overlap, split in two or copied. Pure, in minutes
 * after the day's own midnight as `day-times.ts` is.
 */

const DAY_MINUTES = 24 * 60
/** "End at 2:00 PM" isn't offered when it would leave a card shorter than this. */
const LEAST_LEFT = 15

type MovedCard = Pick<BoardActivity, "id" | "startTime" | "durationMinutes"> & { nights?: number | null; locked: boolean }

/** Whether a drop on a time leaves this card's own as it is: a stay goes by its nights, and a locked one was asked to. */
export const keepsTime = (card: Pick<MovedCard, "nights" | "locked" | "startTime">) => Boolean(card.nights) || (card.locked && card.startTime !== null)

/**
 * The start times of cards dropped on a time (parts 49 and 52). One goes
 * exactly there. Several go one after another from there, over whatever is
 * already on, a card with no length taking an hour. One that doesn't fit
 * before `end`, midnight or the end of a day that runs past it, has none.
 */
export function lineUp(cards: readonly MovedCard[], start: number, taken: readonly Span[], end = DAY_MINUTES): Map<string, number | null> {
  const moving = cards.filter((card) => !keepsTime(card))
  if (cards.length === 1) return new Map(moving.map((card) => [card.id, start]))
  const busy = [...taken, ...cards.filter(keepsTime).flatMap((card) => takenSpan(card) ?? [])].sort((a, b) => a.start - b.start)
  let from = start
  return new Map(
    moving.map((card) => {
      const length = takenSpan({ ...card, startTime: "00:00" })!.end
      let at = from
      for (const span of busy) if (clashes({ start: at, end: at + length }, [span])) at = span.end
      if (at + length > end) return [card.id, null]
      from = at + length
      return [card.id, at]
    })
  )
}

const listed = (titles: readonly string[]) => (titles.length < 3 ? titles.join(" and ") : `${titles.slice(0, -1).join(", ")} and ${titles.at(-1)}`)

/** What to say about the cards a drop on a time gave none, or whose own time is locked. Null when every card went where it was dropped. */
export function leftLine(
  cards: readonly (MovedCard & { title: string })[],
  landed: ReadonlyMap<string, number | null>,
  end = DAY_MINUTES
): string | null {
  const noRoom = cards.filter((card) => landed.get(card.id) === null).map((card) => card.title)
  const kept = cards.filter((card) => card.locked && card.startTime && !card.nights).map((card) => card.title)
  const lines = [
    noRoom.length ? `No room before ${end === DAY_MINUTES ? "midnight" : formatTime(timeOfMinutes(end))} for ${listed(noRoom)}, so ${noRoom.length === 1 ? "it has" : "they have"} no time.` : null,
    kept.length ? `${listed(kept)} kept ${kept.length === 1 ? "its time, because it is" : "their times, because they are"} locked.` : null,
  ]
  return lines.filter(Boolean).join(" ") || null
}

/** What to save for cards dropped on a time, and what to say about the ones that didn't get it. `hoursEnd` is where the day's hours stop. */
export function dropTimes(cards: readonly (MovedCard & { title: string })[], start: number, taken: readonly Span[], hoursEnd: number) {
  const end = Math.max(DAY_MINUTES, hoursEnd)
  const landed = lineUp(cards, start, taken, end)
  return {
    times: new Map([...landed].map(([id, minutes]) => [id, minutes === null ? null : timeOfMinutes(minutes)])),
    line: leftLine(cards, landed, end),
  }
}

/** The two ways out of an overlap (parts 59 and 60): when the later card is free to start, and the earlier one ending as it starts. */
export function overlapFixes(earlier: Span, later: Span, takenByOthers: readonly Span[], hours: DayHours) {
  const moveTo = nextFreeTime([...takenByOthers, earlier], hours, later.end - later.start, later.start)
  return { moveTo, endAt: later.start - earlier.start >= LEAST_LEFT ? later.start : null }
}

/** The next free time after a card that it fits in, or null when the day is full (part 67). */
export const nextFreeAfter = (span: Span, taken: readonly Span[], hours: DayHours) => nextFreeTime(taken, hours, span.end - span.start, span.end)

/**
 * A card of an hour or more as two (part 66): around the first thing inside
 * it, or down the middle. Null for a shorter one.
 */
export function splitInTwo(card: Pick<MovedCard, "startTime" | "durationMinutes" | "nights">, taken: readonly Span[]) {
  const span = takenSpan(card)
  if (!span || !card.durationMinutes || card.durationMinutes < 60) return null
  const inside = taken.find((other) => other.start > span.start && other.end < span.end)
  const middle = span.start + Math.round((span.end - span.start) / 10) * 5
  const [ends, starts] = inside ? [inside.start, inside.end] : [middle, middle]
  if (ends - span.start < 5 || span.end - starts < 5 || starts >= LATEST_END) return null
  return { firstMinutes: ends - span.start, second: { startTime: timeOfMinutes(starts), durationMinutes: span.end - starts } }
}

type TimedCard = Pick<BoardActivity, "id" | "startTime" | "durationMinutes"> & { overlapOk: OverlapOk | null }

const timesOf = ({ startTime, durationMinutes }: OwnTime): OwnTime => ({ startTime, durationMinutes })
const sameTimes = (a: OwnTime, b: OwnTime) => a.startTime === b.startTime && a.durationMinutes === b.durationMinutes

/** What to save on the later card for "this overlap is fine" (part 61). */
export const fineOverlap = (later: TimedCard, earlier: TimedCard): OverlapOk => ({ with: earlier.id, mine: timesOf(later), theirs: timesOf(earlier) })

/** Whether an overlap was said to be fine and neither card's time has changed since. */
export function isFine(later: TimedCard, earlier: TimedCard) {
  const ok = later.overlapOk
  // A trip kept for no signal from before this has no such field.
  if (!ok) return false
  return ok.with === earlier.id && sameTimes(ok.mine, later) && sameTimes(ok.theirs, earlier)
}
