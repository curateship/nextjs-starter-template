import { describe, expect, it } from "vitest"

import type { Activity, TripPage } from "@/lib/api/travel/trips"
import type { TripPlace } from "@/lib/api/travel/trips-dashboard"
import { DEFAULT_TYPES, type ActivityType } from "@/lib/travel/activity-types"
import { cityFields, NO_CITY } from "@/lib/travel/city"
import { ALL_PLACES, cityFirst, cityGroups, findPlaces, inList, placesOfList, tripPlaces, type TripSavedPlace } from "@/lib/travel/trip-places"

/** Travel features 11, shared rule 3: what a trip's place lists hold. */

const types: ActivityType[] = DEFAULT_TYPES.map((type, index) => ({ ...type, id: type.builtin!, position: index }))
const ADDRESS = {
  Tokyo: "1-1 Yoyogi, Shibuya City, Tokyo 151-0053, Japan",
  Kyoto: "Kiyomizu, Higashiyama Ward, Kyoto 605-0862, Japan",
  Osaka: "1-1 Dotonbori, Chuo Ward, Osaka 542-0071, Japan",
}
const placeIn = (name: string, city: keyof typeof ADDRESS | null) => (city ? { name, address: ADDRESS[city], lat: null, lng: null, placeId: `${name}-${city}` } : null)
const shared = { photoUrl: null, photoCredit: null, website: null, menuUrl: null, phone: null }

function card(title: string, day: number | null, typeId: string | null, city: keyof typeof ADDRESS | null = null, patch: Partial<Activity> = {}): Activity {
  const place = placeIn(title, city)
  return {
    id: title, tripId: "trip", title, day, position: 0, typeId, place, ...cityFields(place), ...shared, notes: "", startTime: null, dayPart: null, durationMinutes: null,
    nights: null, rating: null, done: false, goAgain: false, ...patch,
  } as Activity
}
function saved(title: string, typeId: string | null, city: keyof typeof ADDRESS | null, patch: Partial<TripSavedPlace> = {}): TripSavedPlace {
  const place = placeIn(title, city)
  return { id: `saved-${title}`, title, typeId, place, ...cityFields(place), ...shared, line: null, been: false, deletedAt: null, ...patch } as TripSavedPlace
}
function past(title: string, typeId: string | null, city: keyof typeof ADDRESS, patch: Partial<TripPlace> = {}): TripPlace {
  const place = placeIn(title, city)
  return {
    id: `past-${title}`, title, typeId, place, ...cityFields(place), ...shared, line: null, rating: null, goAgain: false, done: true, tripId: "old", tripName: "Old trip",
    tripStart: "2025-01-01", day: 1, flight: false, ...patch,
  }
}
const page = (activities: Activity[], patch: Partial<TripPage["trip"]> = {}) =>
  ({ trip: { id: "trip", days: 4, destination: "Japan", destinationCountry: "JP", ...patch }, activities, types }) as unknown as TripPage
const names = (items: readonly { title: string }[]) => items.map((item) => item.title)

const HOTELS = [card("Hotel Shibuya", 1, "hotel", "Tokyo", { nights: 2 }), card("Hotel Nishi", 3, "hotel", "Kyoto", { nights: 1 })]

describe("a trip's places", () => {
  it("has the ones on it by day then Ideas, and the saved ones of its cities in the order he visits", () => {
    const places = tripPlaces(page([card("Tea", null, "cafe"), card("Ramen", 2, "food", "Tokyo"), ...HOTELS]), {
      saved: [saved("Temple", "sight", "Kyoto"), saved("Sushi", "food", "Tokyo"), saved("Takoyaki", "food", "Osaka"), saved("Somewhere", "food", null)],
      past: [],
    })
    expect(names(places.onTrip)).toEqual(["Hotel Shibuya", "Ramen", "Hotel Nishi", "Tea"])
    expect(names(places.yours)).toEqual(["Sushi", "Temple"])
    expect(names(places.noCity)).toEqual(["Somewhere"])
    expect(names(places.elsewhere)).toEqual(["Takoyaki"])
  })

  it("never lists a saved one that is on the trip, and does list a second branch", () => {
    const ramen = card("Ichiran", 1, "food", "Tokyo")
    const places = tripPlaces(page([...HOTELS, ramen]), {
      saved: [saved("Ichiran", "food", "Tokyo", { place: ramen.place }), saved("Ichiran", "food", "Kyoto", { id: "kyoto-branch" })],
      past: [],
    })
    expect(places.yours.map((item) => item.id)).toEqual(["kyoto-branch"])
  })

  it("lists every saved place, A to Z by city, on a trip with no city", () => {
    const places = tripPlaces(page([]), { saved: [saved("Nowhere", "food", null), saved("Temple", "sight", "Kyoto"), saved("Sushi", "food", "Tokyo")], past: [] })
    expect(places.cities.cities).toEqual([])
    expect(names(places.yours)).toEqual(["Temple", "Sushi", "Nowhere"])
    expect([places.noCity, places.elsewhere]).toEqual([[], []])
  })

  it("adds places from past trips once each, with their visits and the latest stars", () => {
    const places = tripPlaces(page(HOTELS), {
      saved: [saved("Sushi", "food", "Tokyo")],
      past: [
        past("Sushi", "food", "Tokyo", { rating: 4 }),
        past("Curry", "food", "Tokyo", { id: "curry-new", tripStart: "2026-01-01" }),
        past("Curry", "food", "Tokyo", { id: "curry-old", rating: 5 }),
      ],
    })
    expect(places.yours.map((item) => [item.kind, item.title, item.rating, item.visits.length])).toEqual([["saved", "Sushi", 4, 1], ["past", "Curry", 5, 2]])
  })

  it("puts today's city first in both groups", () => {
    const own = { saved: [saved("Sushi", "food", "Tokyo"), saved("Temple", "sight", "Kyoto")], past: [] }
    const places = tripPlaces(page([...HOTELS, card("Walk", 1, "sight", "Tokyo")]), own, 3)
    expect(places.cities.cities.map((city) => city.name)).toEqual(["Kyoto", "Tokyo"])
    expect(names(places.onTrip)[0]).toBe("Hotel Nishi")
    expect(names(places.yours)).toEqual(["Temple", "Sushi"])
  })
})

describe("one list of a trip's places", () => {
  const all = tripPlaces(page([card("Lunch", 1, "food"), card("Pack", 1, null), card("Museum", 1, null, "Tokyo"), card("Train", 1, "transport", "Tokyo"), card("Old type", 1, "gone")]), {
    saved: [saved("Bare", null, "Tokyo"), saved("Desk", "work", "Tokyo")],
    past: [],
  })

  it("holds its own type, a card that is only a name too", () => {
    expect(names(placesOfList(all, "food", types).onTrip)).toEqual(["Lunch"])
    expect(names(placesOfList(all, "transport", types).onTrip)).toEqual(["Train"])
  })

  it("puts no type and a removed type under Other", () => {
    expect(names(placesOfList(all, "other", types).onTrip)).toEqual(["Pack", "Museum", "Old type"])
    expect(names(placesOfList(all, "other", types).yours)).toEqual(["Bare"])
  })

  it("All places leaves out getting around, work and a name that is no place, never a saved one", () => {
    const list = placesOfList(all, ALL_PLACES, types)
    expect(names(list.onTrip)).toEqual(["Lunch", "Museum"])
    expect(names(list.yours)).toEqual(["Bare"])
    expect(inList(all.yours[0], ALL_PLACES, types)).toBe(true)
  })
})

describe("finding and grouping", () => {
  const places = tripPlaces(page(HOTELS), { saved: [saved("Sushi", "food", "Tokyo"), saved("Temple", "sight", "Kyoto"), saved("Takoyaki", "food", "Osaka")], past: [] })

  it("finds a name, a city and a country", () => {
    expect(names(findPlaces(places, { q: "kyoto" }).yours)).toEqual(["Temple"])
    expect(names(findPlaces(places, { q: "japan" }).yours)).toEqual(["Sushi", "Temple"])
    expect(names(findPlaces(places, { q: "tako" }).elsewhere)).toEqual(["Takoyaki"])
  })

  it("groups by city in their order, and a day's own city goes first", () => {
    expect(cityGroups(places.yours).map(({ label, items }) => [label, names(items)])).toEqual([["Tokyo", ["Sushi"]], ["Kyoto", ["Temple"]]])
    expect(names(cityFirst(places.yours, { name: "Kyōto", country: "JP" }))).toEqual(["Temple", "Sushi"])
    expect(NO_CITY.city).toBeNull()
  })
})
