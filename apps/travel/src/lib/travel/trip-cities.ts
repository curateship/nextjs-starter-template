import type { Activity } from "@/lib/api/travel/trips"
import type { ActivityType, BuiltinType } from "@/lib/travel/activity-types"
import { staysForDay } from "@/lib/travel/best-order"
import { sortColumn } from "@/lib/travel/board"
import { cityInWords, cityOf, sameCity, type City } from "@/lib/travel/city"
import { areasOf, placeCardsByDay, spotsByDay } from "@/lib/travel/day-area"
import type { OnlyCity } from "@/lib/travel/repeat-rules"
import type { Place } from "@/lib/travel/rules"

/** Letters alone that short are a state or a province, such as "ON" or "NY". */
const STATE = /^[A-Z]{2,3}$/

/** The town in an address, as Google writes one: the last part before the country, without its postcode or its state. */
export function townOf(address: string) {
  const parts = address.split(",").map((part) => part.trim())
  const places = (parts.length > 1 ? parts.slice(0, -1) : parts)
    .map((part) => part.split(" ").filter((word) => !/\d/.test(word)).join(" "))
    .filter((part) => part && !STATE.test(part))
  return places.at(-1) ?? null
}

/** Each place a trip spends its days in, for "Only in" (Travel features 9, part 130), with the days spent there. */
export function citiesOf(days: number, cards: readonly Pick<Activity, "day" | "nights" | "place" | "position" | "startTime" | "durationMinutes" | "dayPart" | "id">[]): { city: OnlyCity; days: number[] }[] {
  const { areas, areaOfDay } = areasOf(spotsByDay(days, cards), null)
  const saying = placeCardsByDay(days, cards)
  return areas.map(({ latitude, longitude }, index) => {
    const own = areaOfDay.flatMap((area, day) => (area === index ? day + 1 : []))
    const place = saying[own[0] - 1]?.place
    const name = (place?.address && townOf(place.address)) || place?.name || `Day ${own[0]}'s place`
    return { city: { name, lat: latitude, lng: longitude }, days: own }
  })
}

/** What a trip's cities are read from: its destination, with the country that was looked up for it. */
export type CityTrip = { days: number; destination: string | null; destinationCountry: string | null }

/** An activity as far as its city goes. Of its place only the address says a city, so the Trips table reads no more of it. */
export type CityCard = Pick<
  Activity,
  "id" | "day" | "position" | "startTime" | "durationMinutes" | "dayPart" | "nights" | "typeId" | "city" | "cityCountry" | "cityFor" | "cityByHand"
> & { place: Pick<Place, "address"> | null }

/** The cities a trip is in, in the order he visits them, and the city of each day. A day nothing says is null. */
export type TripCities = { cities: City[]; ofDay: (City | null)[] }

/** Getting somewhere is no visit to where it starts. */
const ON_THE_WAY: readonly (BuiltinType | null | undefined)[] = ["flight", "transport"]

/**
 * Which cities a trip has (Travel features 11, shared rule 2; Tyler, 29 Dec
 * 2026: "this would be automatic"). A day's city is the one of the hotel slept
 * in that night, else of the day's first place, else the day before's. The
 * destination's own city always counts, and leads when no day names it.
 *
 * A day with no hotel can't add a new country, so a cafe at home on the way to
 * the airport adds nothing. With no destination and no hotel, any country counts.
 */
export function tripCities(
  trip: CityTrip,
  cards: readonly CityCard[],
  typesById: ReadonlyMap<string, Pick<ActivityType, "builtin">>
): TripCities {
  const home = cityInWords(trip.destination, trip.destinationCountry)
  const stays = cards.filter((card) => card.day !== null && card.nights !== null)
  const slept = Array.from({ length: trip.days }, (_, index) => {
    const stay = staysForDay(stays, index + 1).end
    return stay && cityOf(stay)
  })
  const countries = new Set([home?.country ?? trip.destinationCountry, ...slept.map((city) => city?.country)].filter(Boolean))
  const known = (city: City) => !countries.size || !city.country || countries.has(city.country)
  const byDay = new Map<number, CityCard[]>()
  for (const card of cards) if (card.day !== null) byDay.set(card.day, [...(byDay.get(card.day) ?? []), card])

  const ofDay: (City | null)[] = []
  for (const [index, night] of slept.entries()) {
    const first = () => {
      for (const card of sortColumn(byDay.get(index + 1) ?? [])) {
        if (ON_THE_WAY.includes(typesById.get(card.typeId ?? "")?.builtin)) continue
        const city = cityOf(card)
        if (city && known(city)) return city
      }
      return null
    }
    ofDay.push(night ?? first() ?? ofDay[index - 1] ?? null)
  }
  const cities: City[] = []
  const add = (city: City | null) => {
    if (city && !cities.some((held) => sameCity(held, city))) cities.push(city)
  }
  ofDay.forEach(add)
  if (home && !cities.some((held) => sameCity(held, home))) cities.unshift(home)
  return { cities, ofDay }
}
