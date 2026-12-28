import { savedViewScreen, type SavedView, type SavedViewValues } from "@/lib/saved-views"
import { DAY_PART_LABEL } from "@/lib/travel/rules"
import { WEEK } from "@/lib/travel/repeat-words"
import { OTHER_TYPES, OTHER_TYPES_LABEL, pickedIn, readTripFilters, splitTypes, WEEKDAY_KEYS } from "@/lib/travel/trip-search"

/**
 * Saved views on a trip's board (task part 17): a person's own named filters,
 * kept by the shell under `trip:<trip id>`. A view keeps the activity type,
 * the search, and since More Travel features part 11 Done, Part of the day,
 * No place yet, Cost and Must do, and since Travel features 8 part 8 whether
 * empty days are hidden. Since Travel features 9 it can keep several types, the
 * weekdays, free time, and whether the times show, which isn't a filter: it is
 * saved with a view that has one (part 144).
 */
export const TRIP_VIEW_KIND = "trip"

export function tripViewScreen(tripId: string) {
  return savedViewScreen(TRIP_VIEW_KIND, tripId)
}

/**
 * Save as view keeps a view for every trip since 19 Dec 2026 (Travel features
 * 6, part 10). The ones saved before stay on their own trip's screen.
 */
export const ALL_TRIPS_VIEW_KIND = "trips"
const ALL_TRIPS = "all"
export const ALL_TRIPS_VIEW_SCREEN = savedViewScreen(ALL_TRIPS_VIEW_KIND, ALL_TRIPS)

/** Whether a screen of the all-trips kind is the one there is. */
export function isAllTrips(recordId: string) {
  return recordId === ALL_TRIPS
}

const THIS_TRIP_ONLY = "This trip only"

/**
 * Both lists as the Views button takes them, the ones for every trip first.
 * The button has no headings, so a view of this trip's own says so in its line.
 */
export function shownTripViews(everyTrip: readonly SavedView[], thisTrip: readonly SavedView[]): SavedView[] {
  return [...everyTrip, ...thisTrip.map((view) => ({ ...view, names: { ...view.names, only: THIS_TRIP_ONLY } }))]
}

/** Whether a view shows the times or hides them. One saved before part 144 says neither, and leaves them as they are. */
export const viewTimes = ({ times }: SavedViewValues) => (times === "shown" || times === "hidden" ? times : undefined)

/** Only the filters set, each checked, so a view never holds something the page can't read. */
export function keptTripFilters(filters: SavedViewValues): SavedViewValues {
  const { type, q, ...rest } = readTripFilters(filters)
  const times = viewTimes(filters)
  return { ...rest, ...(type ? splitTypes(type) : {}), ...(q ? { q: q.trim() } : {}), ...(times ? { times } : {}) }
}

/** The names of the types a view was saved with, by id. One saved before part 143 kept the one it had as `type`. */
export const savedTypeName = (names: Record<string, string>, id: string): string | undefined => names[id] ?? names.type

export const ROOMY_DAYS_LABEL = "2 free hours or more"

/** The weekdays of Filter, Monday first, as every list of weekdays is. */
export const FILTER_WEEKDAYS = WEEK.map(({ value, long, short }) => ({ key: WEEKDAY_KEYS[value], long, short }))
export const WEEKEND_KEYS: readonly string[] = [WEEKDAY_KEYS[6], WEEKDAY_KEYS[0]]

/** "Weekends", or "Mon, Wed". */
export function weekdaysLabel(weekdays: string) {
  const picked = FILTER_WEEKDAYS.filter(({ key }) => pickedIn(weekdays).includes(key))
  const weekends = picked.length === WEEKEND_KEYS.length && picked.every(({ key }) => WEEKEND_KEYS.includes(key))
  return weekends ? "Weekends" : picked.map(({ short }) => short).join(", ")
}

/** "Food · Not done · Morning · "temple"": what a view shows, said before it is opened. */
export function describeTripView(filters: SavedViewValues, names: Record<string, string>) {
  const read = readTripFilters(filters)
  const parts: string[] = names.only ? [names.only] : []
  const types = pickedIn(read.type).map((id) => (id === OTHER_TYPES ? OTHER_TYPES_LABEL : (savedTypeName(names, id) ?? "A type that was removed")))
  if (types.length) parts.push([...new Set(types)].join(", "))
  if (read.done) parts.push(read.done === "done" ? "Done" : "Not done")
  if (read.part) parts.push(DAY_PART_LABEL[read.part])
  if (read.place) parts.push("No place yet")
  if (read.cost) parts.push(read.cost === "yes" ? "Has a cost" : "No cost")
  if (read.must) parts.push("Must do")
  if (read.empty) parts.push("Empty days hidden")
  if (read.repeats) parts.push("Repeats hidden")
  if (read.free) parts.push(ROOMY_DAYS_LABEL)
  if (read.weekdays) parts.push(weekdaysLabel(read.weekdays))
  if (read.q) parts.push(`"${read.q.trim()}"`)
  const times = viewTimes(filters)
  if (times) parts.push(times === "shown" ? "Times shown" : "Times hidden")
  return parts.join(" · ")
}
