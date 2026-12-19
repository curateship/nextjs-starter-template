import { describe, expect, it } from "vitest"

import type { TripListRow } from "@/lib/api/travel/trips"
import type { TripPlace } from "@/lib/api/travel/trips-dashboard"
import {
  dayOfTripLine,
  monthGroupOf,
  nextTripOf,
  placeFacts,
  rowHolds,
  rowRating,
  tabOf,
  usualCurrency,
  visitLine,
  visitRows,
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
    goAgain: false, done: true, tripId: trip, tripName: trip, day: 1, tripStart: null,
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
