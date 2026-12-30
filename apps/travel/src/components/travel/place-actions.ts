import { cityOf, sameCity, type City, type CityRecord } from "@/lib/travel/city"
import type { Place } from "@/lib/travel/rules"
import { placeFacts, type PlaceRow } from "@/lib/travel/trips-lists"

/** A place on its way to a trip: a saved one, one from a trip he went on, or any activity or repeat of a trip that is open. */
export type GoingPlace = { id: string; from: "saved" | "trip" | "card"; typeId: string | null; city: City | null }

/**
 * A place in Places as Add to a trip takes it, or null when it can't go
 * (Travel polish 7, part 23): any saved place out of the Bin, and a place from a
 * trip once a visit is ticked Would go again. The right panel's foot and the
 * row's right-click menu both ask it, so they never differ.
 */
export function goingPlace(row: PlaceRow): GoingPlace | null {
  const facts = { typeId: placeFacts(row).typeId, city: cityOf(placeFacts(row)) }
  if (row.kind === "saved") return row.saved.deletedAt ? null : { id: row.saved.id, from: "saved", ...facts }
  const again = row.visits.find((visit) => visit.goAgain)
  return again ? { id: again.id, from: "trip", ...facts } : null
}

/** An activity or a repeat of the trip that is open, on its way to another trip (Travel features 11, part 31). */
export const goingCard = (card: CityRecord & { id: string; typeId: string | null; place: Place | null }): GoingPlace => ({
  id: card.id,
  from: "card",
  typeId: card.typeId,
  city: cityOf(card),
})

/** The city most of these are in, the first of them when two tie, or null when none has one (Travel features 11, part 30). */
export function sharedCity(places: readonly Pick<GoingPlace, "city">[]): City | null {
  const cities = places.flatMap(({ city }) => city ?? [])
  const count = (city: City) => cities.filter((each) => sameCity(each, city)).length
  return cities.reduce<City | null>((most, city) => (most && count(most) >= count(city) ? most : city), null)
}
