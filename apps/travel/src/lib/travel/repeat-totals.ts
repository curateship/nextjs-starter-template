import type { RepeatCard } from "@/lib/travel/repeat-cards"
import { weekToShow, type WeekTrip } from "@/lib/travel/trip-weeks"

/**
 * How much of a repeat is Done (Travel features 9, parts 125 to 127), over both
 * halves of one cut in two. The hours are each day's own, so a day made longer
 * counts for more.
 */

type Card = Pick<RepeatCard, "day" | "done" | "durationMinutes">

/** A day with two times is Done once both are. */
function daysDone(cards: readonly Card[]) {
  const days = new Map<number, boolean>()
  for (const card of cards) days.set(card.day!, (days.get(card.day!) ?? true) && card.done)
  return { done: [...days.values()].filter(Boolean).length, all: days.size }
}

const lengthOf = (cards: readonly Card[]) => cards.reduce((sum, card) => sum + (card.durationMinutes ?? 0), 0)
const minutesDone = (cards: readonly Card[]) => ({ done: lengthOf(cards.filter((card) => card.done)), all: lengthOf(cards) })

/**
 * `week` is this week's hours, or the week shared rule 9 names. No hours at all for a repeat with no length, and none
 * for a week it isn't in.
 */
export function repeatTotals(cards: readonly Card[], trip: WeekTrip, at?: Date) {
  const hours = minutesDone(cards)
  const inWeek = ({ from, to }: { from: number; to: number }) => minutesDone(cards.filter((card) => card.day! >= from && card.day! <= to))
  const week = weekToShow(
    trip,
    (each) => {
      const { done, all } = inWeek(each)
      return done >= all
    },
    at
  )
  const weekHours = inWeek(week)
  return { days: daysDone(cards), hours: hours.all ? hours : null, week: weekHours.all ? { ...week, ...weekHours } : null }
}
