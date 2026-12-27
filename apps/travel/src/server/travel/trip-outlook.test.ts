import { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { addDays } from "@/lib/travel/dates"
import { typicalLine } from "@/lib/travel/weather"
import type { CustomShellDb } from "@/server/db"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { countriesByDay, forgetOutlook, loadTripOutlook, typicalFor } from "@/server/travel/trip-outlook"
import { createActivity, createTrip, updateActivity } from "@/server/travel/trips"
import { forgetWeather } from "@/server/travel/weather"

let client: PGlite
let database: CustomShellDb
let anna: CustomShellUser
const AT = new Date("2099-09-01T12:00:00Z")

beforeEach(async () => {
  ;({ client, db: database } = await createTestDatabase())
  anna = await insertUser(database)
  forgetWeather()
  forgetOutlook()
})

afterEach(async () => {
  vi.unstubAllGlobals()
  await client.close()
})

/** Every day from `start` to `end`: 24° high, 15° low, and rain on every third day. */
function archiveAnswer(start: string, end: string) {
  const time: string[] = []
  for (let date = start; date <= end; date = addDays(date, 1)) time.push(date)
  return {
    daily: {
      time,
      temperature_2m_max: time.map(() => 24.2),
      temperature_2m_min: time.map(() => 14.8),
      precipitation_sum: time.map((_, index) => (index % 3 === 0 ? 4.5 : 0)),
    },
  }
}

/** Open-Meteo's place search, its archive, and Nager.Date, stubbed. Tokyo is in Japan. `holidays` is Nager.Date's status. */
function stubServices({ holidays = 200 }: { holidays?: number } = {}) {
  const asked: string[] = []
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const url = new URL(input)
      asked.push(url.hostname + url.pathname)
      if (url.hostname.startsWith("geocoding")) {
        return Response.json({ results: [{ latitude: 35.6, longitude: 139.6, country_code: "jp" }] })
      }
      if (url.hostname.startsWith("archive-api")) {
        return Response.json(archiveAnswer(url.searchParams.get("start_date")!, url.searchParams.get("end_date")!))
      }
      if (url.hostname === "date.nager.at") {
        if (holidays !== 200) return new Response(null, { status: holidays })
        const year = url.pathname.split("/")[4]
        return Response.json([
          { date: `${year}-11-03`, name: "Culture Day", global: true },
          { date: `${year}-11-04`, name: "A regional day", global: false },
        ])
      }
      return new Response("", { status: 500 })
    })
  )
  return asked
}

describe("what far-off days are usually like (More Travel features part 7)", () => {
  it('reads "Usually 24° / 15° · rain on 10 of 30 days" for days past the forecast only', async () => {
    const asked = stubServices()
    // 1 Sep to 20 Sep, made on 1 Sep: days 1 to 14 are inside the 14-day forecast, 15 to 20 aren't.
    const { id } = await createTrip(anna.id, { name: "Tokyo", days: 20, currency: "JPY", startDate: "2099-09-01", destination: "Tokyo" }, database)
    const { typical } = await loadTripOutlook(anna.id, id, database, AT)
    expect(typical.map((day) => day.day)).toEqual([15, 16, 17, 18, 19, 20])
    expect(typical[0]).toEqual({ day: 15, high: 24, low: 15, rainDays: 10 })
    expect(typicalLine(typical[0])).toBe("Usually 24° / 15° · rain on 10 of 30 days")
    // One archive request for every day of the trip.
    expect(asked.filter((call) => call.startsWith("archive-api"))).toHaveLength(1)
  })

  it("asks once per area, and still reads the holidays at the destination (Travel features 6, part 12)", async () => {
    const asked = stubServices()
    const { id: tripId } = await createTrip(anna.id, { name: "Japan", days: 3, currency: "JPY", startDate: "2099-11-02", destination: "Tokyo" }, database)
    const { id } = await createActivity(anna.id, { tripId, day: 2, title: "Kyoto hotel" }, database)
    await updateActivity(anna.id, { activityId: id, nights: 1, place: { name: "Hotel", address: "", placeId: null, lat: 35.01, lng: 135.77 } }, database)
    const { typical, holidays } = await loadTripOutlook(anna.id, tripId, database, AT)
    expect(typical.map((day) => day.day)).toEqual([1, 2, 3])
    expect(asked.filter((call) => call.startsWith("archive-api"))).toHaveLength(2)
    expect(holidays).toEqual([{ day: 2, name: "Culture Day" }])
  })

  it("leaves out a date with too little history, and says when the services fail", async () => {
    expect(typicalFor(["2099-01-10"], 1, new Map())).toEqual(new Map())
    vi.stubGlobal("fetch", vi.fn(async () => new Response("down", { status: 500 })))
    const { id } = await createTrip(anna.id, { name: "Later", days: 3, currency: "JPY", startDate: "2099-12-01", destination: "Tokyo" }, database)
    const { typical, holidays, gaps } = await loadTripOutlook(anna.id, id, database, AT)
    expect([typical, holidays]).toEqual([[], []])
    // The place search failed, so no country is known: not the same as a trip with none.
    expect(gaps).toMatchObject({ weather: true, holidays: true, noCountry: false, noHolidayList: [] })
  })
})

describe("public holidays (More Travel features part 8)", () => {
  it("names the country's own holidays on their day, and leaves regional ones off", async () => {
    stubServices()
    const { id } = await createTrip(anna.id, { name: "Tokyo", days: 3, currency: "JPY", startDate: "2099-11-02", destination: "Tokyo" }, database)
    expect((await loadTripOutlook(anna.id, id, database, AT)).holidays).toEqual([{ day: 2, name: "Culture Day" }])
  })

  it("reads each day's in the country it is in, one list per country (Travel features 8, part 5)", async () => {
    const asked: string[] = []
    // Nager.Date's own answers for 2027: Ascension is France's alone, and the bank holiday the UK's.
    const LISTS: Record<string, { date: string; name: string; global: boolean }[]> = {
      FR: [{ date: "2027-05-06", name: "Ascension Day", global: true }],
      GB: [{ date: "2027-05-31", name: "Spring Bank Holiday", global: true }],
    }
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string) => {
        const url = new URL(input)
        if (url.hostname.startsWith("geocoding")) return Response.json({ results: [{ latitude: 48.86, longitude: 2.35, country_code: "FR" }] })
        if (url.hostname !== "date.nager.at") return new Response("", { status: 500 })
        asked.push(url.pathname.split("/").slice(-2).join(" "))
        return Response.json(LISTS[url.pathname.split("/").at(-1)!])
      })
    )
    const { id: tripId } = await createTrip(anna.id, { name: "Two capitals", days: 28, currency: "EUR", startDate: "2027-05-04", destination: "Paris, France" }, database)
    const holidays = async () => (await loadTripOutlook(anna.id, tripId, database, AT)).holidays
    const card = async (day: number, address: string, lat: number | null, nights: number | null = null) => {
      const { id } = await createActivity(anna.id, { tripId, day, title: address }, database)
      await updateActivity(anna.id, { activityId: id, nights, place: { name: "Here", address, placeId: null, lat, lng: lat && 0 } }, database)
    }
    expect(await holidays()).toEqual([{ day: 3, name: "Ascension Day" }])
    // Day 3 is 6 May, in London by day and by night; Day 28 is 31 May, in London by a card alone.
    await card(3, "Bankside, London, UK", 51.5)
    await card(28, "Camden, London, UK", 51.5)
    expect(await holidays()).toEqual([{ day: 28, name: "Spring Bank Holiday" }])
    expect(asked).toEqual(["2027 FR", "2027 GB"])
    // A night in Paris wins over a day in London.
    await card(3, "Rue de Rivoli, 75001 Paris, France", 48.86, 1)
    expect(await holidays()).toEqual([{ day: 3, name: "Ascension Day" }, { day: 28, name: "Spring Bank Holiday" }])
  })

  it("tries the day's other cards when the one it goes by names no country", () => {
    const card = (address: string, position: number, lat: number | null) => ({
      id: address, day: 1, position, startTime: null, durationMinutes: null, dayPart: null, nights: null,
      place: { name: "", address, lat, lng: lat, placeId: null },
    })
    expect(countriesByDay(2, [card("Borough Market", 0, 51.5), card("Camden, London, UK", 1, null)], "FR")).toEqual(["GB", "FR"])
    expect(countriesByDay(1, [card("Borough Market", 0, 51.5)], null)).toEqual([null])
  })

  it.each([204, 404])("says which country Nager.Date has no list for, answered with %i (Travel polish 8, part 18)", async (status) => {
    const asked = stubServices({ holidays: status })
    const { id } = await createTrip(anna.id, { name: "Tokyo", days: 3, currency: "JPY", startDate: "2099-11-02", destination: "Tokyo" }, database)
    const { holidays, gaps } = await loadTripOutlook(anna.id, id, database, AT)
    expect(holidays).toEqual([])
    expect(gaps).toMatchObject({ noHolidayList: ["Japan"], noCountry: false, holidays: false })
    // An answer, not a failure, so it is kept for the day, even over Try again.
    await loadTripOutlook(anna.id, id, database, new Date(AT.getTime() + 60 * 60_000), true)
    expect(asked.filter((call) => call.startsWith("date.nager.at"))).toHaveLength(1)
    const undated = await createTrip(anna.id, { name: "Someday", days: 3, currency: "JPY", startDate: null, destination: "Tokyo" }, database)
    expect(await loadTripOutlook(anna.id, undated.id, database, AT)).toEqual({ typical: [], holidays: [], gaps: {} })
  })

  it("keeps a failure 10 minutes, and Try again passes over it (Travel polish 8, part 18)", async () => {
    const down = stubServices({ holidays: 500 })
    const { id } = await createTrip(anna.id, { name: "Tokyo", days: 3, currency: "JPY", startDate: "2099-11-02", destination: "Tokyo" }, database)
    const read = async (minutes: number, again = false) => {
      const { holidays, gaps } = await loadTripOutlook(anna.id, id, database, new Date(AT.getTime() + minutes * 60_000), again)
      return [holidays.length, gaps.holidays]
    }
    const holidayCalls = (calls: string[]) => calls.filter((call) => call.startsWith("date.nager.at")).length
    expect(await read(0)).toEqual([0, true])
    expect(await read(9)).toEqual([0, true])
    expect(holidayCalls(down)).toBe(1)
    expect(await read(9, true)).toEqual([0, true])
    expect(holidayCalls(down)).toBe(2)
    const up = stubServices()
    expect(await read(12)).toEqual([0, true])
    expect(holidayCalls(up)).toBe(0)
    expect(await read(20)).toEqual([1, false])
    // One that worked is kept, even over Try again.
    await read(30, true)
    expect(holidayCalls(up)).toBe(1)
  })

  it("says when nothing names a country", async () => {
    stubServices()
    const { id } = await createTrip(anna.id, { name: "Somewhere", days: 3, currency: "JPY", startDate: "2099-11-02", destination: null }, database)
    expect((await loadTripOutlook(anna.id, id, database, AT)).gaps).toMatchObject({ noCountry: true, holidays: false })
  })
})
