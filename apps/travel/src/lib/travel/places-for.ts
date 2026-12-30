import { cityInWords, cityOf, sameCity, whereIs, type CityRecord } from "@/lib/travel/city"
import { countryCodeOf, countryName } from "@/lib/travel/countries"
import type { Place } from "@/lib/travel/rules"

type Saved = CityRecord & { title: string; place: Place | null }

/**
 * The saved places New trip offers once its destination names a city that has
 * some, or a country (Travel features 11, part 33). A country's come city by
 * city, A to Z. Null when there are none.
 */
export function placesFor<T extends Saved>(destination: string, saved: readonly T[]): { where: string; places: T[] } | null {
  const country = countryCodeOf(destination.trim())
  const city = cityInWords(destination, null)
  // Singapore is both, and then it is the city.
  const places = city
    ? saved.filter((place) => {
        const own = cityOf(place)
        return own !== null && sameCity(own, city)
      })
    : country
      ? saved
          .filter((place) => whereIs(place)?.code === country)
          .sort((a, b) => (cityOf(a)?.name ?? "").localeCompare(cityOf(b)?.name ?? ""))
      : []
  if (!places.length) return null
  // The name as he saved it, so "kyoto" typed reads Kyoto.
  return { where: city ? cityOf(places[0])!.name : countryName(country!), places }
}
