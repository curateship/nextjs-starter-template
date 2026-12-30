import type { BuiltinType } from "@/lib/travel/activity-types"
import { cityOf, NO_CITY, sameCity, type City } from "@/lib/travel/city"
import { findSamePlace, samePlace, type PlaceLike } from "@/lib/travel/same-place"
import { tripCities, type CityCard, type CityTrip } from "@/lib/travel/trip-cities"
import type { CustomShellDb } from "@/server/db"
import { listSavedPlaces, type SavedPlace } from "@/server/travel/saved-places"
import { listTypes } from "@/server/travel/types"

/** The most saved places the AI is told, which keeps the question short. */
const TOLD_MAX = 60
/** A plan is sights and meals. A hotel is slept in, and the others are no places to go. */
const NOT_PLANNED: readonly (BuiltinType | null | undefined)[] = ["hotel", "flight", "transport", "work"]

type PlanPlaces = {
  /** What the AI is told of them: names, types and cities, and never his notes. "" with none to tell. */
  line: string
  /**
   * The AI's ideas for one day, each with the saved place it names, if any. One
   * saved in another city than the day's goes, and so does a second go at one
   * already used.
   */
  use: <T extends { title: string }>(ideas: readonly T[], day: number) => (T & { saved: SavedPlace | null })[]
}

/**
 * The saved places a plan for these days can use (Travel features 11, part
 * 37): in the city of one of them, and not on the trip yet. A day nothing
 * gives a city takes any of the trip's.
 */
export async function placesForPlan(
  userId: string,
  { trip, live, taken, days }: { trip: CityTrip; live: readonly CityCard[]; taken: readonly PlaceLike[]; days: readonly number[] },
  database: CustomShellDb
): Promise<PlanPlaces> {
  const [held, types] = await Promise.all([listSavedPlaces(userId, database), listTypes(userId, database)])
  const typesById = new Map(types.map((type) => [type.id, type]))
  const typeOf = (place: SavedPlace) => typesById.get(place.typeId ?? "")
  const { cities, ofDay } = tripCities(trip, live, typesById)
  const isIn = (place: SavedPlace, city: City) => {
    const own = cityOf(place)
    return own !== null && sameCity(own, city)
  }
  const fitsDay = (place: SavedPlace, day: number) => {
    const there = ofDay[day - 1]
    return (there ? [there] : cities).some((city) => isIn(place, city))
  }
  const known = held.filter(
    (place) => !NOT_PLANNED.includes(typeOf(place)?.builtin) && cities.some((city) => isIn(place, city)) && !findSamePlace(place, taken)
  )

  const usable = known.filter((place) => days.some((day) => fitsDay(place, day)))
  const byCity = cities.map((city) => ({ city, places: usable.filter((place) => isIn(place, city)) })).filter(({ places }) => places.length)
  // A few from each city in turn, so a city with a hundred leaves room for the next.
  const inTurn = Array.from({ length: Math.max(0, ...byCity.map(({ places }) => places.length)) }, (_, index) => byCity.flatMap(({ places }) => places[index] ?? [])).flat()
  const told = new Set(inTurn.slice(0, TOLD_MAX))
  const named = (place: SavedPlace) => {
    const type = typeOf(place)
    return `${(place.place?.name || place.title).replace(/\s+/g, " ")}${type ? ` (${type.name.toLowerCase()})` : ""}`
  }
  const list = byCity.flatMap(({ city, places }) => {
    const names = places.filter((place) => told.has(place)).map(named)
    return names.length ? [`in ${city.name}: ${names.join("; ")}`] : []
  })
  const dayCities = days.flatMap((day) => (ofDay[day - 1] ? [`Day ${day} is in ${ofDay[day - 1]!.name}.`] : []))
  const line = list.length
    ? [
        `They have already saved these places, ${list.join(". And ")}.`,
        'Use the saved ones before naming any other, with "title" exactly as written there and without the type, each on one day only.',
        ...dayCities,
        "Every place on a day must be in that day's city.",
      ].join(" ")
    : ""

  const used = new Set<string>()
  return {
    line,
    use: (ideas, day) =>
      ideas.flatMap((idea): (typeof idea & { saved: SavedPlace | null })[] => {
        const same = known.filter((place) => samePlace({ title: idea.title, place: null, ...NO_CITY }, place))
        if (!same.length) return [{ ...idea, saved: null }]
        const saved = same.find((place) => fitsDay(place, day) && !used.has(place.id))
        if (!saved) return []
        used.add(saved.id)
        return [{ ...idea, title: saved.title, saved }]
      }),
  }
}
