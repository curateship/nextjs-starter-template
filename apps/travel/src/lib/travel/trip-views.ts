import { savedViewScreen, type SavedView, type SavedViewValues } from "@/lib/saved-views"
import { DAY_PART_LABEL } from "@/lib/travel/rules"
import { OTHER_TYPES, OTHER_TYPES_LABEL, readTripFilters } from "@/lib/travel/trip-search"

/**
 * Saved views on a trip's board (task part 17): a person's own named filters,
 * kept by the shell under `trip:<trip id>`. A view keeps the activity type,
 * the search, and since More Travel features part 11 Done, Part of the day,
 * No place yet, Cost and Must do, and since Travel features 8 part 8 whether
 * empty days are hidden.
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

/** Only the filters set, each checked, so a view never holds something the page can't read. */
export function keptTripFilters(filters: SavedViewValues): SavedViewValues {
  const kept: SavedViewValues = {}
  for (const [key, value] of Object.entries(readTripFilters(filters))) {
    if (typeof value === "string") kept[key] = key === "q" ? value.trim() : value
  }
  return kept
}

/** "Food · Not done · Morning · "temple"": what a view shows, said before it is opened. */
export function describeTripView(filters: SavedViewValues, names: Record<string, string>) {
  const read = readTripFilters(filters)
  const parts: string[] = names.only ? [names.only] : []
  if (read.type === OTHER_TYPES) parts.push(OTHER_TYPES_LABEL)
  else if (read.type) parts.push(names.type ?? "A type that was removed")
  if (read.done) parts.push(read.done === "done" ? "Done" : "Not done")
  if (read.part) parts.push(DAY_PART_LABEL[read.part])
  if (read.place) parts.push("No place yet")
  if (read.cost) parts.push(read.cost === "yes" ? "Has a cost" : "No cost")
  if (read.must) parts.push("Must do")
  if (read.empty) parts.push("Empty days hidden")
  if (read.q) parts.push(`"${read.q.trim()}"`)
  return parts.join(" · ")
}
