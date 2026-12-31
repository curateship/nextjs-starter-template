import { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { CustomShellDb } from "@/server/db"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { travelTrips } from "@/server/travel/schema"
import { loadTripPins } from "@/server/travel/trip-admin"
import { fillTripCountries, readTripDestination } from "@/server/travel/trip-destination"
import { binTrip, createTrip, loadTripsPage, updateTrip } from "@/server/travel/trips"
import { findPlace, forgetWeather, lookUpPlace, type FoundPlace } from "@/server/travel/weather"

let client: PGlite
let database: CustomShellDb
let anna: CustomShellUser

beforeEach(async () => {
  ;({ client, db: database } = await createTestDatabase())
  anna = await insertUser(database)
})

afterEach(async () => {
  await client.close()
  vi.unstubAllGlobals()
  forgetWeather()
})

const KNOWN: Record<string, { timeZone: string; countryCode: string }> = {
  Tokyo: { timeZone: "Asia/Tokyo", countryCode: "JP" },
  Lisbon: { timeZone: "Europe/Lisbon", countryCode: "PT" },
}

/** A place search that knows Tokyo and Lisbon, remembering what it was asked. While `down`, it can't be asked. */
function places() {
  const asked: string[] = []
  const state = { down: false }
  const find = async (name: string): Promise<FoundPlace | null> => {
    asked.push(name)
    if (state.down) return null
    const known = KNOWN[name]
    return known
      ? { point: { latitude: 0, longitude: 0, ...known }, countryCode: known.countryCode }
      : { point: null, countryCode: null }
  }
  return { find, asked, state }
}

async function zoneOf(tripId: string) {
  const [row] = await database
    .select({ timeZone: travelTrips.timeZone, guessed: travelTrips.timeZoneGuessed })
    .from(travelTrips)
    .where(eq(travelTrips.id, tripId))
  return row
}

/** The country as the Trips table gets it. */
async function countryOf(tripId: string) {
  const { trips } = await loadTripsPage(anna.id, database)
  return trips.find((trip) => trip.id === tripId)!.country
}

async function newTrip(destination: string) {
  const { id } = await createTrip(anna.id, { name: "Away", destination, days: 3, currency: "USD", startDate: null }, database)
  return id
}

describe("a destination's time zone", () => {
  it("fills a new trip's time zone from its destination", async () => {
    const id = await newTrip("Tokyo")
    await readTripDestination(anna.id, id, places().find, database)
    expect(await zoneOf(id)).toEqual({ timeZone: "Asia/Tokyo", guessed: true })
  })

  it("changes a guessed time zone when the destination changes", async () => {
    const id = await newTrip("Tokyo")
    const { find } = places()
    await readTripDestination(anna.id, id, find, database)
    await updateTrip(anna.id, { tripId: id, destination: "Lisbon" }, database)
    await readTripDestination(anna.id, id, find, database)
    expect(await zoneOf(id)).toEqual({ timeZone: "Europe/Lisbon", guessed: true })
  })

  it("never changes a time zone picked in Trip settings", async () => {
    const id = await newTrip("Tokyo")
    const { find, asked } = places()
    await readTripDestination(anna.id, id, find, database)
    await updateTrip(anna.id, { tripId: id, timeZone: "America/New_York" }, database)
    await updateTrip(anna.id, { tripId: id, destination: "Lisbon" }, database)
    await readTripDestination(anna.id, id, find, database)
    expect(await zoneOf(id)).toEqual({ timeZone: "America/New_York", guessed: false })
    // The new destination is still searched, for its country.
    expect(asked).toEqual(["Tokyo", "Lisbon"])
    expect(await countryOf(id)).toBe("PT")
  })

  it("leaves the time zone as it was when the destination can't be placed", async () => {
    const id = await newTrip("Tokyo")
    const { find } = places()
    await readTripDestination(anna.id, id, find, database)
    await updateTrip(anna.id, { tripId: id, destination: "Nowhere at all" }, database)
    await readTripDestination(anna.id, id, find, database)
    expect(await zoneOf(id)).toEqual({ timeZone: "Asia/Tokyo", guessed: true })
  })

  it("asks nothing for a trip with no destination", async () => {
    const { id } = await createTrip(anna.id, { name: "Away", destination: "", days: 3, currency: "USD", startDate: null }, database)
    const { find, asked } = places()
    await readTripDestination(anna.id, id, find, database)
    expect(asked).toEqual([])
    expect(await zoneOf(id)).toEqual({ timeZone: null, guessed: false })
  })
})

describe("a destination's country (Travel features 8, part 1)", () => {
  it("is saved with the trip, and follows a new destination", async () => {
    const id = await newTrip("Tokyo")
    const { find } = places()
    await readTripDestination(anna.id, id, find, database)
    expect(await countryOf(id)).toBe("JP")
    await updateTrip(anna.id, { tripId: id, destination: "Lisbon" }, database)
    // Tokyo's country says nothing of Lisbon, even before Lisbon is searched.
    expect(await countryOf(id)).toBeNull()
    await readTripDestination(anna.id, id, find, database)
    expect(await countryOf(id)).toBe("PT")
    await updateTrip(anna.id, { tripId: id, destination: null }, database)
    expect(await countryOf(id)).toBeNull()
  })

  it("is looked up once for older trips, each destination once, the bin included", async () => {
    const [one, two, binned, lost] = [await newTrip("Tokyo"), await newTrip("Tokyo"), await newTrip("Lisbon"), await newTrip("Nowhere at all")]
    await newTrip("")
    await binTrip(anna.id, binned, database)
    const { find, asked } = places()
    expect((await loadTripsPage(anna.id, database)).countriesDue).toBe(true)
    expect(await fillTripCountries(anna.id, find, database)).toEqual({ filled: true })
    expect([...asked].sort()).toEqual(["Lisbon", "Nowhere at all", "Tokyo"])
    expect([await countryOf(one), await countryOf(two), await countryOf(binned), await countryOf(lost)]).toEqual(["JP", "JP", "PT", null])
    // One that can't be found isn't asked again, and the time zone of an older trip is left alone.
    expect((await loadTripsPage(anna.id, database)).countriesDue).toBe(false)
    expect(await fillTripCountries(anna.id, find, database)).toEqual({ filled: false })
    expect(asked).toHaveLength(3)
    expect(await zoneOf(one)).toEqual({ timeZone: null, guessed: false })
  })

  it("is asked for again after a search that failed", async () => {
    const id = await newTrip("Tokyo")
    const { find, state } = places()
    state.down = true
    await readTripDestination(anna.id, id, find, database)
    expect(await fillTripCountries(anna.id, find, database)).toEqual({ filled: false })
    expect((await loadTripsPage(anna.id, database)).countriesDue).toBe(true)
    state.down = false
    expect(await fillTripCountries(anna.id, find, database)).toEqual({ filled: true })
    expect(await countryOf(id)).toBe("JP")
  })

  it("never touches another person's trips", async () => {
    const ben = await insertUser(database)
    const { id } = await createTrip(ben.id, { name: "Away", destination: "Tokyo", days: 3, currency: "USD", startDate: null }, database)
    const { find, asked } = places()
    await fillTripCountries(anna.id, find, database)
    expect(asked).toEqual([])
    // The same destination on a trip of Anna's own fills only hers.
    const own = await newTrip("Tokyo")
    await fillTripCountries(anna.id, find, database)
    expect(await countryOf(own)).toBe("JP")
    const [bens] = await database.select({ country: travelTrips.destinationCountry }).from(travelTrips).where(eq(travelTrips.id, id))
    expect(bens.country).toBeNull()
    await expect(readTripDestination(anna.id, id, find, database)).rejects.toThrow()
  })
})

describe("the Trips map's pins", () => {
  /** A place search that knows two cities, is slow enough to overlap, and counts how many questions are open at once. */
  function search() {
    const asked: string[] = []
    const state = { down: false, open: 0, most: 0 }
    const spots: Record<string, [number, number]> = { Tokyo: [35.7, 139.7], Lisbon: [38.7, -9.1] }
    const look = async (name: string): Promise<FoundPlace | null> => {
      asked.push(name)
      state.most = Math.max(state.most, (state.open += 1))
      await new Promise((resolve) => setTimeout(resolve, 5))
      state.open -= 1
      if (state.down) return null
      const spot = spots[name]
      return spot
        ? { point: { latitude: spot[0], longitude: spot[1], countryCode: null, timeZone: null }, countryCode: null }
        : { point: null, countryCode: null }
    }
    return { look, asked, state }
  }
  const pinsOf = async (look: (name: string) => Promise<FoundPlace | null>) =>
    (await loadTripPins(anna.id, database, look)).map((pin) => [pin.name, pin.lat, pin.lng]).sort()
  const trip = async (name: string, destination: string) =>
    (await createTrip(anna.id, { name, destination, days: 2, currency: "JPY", startDate: null }, database)).id

  it("asks about each destination once, a few at the same time, and never again once the trip holds the answer", async () => {
    for (const [name, destination] of [["A", "Tokyo"], ["B", "Tokyo"], ["C", "Lisbon"], ["D", "Nowhere at all"], ["E", ""]]) {
      await trip(name, destination)
    }
    const binned = await trip("F", "Lisbon")
    await binTrip(anna.id, binned, database)
    const { look, asked, state } = search()
    expect(await pinsOf(look)).toEqual([["A", 35.7, 139.7], ["B", 35.7, 139.7], ["C", 38.7, -9.1]])
    expect([...asked].sort()).toEqual(["Lisbon", "Nowhere at all", "Tokyo"])
    expect(state.most).toBe(3)
    // The answers are with the trips now, one that found nothing included, so a server that has just started asks nothing.
    expect(await pinsOf(look)).toHaveLength(3)
    expect(asked).toHaveLength(3)
    // Another person's map has none of it.
    const ben = await insertUser(database)
    expect(await loadTripPins(ben.id, database, look)).toEqual([])
  })

  it("follows a changed destination, and asks again after a search that couldn't be asked", async () => {
    const id = await trip("A", "Tokyo")
    const { look, asked, state } = search()
    state.down = true
    expect(await pinsOf(look)).toEqual([])
    state.down = false
    expect(await pinsOf(look)).toEqual([["A", 35.7, 139.7]])
    await updateTrip(anna.id, { tripId: id, destination: "Lisbon" }, database)
    // The pin of the old destination is never drawn for the new one, even while the search is down.
    state.down = true
    expect(await pinsOf(look)).toEqual([])
    state.down = false
    expect(await pinsOf(look)).toEqual([["A", 38.7, -9.1]])
    expect(asked).toEqual(["Tokyo", "Tokyo", "Lisbon", "Lisbon"])
  })

  it("is placed when the trip is made, so the map has nothing to ask", async () => {
    const id = await trip("A", "Tokyo")
    const { look, asked } = search()
    await readTripDestination(anna.id, id, look, database)
    expect(await pinsOf(async () => null)).toEqual([["A", 35.7, 139.7]])
    expect(asked).toEqual(["Tokyo"])
  })
})

describe("the place search", () => {
  type Result = { latitude: number; longitude: number; admin1?: string; country_code?: string; timezone?: string }
  const at = (admin1: string, country_code: string, timezone: string): Result => ({ latitude: 1, longitude: 1, admin1, country_code, timezone })
  /** Open-Meteo's answers on 26 Dec 2026, by the name and the country searched in. */
  const ANSWERS: Record<string, Result[]> = {
    "Bali|ID": [at("Bali", "ID", "Asia/Makassar")],
    "Bali|": [at("Maharashtra", "IN", "Asia/Kolkata")],
    "Naples|": [at("Campania", "IT", "Europe/Rome"), at("Florida", "US", "America/New_York")],
    "Atlanta|": [at("Michigan", "US", "America/Detroit"), at("Georgia", "US", "America/New_York")],
    "Tbilisi|GE": [at("Tbilisi", "GE", "Asia/Tbilisi")],
    "Hawaii|US": [at("Hawaii", "US", "Pacific/Honolulu")],
    "Hawaii|": [at("Santa Rosa", "GT", "America/Guatemala")],
    "United States|US": [at("", "US", "America/Chicago")],
    "USA|US": [at("North Carolina", "US", "America/New_York")],
  }

  function stubSearch() {
    const asked: string[] = []
    const state = { down: false }
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string) => {
        const { searchParams } = new URL(input)
        const key = `${searchParams.get("name")}|${searchParams.get("countryCode") ?? ""}`
        asked.push(key)
        // Nothing found has no `results` at all.
        return state.down ? new Response("", { status: 503 }) : Response.json(ANSWERS[key] ? { results: ANSWERS[key] } : { generationtime_ms: 1 })
      })
    )
    return { asked, state }
  }

  it.each([
    ["Bali, Indonesia", "ID", "Asia/Makassar"],
    ["Naples, Florida", "US", "America/New_York"],
    ["Naples", "IT", "Europe/Rome"],
    ["Atlanta, Georgia", "US", "America/New_York"],
    ["Tbilisi, Georgia", "GE", "Asia/Tbilisi"],
    ["Hawaii, USA", "US", "Pacific/Honolulu"],
    ["USA", "US", "America/Chicago"],
  ])("finds %s", async (destination, countryCode, timeZone) => {
    stubSearch()
    const found = await lookUpPlace(destination)
    expect(found).toMatchObject({ countryCode, point: { countryCode, timeZone } })
  })

  it("keeps the country written when the place can't be found, and says nothing of two towns", async () => {
    stubSearch()
    expect(await lookUpPlace("Hakone & Kyoto, Japan")).toEqual({ point: null, countryCode: "JP" })
    expect(await lookUpPlace("Paris and London")).toEqual({ point: null, countryCode: null })
  })

  it("keeps an answer, found or not, and asks again after a failure", async () => {
    const { asked, state } = stubSearch()
    state.down = true
    expect(await lookUpPlace("Naples")).toBeNull()
    expect(await findPlace("Naples")).toBeNull()
    state.down = false
    expect((await findPlace("Naples"))?.countryCode).toBe("IT")
    await lookUpPlace("naples")
    await lookUpPlace("Nowhere at all")
    await lookUpPlace("Nowhere at all")
    expect(asked).toEqual(["Naples|", "Naples|", "Naples|", "Nowhere at all|"])
  })

  it("keeps a real time zone from the place search and drops one Intl doesn't know", async () => {
    const answer = (timezone: string) =>
      new Response(JSON.stringify({ results: [{ latitude: 35.7, longitude: 139.7, country_code: "JP", timezone }] }))
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(answer("Asia/Tokyo")).mockResolvedValueOnce(answer("Mars/Olympus")))
    expect((await findPlace("Tokyo"))?.timeZone).toBe("Asia/Tokyo")
    expect((await findPlace("Olympus"))?.timeZone).toBeNull()
  })
})
