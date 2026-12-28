import { DAY_PART_LABEL, DAY_PARTS, partOfTime, type DayPart } from "@/lib/travel/rules"

/**
 * How the day board lays out a trip's activities. Pure functions, so the
 * order rules can be tested without a screen.
 */

export type BoardActivity = {
  id: string
  day: number | null
  position: number
  startTime: string | null
  durationMinutes: number | null
  /** Morning, afternoon, evening or night, for a card with no start time (Travel features part 2). */
  dayPart?: DayPart | null
}

/** The part of the day a card is in, by its time or as it was set, or null for one with neither. */
export const partOfCard = ({ startTime, dayPart }: Pick<BoardActivity, "startTime" | "dayPart">): DayPart | null =>
  startTime ? partOfTime(startTime) : (dayPart ?? null)

/** Where a card sorts in its day: in its part, or after every part. */
function partRank(card: BoardActivity) {
  const part = partOfCard(card)
  return part ? DAY_PARTS.indexOf(part) : DAY_PARTS.length
}

/** "09:30" as minutes after midnight, and "24:30", half past the next one, as 1470. */
export function minutesOf(time: string) {
  const [hours, minutes] = time.split(":").map(Number)
  return hours * 60 + minutes
}

/**
 * One column's cards in the order shown (task part 4, and Travel features part
 * 2). Cards go Morning, Afternoon, Evening, then Night: a timed card by the
 * part its hour falls in, an untimed one by the part it was set to. Inside a
 * part, timed cards come first, earliest first, then untimed ones in the order
 * they were dragged into. Cards with no time and no part go last, in dragged
 * order. Two cards at the same time keep their dragged order. With no parts
 * set this is the old order: timed cards by time, then the rest. Ideas is in
 * dragged order alone, though an idea can have a time (Travel features 9, part 64).
 */
export const sortColumn = <T extends BoardActivity>(cards: readonly T[]): T[] => [...cards].sort(inDayOrder)

function inDayOrder(a: BoardActivity, b: BoardActivity) {
  if (a.day === null && b.day === null) return a.position - b.position
  const byPart = partRank(a) - partRank(b)
  if (byPart) return byPart
  if (a.startTime && b.startTime) return minutesOf(a.startTime) - minutesOf(b.startTime) || a.position - b.position
  if (a.startTime) return -1
  if (b.startTime) return 1
  return a.position - b.position
}

/**
 * A column with its day's repeats put in where their times say (Travel features 9, part 11). The cards keep the order
 * they came in, which in the middle of a drag isn't the usual one.
 */
export function withRepeats<T extends BoardActivity, R extends BoardActivity>(cards: readonly T[], repeats: readonly R[]): (T | R)[] {
  const column: (T | R)[] = [...cards]
  for (const repeat of sortColumn(repeats)) {
    const before = column.findIndex((card) => inDayOrder(repeat, card) < 0)
    column.splice(before === -1 ? column.length : before, 0, repeat)
  }
  return column
}

/** The key of a board column: "ideas", or "day-3". */
export function columnKey(day: number | null) {
  return day === null ? "ideas" : `day-${day}`
}

export function dayOfColumn(key: string): number | null {
  return key === "ideas" ? null : Number(key.slice(4))
}

/** Every column, Ideas first, then one per day, each sorted as shown. */
export function boardColumns<T extends BoardActivity>(days: number, activities: readonly T[]) {
  const columns = new Map<string, T[]>([[columnKey(null), []]])
  for (let day = 1; day <= days; day += 1) columns.set(columnKey(day), [])
  for (const activity of activities) {
    // A card on a day past the end (only after a failed save) shows in Ideas, never lost.
    const key = activity.day !== null && activity.day <= days ? columnKey(activity.day) : columnKey(null)
    columns.get(key)!.push(activity)
  }
  for (const [key, cards] of columns) columns.set(key, sortColumn(cards))
  return columns
}

/**
 * A column's ids in the order to save after a drop. `column` is the column as
 * it is now, hidden cards included, and `order` the cards the screen showed,
 * in the order dropped. With a filter on, the two differ (Travel polish 3,
 * part 3): the shown cards take the places shown cards held and every hidden
 * card keeps its own. A card from another day goes straight after the shown
 * card above it, or first when there is none. With nothing hidden, the order
 * is the one dropped. An empty `order`, from a move that isn't a drop, such as
 * Move to day, puts a card from another day last.
 *
 * `group` is every card the drop moves, in the order they land (Travel
 * features 6, part 6). Ticked cards dragged together land side by side where
 * the card under the pointer was let go, and every other card keeps its order.
 */
export function droppedOrder(
  column: readonly string[],
  order: readonly string[],
  movedId: string,
  group: readonly string[] = [movedId]
) {
  if (group.length > 1) {
    const rest = column.filter((id) => !group.includes(id))
    const around = order.filter((id) => id === movedId || rest.includes(id))
    const spot = around.indexOf(movedId)
    const place = spot === -1 ? rest.length : spot === 0 ? 0 : rest.indexOf(around[spot - 1]) + 1
    return [...rest.slice(0, place), ...group, ...rest.slice(place)]
  }
  const arriving = !column.includes(movedId)
  const shown = [...new Set(order)].filter((id) => id === movedId || column.includes(id))
  const staying = arriving ? shown.filter((id) => id !== movedId) : shown
  let next = 0
  const result = column.map((id) => (staying.includes(id) ? staying[next++] : id))
  if (!arriving) return result
  const at = shown.indexOf(movedId)
  if (at === -1) return [...result, movedId]
  result.splice(at === 0 ? 0 : result.indexOf(shown[at - 1]) + 1, 0, movedId)
  return result
}

/** Where a drop leaves the cards it moves: each one's new day, its new place in the day, or its new times on the Day tab. */
export type Placement = ReadonlyMap<string, Partial<Pick<BoardActivity, "day" | "position" | "startTime" | "durationMinutes" | "dayPart">>>

/** The cards a drag moves: every ticked one, in the board's order, when the card held is ticked, otherwise only that card. */
export function draggedCards(columns: ReadonlyMap<string, readonly BoardActivity[]>, ticked: ReadonlySet<string>, heldId: string) {
  if (!ticked.has(heldId)) return [heldId]
  return [...columns.values()].flat().flatMap((card) => (ticked.has(card.id) ? [card.id] : []))
}

/**
 * The placement of the dropped cards and the column they land in, by the rule
 * the server saves with. `times` are the start times they were dropped on.
 * Null when the drop leaves every card as it was.
 */
export function placeCards(
  activities: readonly BoardActivity[],
  id: string,
  day: number | null,
  order: readonly string[],
  group: readonly string[] = [id],
  times: ReadonlyMap<string, string | null> = new Map()
): Placement | null {
  const column = sortColumn(activities.filter((activity) => activity.day === day)).map((activity) => activity.id)
  const placed = droppedOrder(column, order, id, group)
  const retimed = activities.some((card) => times.has(card.id) && times.get(card.id) !== card.startTime)
  if (placed.join() === column.join() && !retimed) return null
  const timeOf = (each: string) => (times.has(each) ? { startTime: times.get(each)!, ...(times.get(each) ? { dayPart: null } : {}) } : {})
  return new Map(placed.map((each, position) => [each, { day, position, ...timeOf(each) }]))
}

/** "9:00 AM", and "12:30 AM" for "24:30". */
export function formatTime(time: string) {
  const total = minutesOf(time)
  const hours = Math.floor(total / 60) % 24
  const minutes = total % 60
  const suffix = hours < 12 ? "AM" : "PM"
  const shown = hours % 12 === 0 ? 12 : hours % 12
  return `${shown}:${String(minutes).padStart(2, "0")} ${suffix}`
}

const DAY_MINUTES = 24 * 60

/** The clock time so many minutes after a start: "11:30 AM". */
function formatEnd(startTime: string, durationMinutes: number) {
  const end = minutesOf(startTime) + durationMinutes
  return formatTime(`${String(Math.floor(end / 60) % 24).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`)
}

/** "9:00 AM to 11:00 AM", or "9:00 AM" with no length. A length past midnight ends the next day. */
export function formatTimeRange(startTime: string | null, durationMinutes: number | null) {
  if (!startTime) return null
  if (!durationMinutes) return formatTime(startTime)
  return `${formatTime(startTime)} to ${formatEnd(startTime, durationMinutes)}`
}

/** "8:00 AM to 8:00 PM", the hours of a day (Travel features 9, part 2). */
export function formatHours({ from, to }: { from: string; to: string }) {
  return `${formatTime(from)} to ${formatTime(to)}`
}

/** "Ends 11:30 AM", or "Ends 1:15 AM the next day"; null with no start time or no length. */
export function endsLine(startTime: string | null, durationMinutes: number | null) {
  if (!startTime || !durationMinutes) return null
  const days = Math.floor((minutesOf(startTime) + durationMinutes) / DAY_MINUTES)
  const later = days === 0 ? "" : days === 1 ? " the next day" : ` ${days} days later`
  return `Ends ${formatEnd(startTime, durationMinutes)}${later}`
}

/** "9:00 AM to 11:00 AM" for a timed card, "Morning" for one set to a part of the day, otherwise null. */
export function formatWhen(card: Pick<BoardActivity, "startTime" | "durationMinutes" | "dayPart">) {
  if (card.startTime) return formatTimeRange(card.startTime, card.durationMinutes)
  return card.dayPart ? DAY_PART_LABEL[card.dayPart] : null
}

/** "1h 30m", "45m", "2h". */
export function formatMinutes(minutes: number) {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours && rest) return `${hours}h ${rest}m`
  if (hours) return `${hours}h`
  return `${rest}m`
}

export const SMALLEST_GAP_SHOWN = 15

export type Gap =
  | { afterId: string; beforeId: string; kind: "free"; minutes: number }
  | { afterId: string; beforeId: string; kind: "overlap"; minutes: number }

/**
 * The line between two timed cards in a day (task part 8): the free time from
 * the end of one to the start of the next, or how much they overlap. The
 * first card needs a length to know where it ends; without one there is no
 * line. Gaps under 15 minutes show nothing.
 */
export function gapsOf(sorted: readonly BoardActivity[]): Gap[] {
  const gaps: Gap[] = []
  for (let index = 0; index < sorted.length - 1; index += 1) {
    const first = sorted[index]
    const next = sorted[index + 1]
    if (!first.startTime || !next.startTime || !first.durationMinutes) continue
    const end = minutesOf(first.startTime) + first.durationMinutes
    const between = minutesOf(next.startTime) - end
    if (between < 0) gaps.push({ afterId: first.id, beforeId: next.id, kind: "overlap", minutes: -between })
    else if (between >= SMALLEST_GAP_SHOWN) gaps.push({ afterId: first.id, beforeId: next.id, kind: "free", minutes: between })
  }
  return gaps
}
