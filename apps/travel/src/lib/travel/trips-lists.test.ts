import { describe, expect, it } from "vitest"

import type { TripListRow } from "@/lib/api/travel/trips"
import type { SavedPlace } from "@/lib/api/travel/saved-places"
import type { TripPlace } from "@/lib/api/travel/trips-dashboard"
import {
  addedToTripLine,
  beenRows,
  beenCountriesOf,
  countryGroupsOf,
  mapStatesOf,
  dayOfTripLine,
  monthGroupOf,
  nextTripOf,
  placeFacts,
  rowHolds,
  rowRating,
  savedRow,
  tabOf,
  usualCurrency,
  visitCount,
  visitLine,
  visitRows,
  tripCountryGroupsOf,
  whereFromAddress,
  yearGroupsOf,
} from "@/lib/travel/trips-lists"
import { readTripsSearch, sectionOf } from "@/lib/travel/trips-search"

// Noon on 12 Nov 2026, in the reader's own time zone.
const NOW = new Date(2026, 10, 12, 12)

const trip = (patch: Partial<TripListRow>): TripListRow => ({
  id: "t",
  name: "Trip",
  destination: null,
  country: null,
  countries: [],
  days: 3,
  startDate: null,
  currency: "CAD",
  status: "planning",
  coverUrl: null,
  tags: [],
  isSample: false,
  archived: false,
  deletedAt: null,
  activityCount: 0,
  hasRepeats: false,
  rating: null,
  timeZone: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  ...patch,
})

describe("the currency New trip starts on", () => {
  it("is the newest trip's, archived trips included", () => {
    const older = trip({ id: "a", currency: "EUR", createdAt: "2026-03-01T00:00:00.000Z" })
    const newer = trip({ id: "b", currency: "CAD", archived: true, createdAt: "2026-05-01T00:00:00.000Z" })
    expect(usualCurrency([newer, older])).toBe("CAD")
    expect(usualCurrency([older, newer])).toBe("CAD")
  })

  it("leaves out the sample trip and trips in the Bin", () => {
    const own = trip({ id: "a", currency: "JPY", createdAt: "2026-03-01T00:00:00.000Z" })
    const sample = trip({ id: "s", currency: "GBP", isSample: true, createdAt: "2026-06-01T00:00:00.000Z" })
    const binned = trip({ id: "d", currency: "AUD", deletedAt: "2026-07-02T00:00:00.000Z", createdAt: "2026-07-01T00:00:00.000Z" })
    expect(usualCurrency([own, sample, binned])).toBe("JPY")
  })

  it("is US dollars with no trip of the person's own", () => {
    expect(usualCurrency([])).toBe("USD")
    expect(usualCurrency([trip({ currency: "GBP", isSample: true })])).toBe("USD")
  })
})

describe("which tab a trip is under", () => {
  it("puts the Bin first, then Archived, then Past for a trip that has ended", () => {
    expect(tabOf(trip({ deletedAt: "2026-11-01T00:00:00.000Z", archived: true }))).toBe("bin")
    expect(tabOf(trip({ archived: true }))).toBe("archived")
    expect(tabOf(trip({ startDate: "2020-01-01" }))).toBe("past")
    expect(tabOf(trip({ startDate: null }))).toBe("upcoming")
  })
})

describe("Upcoming's month folds", () => {
  it("is This month for one on now or starting this month, then Next month, Later and No dates", () => {
    expect(monthGroupOf(trip({ startDate: "2026-11-10" }), NOW)).toBe("This month")
    expect(monthGroupOf(trip({ startDate: "2026-11-28" }), NOW)).toBe("This month")
    expect(monthGroupOf(trip({ startDate: "2026-12-01" }), NOW)).toBe("Next month")
    expect(monthGroupOf(trip({ startDate: "2027-01-19" }), NOW)).toBe("Later")
    expect(monthGroupOf(trip({ startDate: null }), NOW)).toBe("No dates")
  })
})

describe("Past's folds", () => {
  it("are one per year the trip started in, newest first, keeping the order inside", () => {
    const rows = [
      trip({ id: "a", startDate: "2025-03-01" }),
      trip({ id: "new-year", startDate: "2025-12-29", days: 7 }),
      trip({ id: "b", startDate: "2026-02-01" }),
    ]
    expect(yearGroupsOf(rows).map((group) => [group.label, group.rows.map((row) => row.id)])).toEqual([
      ["2026", ["b"]],
      ["2025", ["a", "new-year"]],
    ])
    expect(yearGroupsOf([])).toEqual([])
  })
})

describe("the trip Overview leads with", () => {
  it("is the one on today, else the soonest still to come, leaving out archived and undated trips", () => {
    const soon = trip({ id: "soon", startDate: "2026-12-01" })
    const later = trip({ id: "later", startDate: "2027-03-01" })
    const archived = trip({ id: "archived", startDate: "2026-11-20", archived: true })
    const undated = trip({ id: "undated" })
    expect(nextTripOf([later, soon, archived, undated], NOW)?.id).toBe("soon")
    const onNow = trip({ id: "on", startDate: "2026-11-11", days: 4 })
    expect(nextTripOf([later, onNow, soon], NOW)?.id).toBe("on")
    expect(dayOfTripLine(onNow, NOW)).toBe("Day 2 of 4")
    expect(dayOfTripLine(soon, NOW)).toBeNull()
    expect(nextTripOf([undated], NOW)).toBeNull()
  })
})

describe("reading a country from an address", () => {
  it("takes the country from the end and the city before it, without its postcode", () => {
    expect(whereFromAddress("Hanedakuko, Ota City, Tokyo 144-0041, Japan")).toEqual({ country: "Japan", city: "Tokyo" })
    expect(whereFromAddress("Rua Augusta, Lisbon, Portugal")).toEqual({ country: "Portugal", city: "Lisbon" })
    expect(whereFromAddress("Okutan")).toBeNull()
    expect(whereFromAddress(null)).toBeNull()
    // Google leaves the country off for a reader in it.
    for (const local of ["290 Bremner Blvd, Toronto, ON M5V 3L9", "20 W 34th St., New York, NY 10001", "Pariser Platz, 10117 Berlin"]) {
      expect(whereFromAddress(local)).toBeNull()
    }
    expect(whereFromAddress("Rue de Rivoli, 75001 Paris, France")).toEqual({ country: "France", city: "Paris" })
  })

  it.each([
    ["Japan, 〒151-0053 Tokyo, Shibuya, Yoyogi, 2 Chome−14−3 北斗第一ビル １F", "Japan", "Tokyo"],
    ["1 Kinkakujicho, Kita Ward, Kyoto, 603-8361, Japan", "Japan", "Kyoto"],
    ["290 Bremner Blvd, Toronto, ON M5V 3L9, Canada", "Canada", "Toronto"],
    ["20 W 34th St., New York, NY 10001, United States", "United States", "New York"],
    ["Boston, MA, USA", "USA", "Boston"],
    ["Westminster, London SW1A 1AA, United Kingdom", "United Kingdom", "London"],
    ["Bennelong Point, Sydney NSW 2000, Australia", "Australia", "Sydney"],
    ["Piazza del Colosseo, 1, 00184 Roma RM, Italy", "Italy", "Roma"],
    ["Museumstraat 1, 1071 XX Amsterdam, Netherlands", "Netherlands", "Amsterdam"],
    ["Copacabana, Rio de Janeiro - RJ, 22021-001, Brazil", "Brazil", "Rio de Janeiro"],
    ["10 Bayfront Ave, Singapore 018956", "Singapore", null],
    ["10 Downing St, SW1A 2AA, UK", "UK", null],
  ])("reads the country and the town out of %s", (address, country, city) => {
    expect(whereFromAddress(address)).toEqual({ country, city })
  })
})

describe("the Trips dashboard's address", () => {
  it("keeps what it knows and drops the rest, Trips being the section with none", () => {
    expect(readTripsSearch({ section: "places", tab: "been", sort: "stars", group: "trip", open: "abc", junk: "x" })).toEqual({
      section: "places",
      tab: "been",
      sort: "stars",
      group: "trip",
      open: "abc",
    })
    expect(readTripsSearch({ section: "trips", show: "year", tab: "nope" })).toEqual({ open: undefined })
    expect(sectionOf(readTripsSearch({ show: "bin" }))).toBe("trips")
  })
})

describe("one row per place in Been (Travel features 6, part 15)", () => {
  const visit = (id: string, trip: string, patch: Partial<TripPlace> = {}): TripPlace => ({
    id, title: "Blue Bottle", typeId: null, photoUrl: null, website: null, phone: null, menuUrl: null, rating: null,
    goAgain: false, done: true, tripId: trip, tripName: trip, day: 1, tripStart: null, flight: false,
    place: { name: "Blue Bottle", address: "", placeId: "blue", lat: 35, lng: 139 }, ...patch,
  })
  const names = (rows: ReturnType<typeof visitRows>) => rows.map((row) => row.id)

  it("is one row with three visits, its stars from the latest visit that has any", () => {
    const cards = [
      visit("undated", "Someday", { rating: 1 }),
      visit("c", "Kyoto", { tripStart: "2099-05-01", day: 3 }),
      visit("b", "Osaka", { tripStart: "2098-05-01", rating: 4 }),
    ]
    const rows = visitRows(cards)
    expect(names(rows)).toEqual(["c"])
    const [row] = rows
    expect(row.kind === "trip" && row.visits.map((each) => each.id)).toEqual(["c", "b", "undated"])
    expect(rowRating(row)).toBe(4)
    expect(rowHolds(row, "b")).toBe(true)
    expect(row.kind === "trip" && visitLine(row.card, row.visits.length)).toBe("3 visits · Kyoto · Day 3")
  })

  it("shows it under each trip it was on, with every visit still counted", () => {
    const cards = [visit("k2", "Kyoto", { day: 2 }), visit("k3", "Kyoto", { day: 3 }), visit("o", "Osaka")]
    const rows = visitRows(cards, true)
    expect(names(rows)).toEqual(["k3", "o"])
    expect(rows.map((row) => row.kind === "trip" && row.visits.length)).toEqual([3, 3])
  })

  it("keeps two Lunches with no place apart, and two branches apart when a typed one matches both", () => {
    const lunch = { title: "Lunch", place: null }
    expect(visitRows([visit("a", "Kyoto", lunch), visit("b", "Kyoto", lunch)])).toHaveLength(2)
    const typed = visit("typed", "Kyoto", { place: { name: "blue bottle", address: "", placeId: null, lat: null, lng: null } })
    const other = visit("other", "Osaka", { place: { ...visit("x", "x").place!, placeId: "branch" } })
    const rows = visitRows([typed, visit("here", "Kyoto"), other])
    expect(rows).toHaveLength(2)
    // The typed visit has no position, so the row takes the one with it.
    expect(rows.map((row) => placeFacts(row).place?.lat)).toEqual([35, 35])
  })
})

const savedPlace = (title: string, address: string | null, patch: Partial<SavedPlace> = {}): SavedPlace => ({
  id: title,
  title,
  typeId: null,
  place: address === null ? null : { name: title, address, lat: 1, lng: 2, placeId: null },
  website: null,
  menuUrl: null,
  phone: null,
  notes: "",
  photoUrl: null,
  photoCredit: null,
  been: true,
  createdAt: "2099-01-01T00:00:00.000Z",
  deletedAt: null,
  ...patch,
})

describe("Been with places from before Travel (Travel features 7, part 4)", () => {
  const card = (id: string, title: string, patch: Partial<TripPlace> = {}) =>
    ({ id, title, typeId: null, place: { name: title, address: "", lat: null, lng: null, placeId: null }, photoUrl: null, website: null, phone: null, menuUrl: null, rating: null, goAgain: false, done: true, tripId: "t", tripName: "Tokyo", tripStart: "2025-01-01", day: 1, ...patch }) as TripPlace

  it("gives a ticked place a row, or joins it to the visits to the same place", () => {
    const rows = beenRows(
      [card("1", "Fuunji"), card("2", "Fuunji", { day: 2 }), card("3", "Wish", { done: false })],
      [savedPlace("Louvre", "Paris, France"), savedPlace("fuunji", "Yoyogi, Tokyo, Japan"), savedPlace("Rome", "Rome, Italy", { been: false })]
    )
    expect(rows.map((row) => row.id)).toEqual(["2", "Louvre"])
    const [fuunji] = rows
    if (fuunji.kind !== "trip") throw new Error("Fuunji is a trip's row")
    expect(visitCount(fuunji)).toBe(3)
    expect(rowHolds(fuunji, "fuunji")).toBe(true)
    // The visit had no position, so the saved place's is used.
    expect(placeFacts(fuunji).place?.lat).toBe(1)
  })

  it("never joins on a name alone with no place, and lists two saved copies of one place once", () => {
    const rows = beenRows([card("1", "Lunch", { place: null })], [savedPlace("Lunch", null), savedPlace("Louvre", "x"), savedPlace("louvre", "y")])
    expect(rows.map((row) => row.id)).toEqual(["1", "Lunch", "Louvre"])
  })

  it("by trip, has a row under its trip and one for Before Travel", () => {
    expect(beenRows([card("1", "Fuunji")], [savedPlace("Fuunji", "x")], true).map((row) => row.kind)).toEqual(["trip", "saved"])
  })
})

describe("Places by country (Travel features 7, part 5)", () => {
  it("sorts countries and cities A to Z, the unknown ones last, and keeps the rows' order", () => {
    const rows = [
      savedPlace("Z", "Ginza, Tokyo 104-0061, Japan"),
      savedPlace("Typed", null),
      savedPlace("One word", "Fuunji"),
      savedPlace("A", "Yoyogi, Tokyo, Japan"),
      savedPlace("Postcode only", "104-0061, Japan"),
      savedPlace("Tofu", "Kyoto, 日本"),
      savedPlace("Louvre", "75001 Paris, France"),
      savedPlace("Lake", "Shore Road, Narnia"),
    ].map(savedRow)
    expect(
      countryGroupsOf(rows).map(({ country, cities }) => [country?.name ?? null, cities.map((each) => [each.city, each.rows.map((row) => row.id)])])
    ).toEqual([
      ["France", [["Paris", ["Louvre"]]]],
      ["Japan", [["Kyoto", ["Tofu"]], ["Tokyo", ["Z", "A"]], [null, ["Postcode only"]]]],
      // A name no country has keeps its own fold, as it is written.
      ["Narnia", [["Shore Road", ["Lake"]]]],
      [null, [[null, ["Typed", "One word"]]]],
    ])
  })
})

describe("Past by country (Travel features 8, part 2)", () => {
  it("has a fold per country A to Z, a trip through two under both, and No country last", () => {
    const rows = [
      trip({ id: "both", countries: ["GB", "FR"] }),
      trip({ id: "none" }),
      trip({ id: "japan", countries: ["JP"] }),
      trip({ id: "paris", countries: ["FR"] }),
    ]
    expect(tripCountryGroupsOf(rows).map((group) => [group.label, group.rows.map((row) => row.id)])).toEqual([
      ["🇫🇷 France", ["both", "paris"]],
      ["🇯🇵 Japan", ["japan"]],
      ["🇬🇧 United Kingdom", ["both"]],
      ["No country", ["none"]],
    ])
    expect(tripCountryGroupsOf([])).toEqual([])
  })
})

describe("countries been to (Travel features 8, part 3)", () => {
  const card = (title: string, address: string, patch: Partial<TripPlace> = {}) =>
    ({ id: title, title, place: { name: title, address, lat: 1, lng: 1, placeId: title }, done: true, flight: false, tripId: "t", ...patch }) as TripPlace

  it("counts one country in two languages once, and leaves out flights, cards not done and trips in the bin", () => {
    const { countries, unknown } = beenCountriesOf(
      [
        card("Ramen", "Yoyogi, Tokyo, Japan"),
        card("Tofu", "Kyoto, 日本"),
        card("Change of planes", "60547 Frankfurt, Germany", { flight: true }),
        card("Later", "Rome, Italy", { done: false }),
        card("Binned", "Lisbon, Portugal", { tripId: "gone" }),
        card("Typed", ""),
      ],
      [savedPlace("Louvre", "75001 Paris, France"), savedPlace("Wish", "Oslo, Norway", { been: false })],
      [trip({ id: "t" }), trip({ id: "gone", deletedAt: "2099-01-01T00:00:00.000Z" })],
      []
    )
    expect(countries).toEqual([
      { code: "JP", name: "Japan", cities: ["Kyoto", "Tokyo"], places: 2 },
      { code: "FR", name: "France", cities: ["Paris"], places: 1 },
    ])
    expect(unknown).toBe(1)
  })

  it("adds a country marked Been by hand, and never a second time (part 4)", () => {
    const marks = [
      { country: "BR", mark: "been" as const },
      { country: "JP", mark: "been" as const },
      { country: "PE", mark: "want" as const },
    ]
    const { countries } = beenCountriesOf([card("Ramen", "Yoyogi, Tokyo, Japan")], [], [trip({ id: "t" })], marks)
    expect(countries).toEqual([
      { code: "JP", name: "Japan", cities: ["Tokyo"], places: 1 },
      { code: "BR", name: "Brazil", cities: [], places: 0 },
    ])
  })

  it("puts Been over planned, and planned over Want to go, with upcoming trips alone planned", () => {
    const upcoming = trip({ id: "a", countries: ["FR", "JP", "PE"] })
    const states = mapStatesOf(
      [{ code: "JP", name: "Japan", cities: [], places: 1 }, { code: null, name: "Narnia", cities: [], places: 1 }],
      [upcoming, trip({ id: "past", startDate: "2020-01-01", countries: ["IT"] }), trip({ id: "archived", archived: true, countries: ["ES"] })],
      [{ country: "PE", mark: "want" }, { country: "IS", mark: "want" }, { country: "JP", mark: "want" }]
    )
    expect(Object.fromEntries(states)).toEqual({ JP: "been", FR: "planned", PE: "planned", IS: "want" })
  })
})

it("says what adding many to a trip skipped, and nothing when none were (Travel features 7, part 2)", () => {
  expect(addedToTripLine({ added: 3, already: 0, gone: 0 }, "Tokyo")).toBeNull()
  expect(addedToTripLine({ added: 4, already: 2, gone: 0 }, "Tokyo")).toBe("4 added. 2 were already on Tokyo.")
  expect(addedToTripLine({ added: 4, already: 1, gone: 1 }, "Tokyo")).toBe("4 added. 1 was already on Tokyo. 1 is no longer in Saved places.")
  expect(addedToTripLine({ added: 0, already: 3, gone: 0 }, "Tokyo")).toBe("All 3 are already on Tokyo.")
  expect(addedToTripLine({ added: 0, already: 1, gone: 0 }, "Tokyo")).toBe("That place is already on Tokyo.")
})
