import { readOpenSearch } from "@/lib/hooks/use-open-from-link"
import { readDirection } from "@/lib/nav/list-search"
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
  /** One activity type's id, or `OTHER_TYPES`. */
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
}

/**
 * The Type filter's value for "Other or no type" (Travel features 6, part
 * 14): the cards the Budget block adds up under Other, which are the ones of
 * the person's Other type and the ones with no type. Never a type's id.
 */
export const OTHER_TYPES = "other"
export const OTHER_TYPES_LABEL = "Other or no type"

/** Each filter's address key, for clearing them all at once. Search and the view aren't filters. */
export const TRIP_FILTER_KEYS = ["type", "done", "part", "place", "cost", "must", "empty"] as const satisfies readonly (keyof TripSearch)[]

/** Whether a tab lists the trip's days one by one, so Empty days is one of its filters. */
export function listsDays(view: TripView | undefined) {
  return view === "board" || view === "list"
}

const oneOf = <T extends string>(list: readonly T[], value: unknown): T | undefined =>
  typeof value === "string" && (list as readonly string[]).includes(value) ? (value as T) : undefined

/** The filters in a set of values, each checked against its fixed list or a length. */
export function readTripFilters(values: Record<string, unknown>) {
  const result: Pick<TripSearch, (typeof TRIP_FILTER_KEYS)[number] | "q"> = {}
  if (typeof values.type === "string" && values.type.length > 0 && values.type.length <= 36) result.type = values.type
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
  return result
}

/** Every value is checked against a fixed list or a length, so a hand-edited address falls back to the default. */
export function readTripSearch(search: Record<string, unknown>): TripSearch {
  const result: TripSearch = { ...readTripFilters(search) }
  const { open } = readOpenSearch(search)
  if (open) result.open = open
  const view = oneOf(TRIP_VIEWS, search.view)
  if (view) result.view = view
  const order = oneOf(LIST_ORDERS, search.order)
  if (order) result.order = order
  const direction = readDirection(search.direction)
  if (direction) result.direction = direction
  if (typeof search.note === "string" && search.note.length > 0 && search.note.length <= 36) result.note = search.note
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

/** The activities a filter leaves, for every view of the trip. `types` are the person's, for Other or no type. */
export function filterActivities<T extends Filterable>(
  activities: readonly T[],
  search: TripSearch,
  types: readonly { id: string; builtin: string | null }[] = []
): T[] {
  const needle = search.q?.trim().toLowerCase()
  const named = new Set(types.filter((type) => type.builtin !== "other").map((type) => type.id))
  return activities.filter((activity) => {
    if (search.type === OTHER_TYPES) {
      if (activity.typeId && named.has(activity.typeId)) return false
    } else if (search.type && activity.typeId !== search.type) return false
    if (search.done && Boolean(activity.done) !== (search.done === "done")) return false
    if (search.part && partOf(activity) !== search.part) return false
    if (search.place === "none" && (activity.place?.address?.trim() || activity.place?.placeId)) return false
    if (search.cost && (activity.costCents != null) !== (search.cost === "yes")) return false
    if (search.must === "yes" && !activity.mustDo) return false
    if (needle) {
      const text = `${activity.title} ${activity.place?.name ?? ""} ${activity.place?.address ?? ""}`.toLowerCase()
      if (!text.includes(needle)) return false
    }
    return true
  })
}

/**
 * How many filters are set, for the Filter button's count on a tab. The search
 * is counted by its own box. With no tab given it is the filters that hide
 * cards, which Empty days never does.
 */
export function filterCount(search: TripSearch, view?: TripView) {
  return TRIP_FILTER_KEYS.filter((key) => search[key] !== undefined && (key !== "empty" || listsDays(view))).length
}
