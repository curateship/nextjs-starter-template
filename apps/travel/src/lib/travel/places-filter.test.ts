import { describe, expect, it } from "vitest"

import type { SavedPlace } from "@/lib/api/travel/saved-places"
import type { TripListRow, TripPage } from "@/lib/api/travel/trips"
import type { TripPlace } from "@/lib/api/travel/trips-dashboard"
import { DEFAULT_TYPES } from "@/lib/travel/activity-types"
import { cityFields } from "@/lib/travel/city"
import { beenTo, placesOfTrip, tripsToFilterBy } from "@/lib/travel/places-filter"
import { placesFor } from "@/lib/travel/places-for"
import { tripPlaces } from "@/lib/travel/trip-places"
import { cardRow, savedRow } from "@/lib/travel/trips-lists"

/** Travel features 11, stage 5: the sums behind Filter, Been and New trip on the Trips dashboard. */

const types = DEFAULT_TYPES.map((type, index) => ({ ...type, id: `type-${type.builtin}`, position: index }))
const at = (name: string, city: string) => ({ name, address: `1 Street, ${city} 605-0862, Japan`, lat: null, lng: null, placeId: null })
const saved = (title: string, city: string | null, patch: object = {}) => {
  const place = city ? at(title, city) : null
  return { id: title, title, typeId: "type-food", place, ...cityFields(place), been: false, notes: "", line: null, photoUrl: null, menuUrl: null, phone: null, ...patch } as unknown as SavedPlace
}
const visit = (title: string, city: string, patch: object = {}) =>
  ({ ...saved(title, city), id: `visit-${title}`, tripId: "old", tripName: "Old", tripStart: "2025-03-01", day: 1, done: true, goAgain: false, rating: null, ...patch }) as unknown as TripPlace
const page = (destination: string | null, cards: object[]) =>
  ({ trip: { id: "japan", days: 3, startDate: null, timeZone: null, destination, destinationCountry: null }, activities: cards, types, repeats: [] }) as unknown as TripPage
const card = (title: string, day: number | null, city: string) => ({ ...saved(title, city), day, position: 0, nights: null, startTime: null, durationMinutes: null, dayPart: null, rating: null })

describe("Filter by trip (part 27)", () => {
  const places = [saved("Omen", "Kyoto"), saved("Hoshi", "Kyoto"), saved("Fuunji", "Tokyo"), saved("Somewhere", null)]
  const trip = page("Kyoto, Japan", [card("Omen", 1, "Kyoto")])

  it("splits the places the way the trip's own lists do", () => {
    const { where, hasCity } = placesOfTrip(trip)
    expect(hasCity).toBe(true)
    expect(places.map((place) => where(savedRow(place)))).toEqual(["on", "off", null, null])
    const own = tripPlaces(trip, { saved: places as never, past: [] })
    expect(own.yours.map((item) => item.id)).toEqual(places.filter((place) => where(savedRow(place)) === "off").map((place) => place.id))
  })

  it("a visit made on that trip is on it, and one in its city on another trip isn't yet", () => {
    const { where } = placesOfTrip(trip)
    expect(where(cardRow(visit("Gone since", "Osaka", { tripId: "japan" })))).toBe("on")
    expect(where(cardRow(visit("Menya", "Kyoto")))).toBe("off")
  })

  it("a trip nothing gives a city says so, and still knows what is on it", () => {
    const { where, hasCity } = placesOfTrip(page(null, [{ ...card("Somewhere", 1, "Kyoto"), place: null, ...cityFields(null) }]))
    expect(hasCity).toBe(false)
    expect(places.map((place) => where(savedRow(place)))).toEqual([null, null, null, "on"])
  })

  it("lists the upcoming trips soonest first, then the past ones, and no archived one or one in the Bin", () => {
    const row = (name: string, startDate: string | null, patch: object = {}) =>
      ({ id: name, name, startDate, days: 2, timeZone: null, archived: false, deletedAt: null, ...patch }) as unknown as TripListRow
    const trips = [row("Undated", null), row("Later", "2099-06-01"), row("Old", "2020-01-01"), row("Soon", "2099-01-01"), row("Older", "2019-01-01"), row("Away", null, { archived: true }), row("Gone", null, { deletedAt: "2026-01-01" })]
    expect(tripsToFilterBy(trips).map((trip) => trip.name)).toEqual(["Soon", "Later", "Undated", "Old", "Older"])
  })
})

it("Been has the latest stars, a tick with no trip has none, and two branches share nothing (part 28)", () => {
  const been = beenTo(
    [saved("Omen", "Kyoto"), saved("Ichiran", "Kyoto"), saved("Ticked", "Kyoto", { been: true }), saved("New", "Kyoto")],
    [
      visit("Omen", "Kyoto", { id: "old", rating: 2, tripStart: "2020-01-01" }),
      visit("Omen", "Kyoto", { id: "new", rating: 5 }),
      visit("Ichiran", "Tokyo", { rating: 4 }),
      visit("New", "Kyoto", { done: false, goAgain: true, rating: 3 }),
    ]
  )
  expect([...been].map(([id, { rating, card }]) => [id, rating, card?.id ?? null])).toEqual([["Omen", 5, "new"], ["Ticked", null, null]])
})

describe("your places for a new trip (part 33)", () => {
  const places = [saved("Omen", "Kyoto"), saved("Fuunji", "Tokyo"), saved("Tea", "Kyoto"), saved("Somewhere", null)]
  const titles = (destination: string) => {
    const found = placesFor(destination, places)
    return found && [found.where, ...found.places.map((place) => place.title)]
  }

  it("names a city's, however it is typed", () => {
    expect(titles("kyoto")).toEqual(["Kyoto", "Omen", "Tea"])
    expect(titles("Kyōto, Japan")).toEqual(["Kyoto", "Omen", "Tea"])
  })

  it("a country has its cities' places, city by city", () => {
    expect(titles("Japan")).toEqual(["Japan", "Omen", "Tea", "Fuunji"])
  })

  it("has none for a city half typed, somewhere new, or nothing", () => {
    expect([titles("Kyo"), titles("Lisbon"), titles("France"), titles("")]).toEqual([null, null, null, null])
  })
})
