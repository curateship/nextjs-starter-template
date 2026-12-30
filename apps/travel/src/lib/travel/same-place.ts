import { cityOf, sameCity, type CityRecord } from "@/lib/travel/city"
import type { Place } from "@/lib/travel/rules"

/**
 * Whether two cards are the same place (More Travel features part 3; Tyler:
 * "Skip it, say where"). Two places from Google match on Google's id. When
 * either has no id, the names match, ignoring case and spaces: a card's place
 * name, or its own name when it has no place. The same name in two different
 * cities is two branches, so two places (Travel features 11, part 3); with a
 * city missing on either side the name decides.
 */
export type PlaceLike = CityRecord & { title: string; place: Pick<Place, "name" | "address" | "placeId"> | null }

/** A place's name as two are compared: no case, no spaces. */
export function placeNameKey(card: Pick<PlaceLike, "title"> & { place: Pick<Place, "name"> | null }) {
  return (card.place?.name || card.title).toLowerCase().replace(/\s+/g, "")
}

export function samePlace(a: PlaceLike, b: PlaceLike) {
  const aId = a.place?.placeId
  const bId = b.place?.placeId
  if (aId && bId) return aId === bId
  const name = placeNameKey(a)
  if (!name.length || name !== placeNameKey(b)) return false
  const [aCity, bCity] = [cityOf(a), cityOf(b)]
  return !aCity || !bCity || sameCity(aCity, bCity)
}

/** The first of `cards` that is the same place as `card`, or undefined. */
export function findSamePlace<T extends PlaceLike>(card: PlaceLike, cards: readonly T[]) {
  return cards.find((other) => samePlace(card, other))
}

/** Finds the same place among many, comparing a card only with the ones that have its name or its Google id. */
export function placeFinder<T>(items: readonly T[], cardOf: (item: T) => PlaceLike) {
  const keysOf = (card: PlaceLike) => [`name:${placeNameKey(card)}`, ...(card.place?.placeId ? [`id:${card.place.placeId}`] : [])]
  const near = new Map<string, T[]>()
  for (const item of items) for (const key of keysOf(cardOf(item))) near.set(key, [...(near.get(key) ?? []), item])
  return (card: PlaceLike) => keysOf(card).flatMap((key) => near.get(key) ?? []).find((item) => samePlace(cardOf(item), card))
}
