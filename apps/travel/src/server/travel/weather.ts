import { and, eq, isNotNull, isNull } from "drizzle-orm"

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
 * A failed answer shows nothing too: weather is a nice extra, never an error.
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

const placesKept = new Map<string, { at: number; point: Point | null }>()
const forecastsKept = new Map<string, { at: number; days: Map<string, Omit<DayWeather, "day" | "area">> }>()

/** For tests: forget every kept place and forecast. */
export function forgetWeather() {
  placesKept.clear()
  forecastsKept.clear()
}

/** Where a named place is, from Open-Meteo's free place search, kept for a day. */
export async function findPlace(name: string, nowMs: number = Date.now()): Promise<Point | null> {
  const key = name.trim().toLowerCase()
  const kept = placesKept.get(key)
  if (kept && nowMs - kept.at < PLACE_KEEP_MS) return kept.point
  // "Tokyo, Japan" is searched as "Tokyo": the service matches one place name.
  const search = name.split(",")[0].trim()
  const url = `${GEOCODING_URL}?${new URLSearchParams({ name: search, count: "1", language: "en", format: "json" })}`
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) }).catch(() => null)
  if (!response?.ok) return null
  const body = (await response.json().catch(() => null)) as {
    results?: { latitude: number; longitude: number; country_code?: string; timezone?: string }[]
  } | null
  const first = body?.results?.[0]
  const countryCode = typeof first?.country_code === "string" && /^[A-Za-z]{2}$/.test(first.country_code) ? first.country_code.toUpperCase() : null
  const timeZone = typeof first?.timezone === "string" && isTimeZone(first.timezone) ? first.timezone : null
  const point = first ? { latitude: first.latitude, longitude: first.longitude, countryCode, timeZone } : null
  keep(placesKept, key, { at: nowMs, point })
  return point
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

/** Where the trip's destination is, and the areas its days are in (Travel features 6, part 12). */
export async function tripAreas(trip: TripRow, nowMs: number, database: CustomShellDb) {
  const [destination, cards] = await Promise.all([
    trip.destination ? findPlace(trip.destination, nowMs) : null,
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
  return { destination, ...areasOf(spotsByDay(trip.days, cards), destination) }
}

export async function loadTripWeather(
  userId: string,
  tripId: string,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<DayWeather[]> {
  const trip = await requireTrip(userId, tripId, database)
  if (!trip.startDate) return []
  const today = todayIn(trip.timeZone, at)
  const dates = Array.from({ length: trip.days }, (_, index) => addDays(trip.startDate!, index))
  const reached = dates.map((date) => {
    const ahead = daysBetween(today, date)
    return ahead >= 0 && ahead < FORECAST_DAYS
  })
  if (!reached.includes(true)) return []
  const { areas, areaOfDay } = await tripAreas(trip, at.getTime(), database)
  // One request per area, and none for an area with no day near enough to forecast.
  const forecasts = await Promise.all(
    areas.map((area, index) =>
      areaOfDay.some((each, day) => each === index && reached[day]) ? forecastAt(area, at.getTime()) : null
    )
  )
  return dates.flatMap((date, index) => {
    const area = areaOfDay[index]
    const weather = area !== null && reached[index] ? forecasts[area]?.get(date) : undefined
    return weather ? [{ day: index + 1, area: area!, ...weather }] : []
  })
}
