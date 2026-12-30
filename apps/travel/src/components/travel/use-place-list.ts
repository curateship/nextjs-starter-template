import * as React from "react"

import { useTrip } from "@/components/travel/trip-context"
import { sameCity, type City } from "@/lib/travel/city"
import { cityKey } from "@/lib/travel/place-lists"
import { ALL_PLACES, findPlaces, placesOfList, type PlaceItem } from "@/lib/travel/trip-places"

/** Whether an address's open place is this one. A repeat is open on one of its days, and a place from past trips by any visit. */
function isOpen(item: PlaceItem, open: string) {
  if (item.id === open || open.startsWith(`${item.id}~`)) return true
  return (item.kind === "past" || item.kind === "saved") && item.visits.some((visit) => visit.id === open)
}

/**
 * The open list as its search and city leave it, and the place shown on the
 * right, read by the middle and the right panel alike (Travel features 11,
 * part 12). With none clicked, or the one clicked gone, that is the list's first.
 */
export function usePlaceList() {
  const { page, places, list } = useTrip()
  const key = list?.key ?? ALL_PLACES
  const q = list?.q ?? ""
  const whole = React.useMemo(() => placesOfList(places, key, page.types), [key, page.types, places])
  /** The cities to pick in Filter: the trip's, then any other a place on it is in. */
  const cities = React.useMemo(() => {
    const all: City[] = [...places.cities.cities]
    for (const { city } of [...whole.onTrip, ...whole.yours]) if (city && !all.some((each) => sameCity(each, city))) all.push(city)
    return all
  }, [places.cities.cities, whole])
  const city = cities.find((each) => cityKey(each) === list?.city) ?? null
  const found = React.useMemo(() => findPlaces(whole, { q, city }), [city, q, whole])
  const narrowed = Boolean(q.trim() || city)
  const shown = React.useMemo((): PlaceItem | null => {
    const open = list?.open
    const among = (each: typeof places) => [...each.onTrip, ...each.yours, ...each.noCity, ...each.elsewhere]
    const clicked = open ? (among(found).find((item) => isOpen(item, open)) ?? (narrowed ? undefined : among(places).find((item) => isOpen(item, open)))) : undefined
    return clicked ?? found.onTrip[0] ?? found.yours[0] ?? null
  }, [found, list?.open, narrowed, places])
  return { key, q, cities, city, narrowed, whole, found, shown }
}
