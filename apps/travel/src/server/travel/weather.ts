import { and, eq, isNotNull, isNull } from "drizzle-orm"

import { countryCodeOf, countryName } from "@/lib/travel/countries"
import { areasOf, spotsByDay, type Spot } from "@/lib/travel/day-area"
import { addDays, daysBetween, todayIn } from "@/lib/travel/dates"
import { FORECAST_DAYS, weatherKindOf, type DayWeather } from "@/lib/travel/weather"
import { db, type CustomShellDb } from "@/server/db"
import { requireTrip, type TripRow } from "@/server/travel/access"
import { travelActivities } from "@/server/travel/schema"

/**
 * The forecast on each day's heading (task part 33). It comes from
 * Open-Meteo, which is free and needs no key, the same service Project's
 * Daily card uses, for where you are that day (`spotsByDay`), or the trip's
 * destination when the day has no place on the map. Only days in the next 14 days get one,
 * because that is as far as a forecast reaches; further out, nothing shows.
 * A failed answer shows nothing on the trip too: weather is a nice extra, never
 * an error there. It comes back as `failed`, for Overview's Weather widget to
 * say so (Travel polish 8, part 18).
 */
const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
const TIMEOUT_MS = 5000
const PLACE_KEEP_MS = 24 * 60 * 60_000
const FORECAST_KEEP_MS = 60 * 60_000

/**
 * A place's position, its country's two-letter code when the place search gave
 * one (for holidays), and its time zone, such as "Asia/Tokyo", when it gave a
 * real one (Travel features 4, part 1).
 */
export type Point = { latitude: number; longitude: number; countryCode: string | null; timeZone: string | null }
/** The most answers kept in memory; past it the oldest goes, so a server with many trips doesn't keep growing. */
const KEPT_MAX = 300

export function keep<T>(map: Map<string, T>, key: string, value: T) {
  map.delete(key)
  map.set(key, value)
  if (map.size > KEPT_MAX) map.delete(map.keys().next().value!)
}

/**
 * What the place search says of a destination. `point` is null when it found nothing, and `countryCode` can still
 * be known then, from the country written after the last comma.
 */
export type FoundPlace = { point: Point | null; countryCode: string | null }

const placesKept = new Map<string, { at: number; found: FoundPlace }>()
const forecastsKept = new Map<string, { at: number; days: Map<string, Omit<DayWeather, "day" | "area">> }>()

/** For tests: forget every kept place and forecast. */
export function forgetWeather() {
  placesKept.clear()
  forecastsKept.clear()
}

type GeocodingResult = { latitude: number; longitude: number; admin1?: string; country_code?: string; timezone?: string }

/** One question to Open-Meteo's free place search: its answers, best first, or null when it couldn't be asked. */
async function searchPlaces(name: string, countryCode: string | null): Promise<GeocodingResult[] | null> {
  const query = new URLSearchParams({ name, count: "10", language: "en", format: "json", ...(countryCode ? { countryCode } : {}) })
  const response = await fetch(`${GEOCODING_URL}?${query}`, { signal: AbortSignal.timeout(TIMEOUT_MS) }).catch(() => null)
  if (!response?.ok) return null
  const body = (await response.json().catch(() => null)) as { results?: GeocodingResult[] } | null
  return body ? (body.results ?? []) : null
}

function pointOf(result: GeocodingResult): Point {
  const code = result.country_code
  return {
    latitude: result.latitude,
    longitude: result.longitude,
    countryCode: typeof code === "string" && /^[A-Za-z]{2}$/.test(code) ? code.toUpperCase() : null,
    timeZone: typeof result.timezone === "string" && isTimeZone(result.timezone) ? result.timezone : null,
  }
}

/**
 * Where a destination is, kept for a day, or null when the search couldn't be
 * asked, which is worth asking again (Travel features 8, part 1).
 *
 * The search takes one place name, so "Bali, Indonesia" is searched as "Bali",
 * and what follows the last comma picks between its answers. A country is
 * searched inside, since the first Bali anywhere is a town in India. Anything
 * else, or a country with no such place in it, takes the answer whose region
 * matches: "Naples, Florida", or "Atlanta, Georgia", which is no country. With
 * neither it is the first answer.
 */
export async function lookUpPlace(name: string, nowMs: number = Date.now()): Promise<FoundPlace | null> {
  const key = name.trim().toLowerCase()
  const kept = placesKept.get(key)
  if (kept && nowMs - kept.at < PLACE_KEEP_MS) return kept.found
  const parts = name.split(",").map((part) => part.trim()).filter(Boolean)
  if (parts.length === 0) return { point: null, countryCode: null }
  const last = parts[parts.length - 1]
  const written = countryCodeOf(last)
  const alone = parts.length === 1
  // A country typed alone is searched by its full name: "USA" on its own finds a town in North Carolina.
  let results = written ? await searchPlaces(alone ? countryName(written) : parts[0], written) : []
  if (results?.length === 0 && !(written && alone)) {
    const anywhere = await searchPlaces(parts[0], null)
    const inRegion = alone ? undefined : anywhere?.find((result) => result.admin1?.toLowerCase() === last.toLowerCase())
    results = inRegion ? [inRegion] : anywhere
  }
  if (!results) return null
  const point = results[0] ? pointOf(results[0]) : null
  const found = { point, countryCode: point?.countryCode ?? written }
  keep(placesKept, key, { at: nowMs, found })
  return found
}

/** Where a named place is, or null when it isn't found or the search couldn't be asked. */
export async function findPlace(name: string, nowMs: number = Date.now()): Promise<Point | null> {
  return (await lookUpPlace(name, nowMs))?.point ?? null
}

/** Whether the browser and server both know this time zone, the same check Trip settings' saves get. */
export function isTimeZone(timeZone: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone })
    return true
  } catch {
    return false
  }
}

/** A chance of rain out of 100, or null when Open-Meteo gave none or a number out of range. */
function chanceOf(value: number | null | undefined) {
  return typeof value === "number" && value >= 0 && value <= 100 ? Math.round(value) : null
}

async function forecastAt(point: Spot, nowMs: number) {
  const key = `${point.latitude.toFixed(2)},${point.longitude.toFixed(2)}`
  const kept = forecastsKept.get(key)
  if (kept && nowMs - kept.at < FORECAST_KEEP_MS) return kept.days
  const url = `${FORECAST_URL}?${new URLSearchParams({
    latitude: String(point.latitude),
    longitude: String(point.longitude),
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    hourly: "precipitation_probability",
    timezone: "auto",
    forecast_days: "16",
    // The forecast's days are the place's own; a day back covers a place already a day ahead of the trip's clock.
    past_days: "1",
  })}`
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) }).catch(() => null)
  if (!response?.ok) return null
  const body = (await response.json().catch(() => null)) as {
    daily?: {
      time?: string[]
      weather_code?: number[]
      temperature_2m_max?: number[]
      temperature_2m_min?: number[]
      precipitation_probability_max?: (number | null)[]
    }
    hourly?: { time?: string[]; precipitation_probability?: (number | null)[] }
  } | null
  const daily = body?.daily
  if (!daily?.time) return null
  // Each hour arrives as "2026-03-04T14:00", in the destination's own time.
  const hourly = new Map<string, (number | null)[]>()
  body?.hourly?.time?.forEach((stamp, index) => {
    const hour = Number(stamp.slice(11, 13))
    if (!Number.isInteger(hour) || hour < 0 || hour > 23) return
    const date = stamp.slice(0, 10)
    const hours = hourly.get(date) ?? Array.from({ length: 24 }, () => null)
    hours[hour] = chanceOf(body.hourly?.precipitation_probability?.[index])
    hourly.set(date, hours)
  })
  const days = new Map<string, Omit<DayWeather, "day" | "area">>()
  daily.time.forEach((date, index) => {
    const code = daily.weather_code?.[index]
    const high = daily.temperature_2m_max?.[index]
    const low = daily.temperature_2m_min?.[index]
    const rain = daily.precipitation_probability_max?.[index]
    if (typeof code === "number" && typeof high === "number" && typeof low === "number") {
      days.set(date, {
        high: Math.round(high),
        low: Math.round(low),
        kind: weatherKindOf(code),
        // Open-Meteo sends null for a day it has no chance for; that shows no rain line.
        rain: chanceOf(rain),
        hourlyRain: hourly.get(date) ?? [],
      })
    }
  })
  keep(forecastsKept, key, { at: nowMs, days })
  return days
}

/** Where the trip's destination is, its cards, and the areas its days are in (Travel features 6, part 12). */
export async function tripAreas(trip: TripRow, nowMs: number, database: CustomShellDb) {
  const [found, cards] = await Promise.all([
    trip.destination ? lookUpPlace(trip.destination, nowMs) : null,
    database
      .select({
        id: travelActivities.id,
        day: travelActivities.day,
        position: travelActivities.position,
        startTime: travelActivities.startTime,
        durationMinutes: travelActivities.durationMinutes,
        dayPart: travelActivities.dayPart,
        nights: travelActivities.nights,
        place: travelActivities.place,
      })
      .from(travelActivities)
      .where(
        and(eq(travelActivities.tripId, trip.id), isNotNull(travelActivities.day), isNull(travelActivities.deletedAt))
      ),
  ])
  return {
    destinationCountry: found?.countryCode ?? null,
    /** The place search couldn't be asked, so where the destination is isn't known. */
    destinationFailed: Boolean(trip.destination) && !found,
    cards,
    ...areasOf(spotsByDay(trip.days, cards), found?.point ?? null),
  }
}

export async function loadTripWeather(
  userId: string,
  tripId: string,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<{ days: DayWeather[]; failed: boolean }> {
  const trip = await requireTrip(userId, tripId, database)
  if (!trip.startDate) return { days: [], failed: false }
  const today = todayIn(trip.timeZone, at)
  const dates = Array.from({ length: trip.days }, (_, index) => addDays(trip.startDate!, index))
  const reached = dates.map((date) => {
    const ahead = daysBetween(today, date)
    return ahead >= 0 && ahead < FORECAST_DAYS
  })
  if (!reached.includes(true)) return { days: [], failed: false }
  const { areas, areaOfDay, destinationFailed } = await tripAreas(trip, at.getTime(), database)
  // One request per area, and none for an area with no day near enough to forecast.
  const needed = areas.map((_, index) => areaOfDay.some((each, day) => each === index && reached[day]))
  const forecasts = await Promise.all(areas.map((area, index) => (needed[index] ? forecastAt(area, at.getTime()) : null)))
  const days = dates.flatMap((date, index) => {
    const area = areaOfDay[index]
    const weather = area !== null && reached[index] ? forecasts[area]?.get(date) : undefined
    return weather ? [{ day: index + 1, area: area!, ...weather }] : []
  })
  const failed =
    forecasts.some((forecast, index) => needed[index] && !forecast) ||
    (destinationFailed && areaOfDay.some((area, day) => area === null && reached[day]))
  return { days, failed }
}
