import { sortColumn, type BoardActivity } from "@/lib/travel/board"
import type { DayInfo } from "@/lib/travel/rules"

/** The trip's per-day description, always exactly one entry per day. */
export function readDayInfo(trip: { days: number; dayInfo: DayInfo[] }): DayInfo[] {
  return Array.from({ length: trip.days }, (_, index) => ({ note: trip.dayInfo[index]?.note ?? "" }))
}

/** The day a day becomes once the day `from` is dragged to `to`. */
export function dayAfterMove(day: number, from: number, to: number) {
  if (day === from) return to
  if (from < to && day > from && day <= to) return day - 1
  if (from > to && day >= to && day < from) return day + 1
  return day
}

/** The days' own text after the same drag, so each description goes with its day. */
export function dayInfoAfterMove(info: readonly DayInfo[], from: number, to: number) {
  const moved = [...info]
  info.forEach((each, index) => {
    moved[dayAfterMove(index + 1, from, to) - 1] = each
  })
  return moved
}

/** A card as Swap with reads it: its type as the app made it, whatever it is called now. */
type SwapCard = BoardActivity & { nights: number | null; builtin: string | null }

/** Hotels and flights stay on their day when two days swap (Tyler, 26 Dec 2026: "Hotels and flights stay"), and so does any card with nights set. */
function staysOnSwap(card: SwapCard) {
  return card.builtin === "hotel" || card.builtin === "flight" || Boolean(card.nights)
}

/**
 * Where swapping two days leaves their cards (Travel features 8, part 7), for
 * the Board to draw at once and the server to save. Each day's cards go to the
 * other in the order they were in, and a card that stays keeps its place in
 * its day, or goes last on a day now too short for it.
 */
export function placeSwap(cards: readonly SwapCard[], from: number, to: number) {
  const placed = new Map<string, { day: number; position: number }>()
  const onDay = (day: number) => sortColumn(cards.filter((card) => card.day === day))
  for (const [day, other] of [
    [from, to],
    [to, from],
  ]) {
    const column = onDay(other).filter((card) => !staysOnSwap(card))
    onDay(day).forEach((card, place) => {
      if (staysOnSwap(card)) column.splice(place, 0, card)
    })
    column.forEach((card, position) => placed.set(card.id, { day, position }))
  }
  return placed
}

/** The days' own text after the same swap. */
export function dayInfoAfterSwap(info: readonly DayInfo[], from: number, to: number) {
  return info.map((each, index) => (index === from - 1 ? info[to - 1] : index === to - 1 ? info[from - 1] : each))
}

/**
 * The days the Board and the List show, in order. With Empty days set to Hide
 * (Travel features 8, part 8) that is the days with a card among `cards`, which
 * are the ones a filter leaves, and always today. A description alone doesn't
 * keep a day (Tyler, 26 Dec 2026). With past days hidden it starts at today,
 * so before the trip and once it is over every day shows.
 */
export function daysShowing(
  days: number,
  cards: readonly { day: number | null }[],
  { hideEmpty, hidePast = false, today }: { hideEmpty: boolean; hidePast?: boolean; today: number | null }
) {
  const all = Array.from({ length: days }, (_, index) => index + 1).slice(hidePast && today !== null ? today - 1 : 0)
  if (!hideEmpty) return all
  const used = new Set(cards.map((card) => card.day))
  return all.filter((day) => used.has(day) || day === today)
}
