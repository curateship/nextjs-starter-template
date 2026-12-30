import type { SavedPlace } from "@/lib/api/travel/saved-places"
import type { Activity, TripPage } from "@/lib/api/travel/trips"
import type { TripPlace } from "@/lib/api/travel/trips-dashboard"
import type { ActivityType, BuiltinType } from "@/lib/travel/activity-types"
import { sortColumn } from "@/lib/travel/board"
import { cityOf, sameCity, whereIs, type City, type CityRecord } from "@/lib/travel/city"
import { placeNoteLine } from "@/lib/travel/notes"
import { eachRepeat, type RepeatCard } from "@/lib/travel/repeat-cards"
import type { Place } from "@/lib/travel/rules"
import { placeFinder } from "@/lib/travel/same-place"
import { tripCities, type TripCities } from "@/lib/travel/trip-cities"
import { visitRows } from "@/lib/travel/trips-lists"

/**
 * What a trip's place lists hold (Travel features 11, shared rule 3; Tyler,
 * 30 Dec 2026: "On the trip, then saved ones"). The Places block's numbers, its
 * lists, Search your Places, the trip's search and the Trips dashboard all
 * read this, so they can't disagree. Pure, so it is tested without a page.
 */

/** A saved place as the trip page holds it: the first line of its notes in place of all of them. */
export type TripSavedPlace = Omit<SavedPlace, "notes"> & { line: string | null }
/** What a trip page loads beside the trip: his saved places, and the places of his other trips that were done or he would go back to. */
export type YourPlaces = {
  saved: TripSavedPlace[]
  past: TripPlace[]
  /** Whether he has another trip to add a place to (part 31). A copy kept in the browser from before has none. */
  otherTrips?: boolean
}

type Facts = {
  /** The card's id, the repeat's own, the saved place's, or the latest visit's. */
  id: string
  title: string
  typeId: string | null
  place: Place | null
  city: City | null
  /** The first line of its notes, or null. */
  line: string | null
  photoUrl: string | null
  menuUrl: string | null
  phone: string | null
  /** His stars: the card's own, or the latest visit's on another trip. */
  rating: number | null
}
/** One on the trip: an activity, or a repeat, whatever its days. */
export type OnTripItem = Facts & ({ kind: "card"; card: Activity } | { kind: "repeat"; card: RepeatCard })
/** One not on it yet: a saved place, or one only ever on other trips. `visits` are those trips' cards, the latest first. */
export type YourItem = Facts & { visits: TripPlace[] } & ({ kind: "saved"; saved: TripSavedPlace } | { kind: "past" })
export type PlaceItem = OnTripItem | YourItem

export type TripPlaces = {
  cities: TripCities
  /** On this trip: by day, then the repeats, then Ideas. */
  onTrip: OnTripItem[]
  /** Saved, or from another trip, in this trip's cities and not on it yet, by city in the order he visits. */
  yours: YourItem[]
  /** Saved ones with no city, which a list says are there (shared rule 4). Empty while the trip has no city, since `yours` is then every one. */
  noCity: YourItem[]
  /** The ones in other cities, for a search that finds nothing here. */
  elsewhere: YourItem[]
}

/** Getting around and working are no places to go. */
export const NOT_PLACES: readonly (BuiltinType | null | undefined)[] = ["flight", "transport", "work"]
/** What `list` holds for All places, in the address too. */
export const ALL_PLACES = "all"

type Source = CityRecord & Omit<Facts, "city" | "line" | "rating">
const factsOf = (source: Source, line: string | null, rating: number | null): Facts => ({
  id: source.id,
  title: source.title,
  typeId: source.typeId,
  place: source.place,
  city: cityOf(source),
  line,
  photoUrl: source.photoUrl,
  menuUrl: source.menuUrl,
  phone: source.phone,
  rating,
})

/** The latest visit's stars, or an earlier one's when that has none. */
const starsOf = (visits: readonly TripPlace[]) => visits.find((visit) => visit.rating !== null)?.rating ?? null

/** `today` is the trip's day that is today, whose city both groups then start with (part 21). */
export function tripPlaces(
  page: Pick<TripPage, "trip" | "activities" | "types" | "repeats">,
  { saved, past }: YourPlaces,
  today: number | null = null
): TripPlaces {
  const typesById = new Map(page.types.map((type) => [type.id, type]))
  const read = tripCities(page.trip, page.activities, typesById)
  const here = today === null ? null : (read.ofDay[today - 1] ?? null)
  const cities = { ...read, cities: here ? [here, ...read.cities.filter((city) => !sameCity(city, here))] : read.cities }
  /** Where a city stands in the trip's order. One that isn't the trip's, and none, come after. */
  const rank = (city: City | null) => {
    const index = city ? cities.cities.findIndex((each) => sameCity(each, city)) : -1
    return index === -1 ? cities.cities.length : index
  }

  const days = Array.from({ length: page.trip.days }, (_, index) => sortColumn(page.activities.filter((card) => card.day === index + 1)))
  const onDay = (card: Activity): OnTripItem => ({ ...factsOf(card, placeNoteLine(card.notes), card.rating), kind: "card", card })
  const onTrip: OnTripItem[] = [
    ...days.flat().map(onDay),
    ...eachRepeat(page).map((card): OnTripItem => ({ ...factsOf(card, placeNoteLine(card.notes), card.rating), kind: "repeat", card })),
    ...sortColumn(page.activities.filter((card) => card.day === null)).map(onDay),
  ]
  if (here) onTrip.sort((a, b) => Number(rank(a.city) !== 0) - Number(rank(b.city) !== 0))

  const findHere = placeFinder(onTrip, (item) => item.card)
  // Every visit to one place is one row, and one that is saved too is the saved place with its visits.
  const visited = visitRows(past).flatMap((row) => (row.kind === "trip" && row.card.place ? [row.visits] : []))
  const findVisits = placeFinder(visited.flatMap((visits) => visits.map((visit) => ({ visit, visits }))), ({ visit }) => visit)
  const joined = new Set<TripPlace[]>()
  const ofSaved = (place: TripSavedPlace): YourItem => {
    const visits = findVisits(place)?.visits ?? []
    joined.add(visits)
    return { ...factsOf(place, place.line, starsOf(visits)), kind: "saved", saved: place, visits }
  }
  const all: YourItem[] = [
    ...saved.map(ofSaved),
    ...visited.flatMap((visits): YourItem[] => {
      if (joined.has(visits)) return []
      const [latest] = visits
      return [{ ...factsOf(latest, latest.line, starsOf(visits)), kind: "past", visits }]
    }),
  ].filter((item) => !findHere(item.kind === "saved" ? item.saved : item.visits[0]))

  const anywhere = !cities.cities.length
  const inOrder = (items: YourItem[]) => items.map((item) => ({ item, rank: rank(item.city) })).sort((a, b) => a.rank - b.rank).map(({ item }) => item)
  const inCities = (item: YourItem) => rank(item.city) < cities.cities.length
  return {
    cities,
    onTrip,
    yours: anywhere ? byCityName(all) : inOrder(all.filter(inCities)),
    noCity: anywhere ? [] : all.filter((item) => !item.city && item.kind === "saved"),
    elsewhere: anywhere ? [] : byCityName(all.filter((item) => item.city && !inCities(item))),
  }
}

/** A to Z by city, the ones with none last. */
const byCityName = (items: YourItem[]) =>
  [...items].sort((a, b) => Number(!a.city) - Number(!b.city) || (a.city?.name ?? "").localeCompare(b.city?.name ?? ""))

/**
 * Whether a list holds a place. A type's list holds its own, and Other's holds
 * the ones with no type too, as the Board's filter does. All places leaves out
 * getting around and work, and a card such as "Pack": only a name, with no type
 * or Other. Every saved place with another type is there.
 */
export function inList(item: PlaceItem, list: string, types: readonly Pick<ActivityType, "id" | "builtin">[]) {
  const type = types.find((each) => each.id === item.typeId)
  if (list !== ALL_PLACES) return type ? type.id === list : types.find((each) => each.id === list)?.builtin === "other"
  if (NOT_PLACES.includes(type?.builtin)) return false
  const untyped = !type || type.builtin === "other"
  return !(untyped && isOnlyName(item))
}

/** A card on the trip with nothing but a name, such as "Lunch". A saved place is a place whatever it says. */
const isOnlyName = (item: PlaceItem) => !item.place && (item.kind === "card" || item.kind === "repeat")

/** One list's places, both groups. */
export function placesOfList(places: TripPlaces, list: string, types: readonly Pick<ActivityType, "id" | "builtin">[]): TripPlaces {
  const kept = <T extends PlaceItem>(items: readonly T[]) => items.filter((item) => inList(item, list, types))
  return { ...places, onTrip: kept(places.onTrip), yours: kept(places.yours), noCity: kept(places.noCity), elsewhere: kept(places.elsewhere) }
}

/** The places a search and a city leave. A search finds a name, an address, a city or a country, so "Japan" finds 日本. */
export function findPlaces(places: TripPlaces, { q = "", city = null }: { q?: string; city?: City | null }): TripPlaces {
  const needle = q.trim().toLowerCase()
  const finds = (item: PlaceItem) => {
    if (!needle) return true
    const source = item.kind === "card" || item.kind === "repeat" ? item.card : item.kind === "saved" ? item.saved : item.visits[0]
    const country = whereIs(source)?.name
    return [item.title, item.place?.name, item.place?.address, item.city?.name, country].some((words) => words?.toLowerCase().includes(needle))
  }
  const kept = <T extends PlaceItem>(items: readonly T[], anyCity = false) =>
    items.filter((item) => finds(item) && (anyCity || !city || (item.city !== null && sameCity(item.city, city))))
  return { ...places, onTrip: kept(places.onTrip), yours: kept(places.yours), noCity: kept(places.noCity, true), elsewhere: kept(places.elsewhere, true) }
}

/** Places under their city's name, in the order they come. `label` is null for the ones with no city. */
export function cityGroups<T extends Facts>(items: readonly T[]): { label: string | null; items: T[] }[] {
  const groups: { label: string | null; city: City | null; items: T[] }[] = []
  for (const item of items) {
    const held = groups.find((group) => (group.city && item.city ? sameCity(group.city, item.city) : group.city === item.city))
    if (held) held.items.push(item)
    else groups.push({ label: item.city?.name ?? null, city: item.city, items: [item] })
  }
  return groups.map(({ label, items: held }) => ({ label, items: held }))
}

/** "Kyoto", to go to first on a day there. */
export function cityFirst(items: readonly YourItem[], city: City | null): YourItem[] {
  if (!city) return [...items]
  const isThere = (item: YourItem) => item.city !== null && sameCity(item.city, city)
  return [...items.filter(isThere), ...items.filter((item) => !isThere(item))]
}
