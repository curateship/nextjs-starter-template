import { sortColumn, type BoardActivity } from "@/lib/travel/board"
import type { DayInfo } from "@/lib/travel/rules"

/** A day with this description, and the mark it shares with other days. */
const described = ({ hours }: Partial<DayInfo>, note: string, shared?: string): DayInfo => ({
  note,
  ...(hours ? { hours } : {}),
  ...(note && shared ? { shared } : {}),
})

/** A mark left on one day marks nothing. */
const withoutLoneMarks = (info: readonly DayInfo[]) =>
  info.map((each) => (each.shared && info.filter((other) => other.shared === each.shared).length === 1 ? described(each, each.note) : each))

/**
 * Each day's description, its own hours when it has some, and the mark of a
 * description it shares with other days, always exactly one entry per day.
 */
export function readDayInfo(trip: { days: number; dayInfo: DayInfo[] }): DayInfo[] {
  return withoutLoneMarks(
    Array.from({ length: trip.days }, (_, index) => {
      const { note = "", hours, shared } = trip.dayInfo[index] ?? {}
      return described({ hours }, note, shared)
    })
  )
}

/** The days one description is on, from the first: just the day itself unless it is shared (Travel features 9, part 104). */
export function sharedDays(info: readonly DayInfo[], day: number): number[] {
  const { shared } = info[day - 1]
  return shared ? info.flatMap((each, index) => (each.shared === shared ? index + 1 : [])) : [day]
}

/** "Day 9", or "Days 9 to 14". */
export function daySpan(days: readonly number[]) {
  const [first, last] = [days[0], days.at(-1)]
  return first === last ? `Day ${first}` : `Days ${first} to ${last}`
}

/** Writes a day's description, and on every other day that shares it unless it is for this one `only`. */
export function describeDays(info: readonly DayInfo[], day: number, note: string, only = false): DayInfo[] {
  const { shared } = info[day - 1]
  return withoutLoneMarks(
    info.map((each, index) =>
      index === day - 1 ? described(each, note, only ? undefined : shared) : !only && shared && each.shared === shared ? described(each, note, shared) : each
    )
  )
}

/**
 * A day's description on every day from the first it is on to `last`, all of
 * them with one mark. The days past `last` that had it have none.
 */
export function stretchDescription(info: readonly DayInfo[], day: number, last: number, mark: string): DayInfo[] {
  const { note, shared = mark } = info[day - 1]
  const [first] = sharedDays(info, day)
  return withoutLoneMarks(
    info.map((each, index) =>
      index + 1 >= first && index + 1 <= last ? described(each, note, shared) : each.shared === shared ? described(each, "") : each
    )
  )
}

/** The days whose own description the same stretch would write over. */
export function replacedBy(info: readonly DayInfo[], day: number, last: number): number[] {
  const { note } = info[day - 1]
  const mine = sharedDays(info, day)
  return info.flatMap((each, index) =>
    index + 1 > mine[0] && index + 1 <= last && !mine.includes(index + 1) && each.note && each.note !== note ? index + 1 : []
  )
}

/** Days in a row with one description between them, and each day's own, between two days (Travel features 9, part 106). */
export function descriptionRuns(info: readonly DayInfo[], first: number, last: number) {
  const runs: { from: number; to: number; note: string; shared?: string }[] = []
  for (let day = Math.max(first, 1); day <= Math.min(last, info.length); day += 1) {
    const { note, shared } = info[day - 1]
    const run = runs.at(-1)
    if (run && shared && run.shared === shared && run.to === day - 1) run.to = day
    else if (note) runs.push({ from: day, to: day, note, shared })
  }
  return runs
}

/** A day that went somewhere else keeps its description and is no longer joined to the days that share it, unless one is beside it. */
function unjoined(info: readonly DayInfo[], days: readonly number[]) {
  return withoutLoneMarks(
    info.map((each, index) =>
      each.shared && days.includes(index + 1) && info[index - 1]?.shared !== each.shared && info[index + 1]?.shared !== each.shared
        ? described(each, each.note)
        : each
    )
  )
}

/** The day a day becomes once the day `from` is dragged to `to`. */
export function dayAfterMove(day: number, from: number, to: number) {
  if (day === from) return to
  if (from < to && day > from && day <= to) return day - 1
  if (from > to && day >= to && day < from) return day + 1
  return day
}

/** The days' descriptions and hours after the same drag, so each goes with its day. */
export function dayInfoAfterMove(info: readonly DayInfo[], from: number, to: number) {
  // One day on its own shares with nobody, so the mark it would be given is dropped again.
  return dayInfoInOrder(info, orderAfterMove(info.length, [from], to > from ? to : to - 1), [from], () => "moved")
}

const everyDay = (days: number) => Array.from({ length: days }, (_, index) => index + 1)

/**
 * The trip's days once some of them are moved after `after`, 0 for the start (Travel features 9, part 149). Each place
 * holds the day it was, and the ones that moved keep their order.
 */
export function orderAfterMove(days: number, moving: readonly number[], after: number) {
  const rest = everyDay(days).filter((day) => !moving.includes(day))
  const at = rest.filter((day) => day <= after).length
  return [...rest.slice(0, at), ...[...moving].sort((a, b) => a - b), ...rest.slice(at)]
}

/** Every day they can be moved after, 0 for the start, less the ones that would leave them where they are. */
export function movePlaces(days: number, moving: readonly number[]) {
  return [0, ...everyDay(days)].filter((after) => !moving.includes(after) && orderAfterMove(days, moving, after).some((day, index) => day !== index + 1))
}

/** Every day the first of them can be copied to, with the rest on the days after it, and none on itself. */
export function copyPlaces(days: number, copied: readonly number[]) {
  return everyDay(days - copied.length + 1).filter((first) => copied.every((day, index) => day !== first + index))
}

/**
 * The days' descriptions and hours in that order. The ones that moved and still
 * share a description with each other have a mark of their own once the rest of
 * the days that shared it aren't beside them.
 */
export function dayInfoInOrder(info: readonly DayInfo[], order: readonly number[], moved: readonly number[], mark: () => string): DayInfo[] {
  const next = order.map((day) => info[day - 1])
  for (let first = 0, end = 0; first < next.length; first = end) {
    const { shared } = next[first]
    end = first + 1
    while (shared && next[end]?.shared === shared) end += 1
    const elsewhere = next.some((each, index) => each.shared === shared && (index < first || index >= end))
    if (!shared || !elsewhere || !order.slice(first, end).every((day) => moved.includes(day))) continue
    const own = mark()
    for (let index = first; index < end; index += 1) next[index] = { ...next[index], shared: own }
  }
  return withoutLoneMarks(next)
}

/** A card as Swap with reads it: its type as the app made it, whatever it is called now. */
type SwapCard = BoardActivity & { nights: number | null; builtin: string | null }

/**
 * Hotels and flights stay on their day when two days swap (Tyler, 26 Dec 2026: "Hotels and flights stay") or half of
 * one moves (Travel features 9, part 65), and so does any card with nights set.
 */
export function staysOnItsDay(card: Pick<SwapCard, "nights" | "builtin">) {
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
    const column = onDay(other).filter((card) => !staysOnItsDay(card))
    onDay(day).forEach((card, place) => {
      if (staysOnItsDay(card)) column.splice(place, 0, card)
    })
    column.forEach((card, position) => placed.set(card.id, { day, position }))
  }
  return placed
}

/** The days' descriptions and hours after the same swap. */
export function dayInfoAfterSwap(info: readonly DayInfo[], from: number, to: number) {
  return unjoined(
    info.map((each, index) => (index === from - 1 ? info[to - 1] : index === to - 1 ? info[from - 1] : each)),
    [from, to]
  )
}

/** The day a week on from this one, or back: the nearest that shows past it, or the last or first there is (Travel features 9, part 94). */
export function weekAway(showing: readonly number[], from: number, by: -1 | 1): number | undefined {
  const to = from + by * 7
  return by > 0 ? (showing.find((day) => day >= to) ?? showing.at(-1)) : (showing.filter((day) => day <= to).at(-1) ?? showing[0])
}

/**
 * The days the Board and the List show, in order. With Empty days set to Hide
 * (Travel features 8, part 8) that is the days with a card among `cards`, which
 * are the ones a filter leaves, and always today. A description alone doesn't
 * keep a day (Tyler, 26 Dec 2026), unless a search found the day by it
 * (Travel features 9, part 107). With past days hidden it starts at today, so
 * before the trip and once it is over every day shows. `picked` is what Free
 * time and Weekday in Filter leave (`daysPicked`), null with neither set.
 */
export function daysShowing(
  days: number,
  cards: readonly { day: number | null }[],
  {
    hideEmpty,
    hidePast = false,
    today,
    foundDays,
    picked = null,
  }: { hideEmpty: boolean; hidePast?: boolean; today: number | null; foundDays?: ReadonlySet<number>; picked?: ReadonlySet<number> | null }
) {
  const all = everyDay(days)
    .slice(hidePast && today !== null ? today - 1 : 0)
    .filter((day) => !picked || picked.has(day))
  if (!hideEmpty) return all
  const used = new Set(cards.map((card) => card.day))
  return all.filter((day) => used.has(day) || day === today || foundDays?.has(day))
}
