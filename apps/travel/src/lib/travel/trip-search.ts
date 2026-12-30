import { readOpenSearch } from "@/lib/hooks/use-open-from-link"
import { readDirection } from "@/lib/nav/list-search"
import { MAX_TYPES } from "@/lib/travel/activity-types"
import { dateOfDay, weekday } from "@/lib/travel/dates"
import { DAY_PARTS, MAX_TRIP_DAYS, partOfTime, type DayPart } from "@/lib/travel/rules"

export const TRIP_VIEWS = ["board", "list", "calendar", "day", "map", "photos"] as const
export type TripView = (typeof TRIP_VIEWS)[number]

/** Done or still to do (More Travel features part 11). */
export const DONE_FILTERS = ["done", "todo"] as const
export type DoneFilter = (typeof DONE_FILTERS)[number]

/** A cost typed, or none yet (More Travel features part 11). */
export const COST_FILTERS = ["yes", "no"] as const
export type CostFilter = (typeof COST_FILTERS)[number]

/** The List's sortable columns; the day's own order when absent. */
export const LIST_ORDERS = ["title", "type", "cost"] as const
export type ListOrder = (typeof LIST_ORDERS)[number]

/**
 * What the trip page's address holds, so a reload or a pasted link opens the
 * same thing: the open activity, the view, and the board's filters and
 * search (task part 17, and More Travel features part 11).
 */
export type TripSearch = {
  open?: string
  /** The day and time an open repeat is open on, such as "9-0" (Travel features 9, part 11). An activity has none. */
  on?: string
  /**
   * A trip note to show in the left panel on arrival, from a pinned note on
   * the Trips dashboard (12 Nov 2026). Taken out of the address once shown.
   */
  note?: string
  /**
   * The day to open on, from Open day plan on a day with nothing on it (Travel
   * polish 5, part 10). Taken out of the address once used, as a note is.
   */
  day?: number
  view?: TripView
  /** The List's column sorted by, and which way. Neither is a filter, so Clear and saved views leave them alone. */
  order?: ListOrder
  direction?: "asc" | "desc"
  /** The ids of the activity types picked, `OTHER_TYPES` among them, with commas between. */
  type?: string
  /** Words to find in an activity's name or place. */
  q?: string
  /** Done, or still to do. */
  done?: DoneFilter
  /** Morning, Afternoon, Evening or Night: a timed card counts by its hour. */
  part?: DayPart
  /** "none": only cards with no address and no Google place. */
  place?: "none"
  /** "yes": a cost typed; "no": none yet. */
  cost?: CostFilter
  /** "yes": only Must do cards (More Travel features part 4). */
  must?: "yes"
  /** "hide": the Board and the List leave out days with nothing on them (Travel features 8, part 8). */
  empty?: "hide"
  /** "hide": no tab draws the trip's repeats (Travel features 9, part 23). Their times still aren't free. */
  repeats?: "hide"
  /** "2h": the Board and the List keep the days with 2 free hours or more (Travel features 9, part 141). */
  free?: "2h"
  /** The weekdays the Board and the List keep, as "sat,sun" (Travel features 9, part 142). */
  weekdays?: string
  /**
   * The Places list in the middle, in place of the Board and its tabs (Travel
   * features 11, part 12): `all`, or a type's id. It has an open place, a search
   * and a city of its own, so the Board's are as they were on the way back. None
   * of the four is a filter, and no saved view keeps one.
   */
  list?: string
  /** The place open on the right: an activity's id, a repeat's, a saved place's, or a visit's on another trip. */
  listOpen?: string
  listQ?: string
  listCity?: string
}

/** The list's own keys, all taken out on the way back to the Board. */
export const NO_LIST = { list: undefined, listOpen: undefined, listQ: undefined, listCity: undefined } as const satisfies Partial<TripSearch>

/**
 * The Type filter's value for "Other or no type" (Travel features 6, part
 * 14): the cards the Budget block adds up under Other, which are the ones of
 * the person's Other type and the ones with no type. Never a type's id.
 */
export const OTHER_TYPES = "other"
export const OTHER_TYPES_LABEL = "Other or no type"

/** The values picked in a filter that takes several. */
export const pickedIn = (value: string | undefined) => (value ? value.split(",") : [])

/** What each weekday is called in the address, by its number, Sunday first. */
export const WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const

/** Each filter's address key, for clearing them all at once. Search and the view aren't filters. */
export const TRIP_FILTER_KEYS = ["type", "done", "part", "place", "cost", "must", "repeats", "empty", "free", "weekdays"] as const satisfies readonly (keyof TripSearch)[]
/** Every filter off, for Clear and for a view that opens with its own alone. */
export const NO_FILTERS: Partial<TripSearch> = Object.fromEntries(TRIP_FILTER_KEYS.map((key) => [key, undefined]))
/** The filters that leave whole days out, on the tabs that list the days one by one. No card is hidden by one. */
const DAY_FILTERS: readonly (typeof TRIP_FILTER_KEYS)[number][] = ["empty", "free", "weekdays"]

/** Whether a tab lists the trip's days one by one, so Empty days, Free time and Weekday are among its filters. */
export function listsDays(view: TripView | undefined) {
  return view === "board" || view === "list"
}

const oneOf = <T extends string>(list: readonly T[], value: unknown): T | undefined =>
  typeof value === "string" && (list as readonly string[]).includes(value) ? (value as T) : undefined

/** Every type a person can have, and `OTHER_TYPES`. */
const MOST_TYPES = MAX_TYPES + 1
/** A saved view's value holds 200 characters, which is five types' ids (Travel features 9, part 143). */
const TYPES_A_VALUE = 5
const typeKey = (index: number) => (index ? `type${index + 1}` : "type")
const TYPE_KEYS = Array.from({ length: Math.ceil(MOST_TYPES / TYPES_A_VALUE) }, (_, index) => typeKey(index))

/** The types picked as a saved view keeps them: the first five as `type`, the next as `type2`, and so on. */
export function splitTypes(type: string): Record<string, string> {
  const ids = pickedIn(type)
  return Object.fromEntries(
    TYPE_KEYS.flatMap((key, index) => {
      const part = ids.slice(index * TYPES_A_VALUE, (index + 1) * TYPES_A_VALUE)
      return part.length ? [[key, part.join()]] : []
    })
  )
}

/** The filters in a set of values, each checked against its fixed list or a length. */
export function readTripFilters(values: Record<string, unknown>) {
  const result: Pick<TripSearch, (typeof TRIP_FILTER_KEYS)[number] | "q"> = {}
  const types = TYPE_KEYS.flatMap((key) => (typeof values[key] === "string" ? pickedIn(values[key]) : [])).filter((id) => id.length > 0 && id.length <= 36)
  if (types.length) result.type = [...new Set(types)].slice(0, MOST_TYPES).join()
  if (typeof values.q === "string" && values.q.trim()) result.q = values.q.slice(0, 100)
  const done = oneOf(DONE_FILTERS, values.done)
  if (done) result.done = done
  const part = oneOf(DAY_PARTS, values.part)
  if (part) result.part = part
  if (values.place === "none") result.place = "none"
  const cost = oneOf(COST_FILTERS, values.cost)
  if (cost) result.cost = cost
  if (values.must === "yes") result.must = "yes"
  if (values.empty === "hide") result.empty = "hide"
  if (values.repeats === "hide") result.repeats = "hide"
  if (values.free === "2h") result.free = "2h"
  const weekdays = typeof values.weekdays === "string" ? pickedIn(values.weekdays) : []
  const kept = WEEKDAY_KEYS.filter((key) => weekdays.includes(key))
  if (kept.length) result.weekdays = kept.join()
  return result
}

/** Every value is checked against a fixed list or a length, so a hand-edited address falls back to the default. */
export function readTripSearch(search: Record<string, unknown>): TripSearch {
  const result: TripSearch = { ...readTripFilters(search) }
  const { open } = readOpenSearch(search)
  if (open) result.open = open
  if (open && typeof search.on === "string" && /^\d{1,3}-\d{1,2}$/.test(search.on)) result.on = search.on
  const view = oneOf(TRIP_VIEWS, search.view)
  if (view) result.view = view
  const order = oneOf(LIST_ORDERS, search.order)
  if (order) result.order = order
  const direction = readDirection(search.direction)
  if (direction) result.direction = direction
  if (typeof search.note === "string" && search.note.length > 0 && search.note.length <= 36) result.note = search.note
  const words = (value: unknown, most: number) => (typeof value === "string" && value.trim() && value.length <= most ? value : undefined)
  const list = words(search.list, 36)
  if (list) {
    result.list = list
    // A repeat is open on one of its days, so its id has that too.
    const listOpen = words(search.listOpen, 48)
    if (listOpen) result.listOpen = listOpen
    const listQ = words(search.listQ, 100)
    if (listQ) result.listQ = listQ
    const listCity = words(search.listCity, 130)
    if (listCity) result.listCity = listCity
  }
  const day = Number(search.day)
  if (Number.isInteger(day) && day >= 1 && day <= MAX_TRIP_DAYS) result.day = day
  return result
}

type Filterable = {
  typeId: string | null
  title: string
  place: { name: string; address: string; placeId?: string | null } | null
  done?: boolean
  startTime?: string | null
  dayPart?: DayPart | null
  costCents?: number | null
  mustDo?: boolean
}

/** The part of the day a card falls in: its hour's part when timed, else the part it was set to. */
function partOf(activity: Filterable) {
  return activity.startTime ? partOfTime(activity.startTime) : (activity.dayPart ?? null)
}

/** The days whose description has the searched words in it (Travel features 9, part 107). */
export function daysDescribed(dayInfo: readonly { note?: string }[], search: TripSearch): ReadonlySet<number> {
  const needle = search.q?.trim().toLowerCase()
  return new Set(needle ? dayInfo.flatMap(({ note }, index) => (note?.toLowerCase().includes(needle) ? index + 1 : [])) : [])
}

/**
 * The activities a filter leaves, for every view of the trip. `types` are the
 * person's, for Other or no type. A search shows every card on the days
 * `described`, whatever it is called.
 */
export function filterActivities<T extends Filterable & { day?: number | null }>(
  activities: readonly T[],
  search: TripSearch,
  types: readonly { id: string; builtin: string | null }[] = [],
  described?: ReadonlySet<number>
): T[] {
  const needle = search.q?.trim().toLowerCase()
  const named = new Set(types.filter((type) => type.builtin !== "other").map((type) => type.id))
  const picked = new Set(pickedIn(search.type))
  const ofType = ({ typeId }: T) => (typeId !== null && picked.has(typeId)) || (picked.has(OTHER_TYPES) && !(typeId && named.has(typeId)))
  return activities.filter((activity) => {
    if (picked.size && !ofType(activity)) return false
    if (search.done && Boolean(activity.done) !== (search.done === "done")) return false
    if (search.part && partOf(activity) !== search.part) return false
    if (search.place === "none" && (activity.place?.address?.trim() || activity.place?.placeId)) return false
    if (search.cost && (activity.costCents != null) !== (search.cost === "yes")) return false
    if (search.must === "yes" && !activity.mustDo) return false
    if (needle && !(activity.day && described?.has(activity.day))) {
      const text = `${activity.title} ${activity.place?.name ?? ""} ${activity.place?.address ?? ""}`.toLowerCase()
      if (!text.includes(needle)) return false
    }
    return true
  })
}

/**
 * How many filters are set, for the Filter button's count on a tab. The search
 * is counted by its own box. With no tab given it is the filters that hide
 * cards, which the ones that leave days out never do.
 */
export function filterCount(search: TripSearch, view?: TripView) {
  return TRIP_FILTER_KEYS.filter((key) => search[key] !== undefined && (!DAY_FILTERS.includes(key) || listsDays(view))).length
}

/** What Free time in Filter asks of a day. */
const ROOMY_MINUTES = 120

/**
 * The days Free time and Weekday in Filter leave, or null when neither is set (Travel features 9, parts 141 and
 * 142). Free time always keeps today, as Empty days does.
 */
export function daysPicked(
  search: Pick<TripSearch, "free" | "weekdays">,
  trip: { days: number; startDate: string | null },
  today: number | null,
  freeOn: (day: number) => number
): ReadonlySet<number> | null {
  const weekdays = pickedIn(search.weekdays)
  if (!search.free && !weekdays.length) return null
  return new Set(
    Array.from({ length: trip.days }, (_, index) => index + 1).filter((day) => {
      const date = dateOfDay(trip.startDate, day)
      if (weekdays.length && !(date && weekdays.includes(WEEKDAY_KEYS[weekday(date)]))) return false
      return !search.free || day === today || freeOn(day) >= ROOMY_MINUTES
    })
  )
}
