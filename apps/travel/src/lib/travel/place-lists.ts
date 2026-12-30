import { DEFAULT_TYPES, type ActivityType, type BuiltinType } from "@/lib/travel/activity-types"
import { cityNameKey, type City } from "@/lib/travel/city"
import { ALL_PLACES } from "@/lib/travel/trip-places"

/** What a trip's lists of places are called, and the order the Places block has them in (Travel features 11, part 12). */

type Named = Pick<ActivityType, "id" | "name" | "builtin">

const LIST_NAMES: Partial<Record<BuiltinType, string>> = { food: "Restaurants", cafe: "Cafes", sight: "Sights", hotel: "Hotels", flight: "Flights" }

/** "Restaurants" for a type he never renamed, else its name as he typed it. */
export function listName(list: string, types: readonly Named[]) {
  const type = types.find((each) => each.id === list)
  if (!type) return "All places"
  const own = DEFAULT_TYPES.find((each) => each.builtin === type.builtin)?.name !== type.name
  return (!own && type.builtin && LIST_NAMES[type.builtin]) || type.name
}

/** "restaurants" in a sentence, or "places" where the list has no such word. "1 saved restaurant" takes the singular. */
export function listWords(list: string, types: readonly Named[], count = 2) {
  const name = listName(list, types)
  const word = Object.values(LIST_NAMES).includes(name) ? name.toLowerCase() : "places"
  return count === 1 ? word.slice(0, -1) : word
}

/** Restaurants, Cafes, Sights and Hotels, then the types he made, then the ones that start hidden. */
const FIRST: readonly (BuiltinType | null)[] = ["food", "cafe", "sight", "hotel"]
const HIDDEN: readonly (BuiltinType | null)[] = ["flight", "transport", "work", "other"]

export function typesInOrder<T extends Named>(types: readonly T[]): T[] {
  const rank = ({ builtin }: Named) =>
    FIRST.includes(builtin) ? FIRST.indexOf(builtin) : HIDDEN.includes(builtin) ? 10 + HIDDEN.indexOf(builtin) : 5
  return [...types].sort((a, b) => rank(a) - rank(b))
}

/** The types with no row: the ones he hid, or Flight, Transport, Work and Other until he changes any. */
export const hiddenTypes = (hidden: readonly string[] | null | undefined, types: readonly Named[]) =>
  new Set(hidden ?? types.filter(({ builtin }) => HIDDEN.includes(builtin)).map(({ id }) => id))

/** The list an address asks for. One for a type that was removed is All places. */
export const readList = (list: string | undefined, types: readonly Named[]) =>
  list === undefined ? null : types.some((type) => type.id === list) ? list : ALL_PLACES

/** A city as the address has it. */
export const cityKey = (city: City) => `${cityNameKey(city.name)}.${city.country ?? ""}`
