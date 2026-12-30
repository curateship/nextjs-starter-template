import { describe, expect, it } from "vitest"

import { cityFields } from "@/lib/travel/city"
import { tripCities, type CityCard } from "@/lib/travel/trip-cities"

const TYPES = new Map(
  (["flight", "hotel", "food", "sight", "transport", "work", "other"] as const).map((builtin) => [builtin as string, { builtin }])
)
const TOKYO = "1-1 Yoyogi, Shibuya City, Tokyo 151-0053, Japan"
const KYOTO = "Kiyomizu, Higashiyama Ward, Kyoto 605-0862, Japan"
const TORONTO = "290 Bremner Blvd, Toronto, ON M5V 3L9, Canada"

let made = 0
function card(typeId: string, day: number | null, address: string, patch: Partial<CityCard> = {}): CityCard {
  const place = address ? { name: "Somewhere", address, lat: null, lng: null, placeId: null } : null
  made += 1
  return {
    id: `card-${made}`, day, position: made, startTime: null, durationMinutes: null, dayPart: null, nights: null, typeId, place, ...cityFields(place), ...patch,
  }
}
const japan = { days: 6, destination: "Japan", destinationCountry: "JP" }
const names = ({ cities }: ReturnType<typeof tripCities>) => cities.map((city) => city.name)
const days = ({ ofDay }: ReturnType<typeof tripCities>) => ofDay.map((city) => city?.name ?? null)

describe("the cities a trip has (Travel features 11, part 2)", () => {
  it("gives two cities with their days for three nights in each", () => {
    const found = tripCities(japan, [card("hotel", 1, TOKYO, { nights: 3 }), card("hotel", 4, KYOTO, { nights: 3 })], TYPES)
    expect(names(found)).toEqual(["Tokyo", "Kyoto"])
    expect(days(found)).toEqual(["Tokyo", "Tokyo", "Tokyo", "Kyoto", "Kyoto", "Kyoto"])
  })

  it("adds nothing for a flight out of Toronto and a cafe there that morning", () => {
    const cards = [card("flight", 1, TORONTO), card("food", 1, TORONTO), card("hotel", 2, TOKYO, { nights: 4 })]
    expect(names(tripCities(japan, cards, TYPES))).toEqual(["Tokyo"])
    // With nothing to say which country the trip is in, any place counts.
    expect(names(tripCities({ days: 2, destination: null, destinationCountry: null }, [card("food", 1, TORONTO)], TYPES))).toEqual(["Toronto"])
  })

  it("takes a day's first place when no hotel says, then the day before, and leaves Ideas out", () => {
    const cards = [card("sight", 1, KYOTO), card("sight", 3, TOKYO), card("food", 3, KYOTO), card("sight", null, "Nara, 630-8211, Japan")]
    expect(days(tripCities(japan, cards, TYPES))).toEqual(["Kyoto", "Kyoto", "Tokyo", "Tokyo", "Tokyo", "Tokyo"])
  })

  it("always counts the destination's own city, and none for a country", () => {
    const empty = (destination: string, destinationCountry: string | null) => names(tripCities({ days: 1, destination, destinationCountry }, [], TYPES))
    expect(empty("Tokyo, Japan", "JP")).toEqual(["Tokyo"])
    expect(empty("Austin, TX", "US")).toEqual(["Austin"])
    expect(empty("Kyoto", "JP")).toEqual(["Kyoto"])
    expect(empty("Japan", "JP")).toEqual([])
    expect(empty("Tokyo, Kyoto and Osaka", "JP")).toEqual([])
  })
})
