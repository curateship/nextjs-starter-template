import { minutesOf, type BoardActivity } from "@/lib/travel/board"
import { freeMinutes, takenSpan, type Span } from "@/lib/travel/day-times"

/**
 * What a day's bar shows, and the box it opens (How full each day is, Travel
 * features 3, part 8). Pure, in minutes after the day's own midnight.
 */

const DAY_MINUTES = 24 * 60

type BarCard = BoardActivity & { typeId: string | null; nights?: number | null; done: boolean }
/** A repeat that is kept out of the bar (Travel features 9, part 128). */
type LeftOutCard = Pick<BoardActivity, "startTime" | "durationMinutes"> & { id: string; title: string }

/** The minutes that have something on, with an overlap counted once. */
function coveredMinutes(spans: readonly Span[]) {
  let total = 0
  let reached = 0
  for (const { start, end } of [...spans].sort((a, b) => a.start - b.start)) {
    const from = Math.max(start, reached)
    if (end > from) total += end - from
    reached = Math.max(reached, end)
  }
  return total
}

/**
 * How full a day is against its own hours (Travel features 9, part 84). A card
 * with no start time or no length counts as nothing, and so does a stay, since
 * its nights aren't hours of the day. Time outside the hours counts, up to
 * midnight, or to the end of a day that runs past it. `done` is the share on
 * cards marked Done, drawn green (Tyler, 20 Dec 2026: "Done hours"). `apart`
 * are the repeats that aren't counted, which the box lists by name. `taken` is
 * the time that isn't free, which is more than what is planned: a card with no
 * length holds an hour, and so does a repeat that isn't counted.
 */
export function dayBar(cards: readonly BarCard[], hours: Span & { gap?: number }, apart: readonly LeftOutCard[] = [], taken?: readonly Span[]) {
  const lastMinute = Math.max(DAY_MINUTES, hours.end)
  const own = cards.filter((card) => !card.nights)
  const timed = own.flatMap(({ startTime, durationMinutes, typeId, done }) => {
    if (!startTime || !durationMinutes) return []
    const start = minutesOf(startTime)
    const end = start + durationMinutes
    // One that starts after midnight belongs to this day whole.
    return { start, end: start >= DAY_MINUTES ? end : Math.min(end, lastMinute), typeId, done }
  })
  const room = hours.end - hours.start
  const byType = new Map<string | null, number>()
  for (const { typeId, start, end } of timed) byType.set(typeId, (byType.get(typeId) ?? 0) + end - start)
  const planned = coveredMinutes(timed)
  return {
    planned,
    done: coveredMinutes(timed.filter((card) => card.done)),
    /** How long the day's hours are. */
    room,
    /** The part of the hours with nothing on. */
    free: freeMinutes(taken ?? own.flatMap((card) => takenSpan(card) ?? []), hours),
    /** Each type's minutes, most first (part 85). */
    byType: [...byType].map(([typeId, minutes]) => ({ typeId, minutes })).sort((a, b) => b.minutes - a.minutes),
    /** The types add up to more than the total, which counts an overlap once. */
    overlaps: [...byType.values()].reduce((sum, minutes) => sum + minutes, 0) > planned,
    notCounted: apart.flatMap(({ id, title, startTime, durationMinutes }) => (startTime && durationMinutes ? [{ id, title, minutes: durationMinutes }] : [])),
    noLength: own.filter((card) => !card.durationMinutes).length,
    noTime: own.filter((card) => card.durationMinutes && !card.startTime).length,
  }
}

export type DayBar = ReturnType<typeof dayBar>
