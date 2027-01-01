import type { SavedPlace } from "@/lib/api/travel/saved-places"
import type { TripPlace } from "@/lib/api/travel/trips-dashboard"
import type { TripListRow, TripPage } from "@/lib/api/travel/trips"
import { cityOf, sameCity } from "@/lib/travel/city"
import { eachRepeat } from "@/lib/travel/repeat-cards"
import { placeFinder, type PlaceLike } from "@/lib/travel/same-place"
import { tripCities } from "@/lib/travel/trip-cities"
import { placeFacts, rowRating, tabOf, visitRows, type PlaceRow } from "@/lib/travel/trips-lists"

/** What Filter on the Places dashboard asks of a trip and of Been (Travel features 11, parts 27 and 28). */

/** The trips Filter offers: the upcoming ones, soonest first, then the past ones, latest first. */
export function tripsToFilterBy(trips: readonly TripListRow[]): TripListRow[] {
  const upcoming = trips.filter((trip) => tabOf(trip) === "upcoming")
  const past = trips.filter((trip) => tabOf(trip) === "past")
  const byName = (a: TripListRow, b: TripListRow) => a.name.localeCompare(b.name)
  return [
    ...upcoming.sort((a, b) => (a.startDate ?? "9999").localeCompare(b.startDate ?? "9999") || byName(a, b)),
    ...past.sort((a, b) => (b.startDate ?? "").localeCompare(a.startDate ?? "") || byName(a, b)),
  ]
}

/**
 * Where a row stands with one trip: "on" it, "off" it but in one of its
 * cities, or null when it has nothing to do with it. The trip's own lists
 * decide both the same way (`tripPlaces`).
 */
export function placesOfTrip(page: Pick<TripPage, "trip" | "activities" | "types" | "repeats">) {
  const { cities } = tripCities(page.trip, page.activities, new Map(page.types.map((type) => [type.id, type])))
  const findHere = placeFinder<PlaceLike>([...page.activities, ...eachRepeat(page)], (card) => card)
  const where = (row: PlaceRow): "on" | "off" | null => {
    if (row.kind === "trip" && row.visits.some((visit) => visit.tripId === page.trip.id)) return "on"
    if (findHere(row.kind === "saved" ? row.saved : row.card)) return "on"
    const city = cityOf(placeFacts(row))
    return city && cities.some((each) => sameCity(each, city)) ? "off" : null
  }
  return { hasCity: cities.length > 0, where }
}

/** That he has been to a saved place: his latest stars, and the latest visit on a trip, or null for one only ticked Been here. */
export type PlaceBeen = { rating: number | null; card: TripPlace | null }

/** The saved places he has been to: visited on a trip, or ticked Been here. */
export function beenTo(saved: readonly SavedPlace[], cards: readonly TripPlace[]): ReadonlyMap<string, PlaceBeen> {
  const visited = visitRows(cards.filter((card) => card.done)).flatMap((row) => (row.kind === "trip" && row.card.place ? [row] : []))
  const find = placeFinder(visited.flatMap((row) => row.visits.map((visit) => ({ visit, row }))), ({ visit }) => visit)
  return new Map(
    saved.flatMap((place) => {
      const row = find(place)?.row
      return row || place.been ? [[place.id, { rating: row ? rowRating(row) : null, card: row?.card ?? null }] as const] : []
    })
  )
}
