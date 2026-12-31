import { addDays } from "@/lib/events/event-repeat"
import { weatherWorthSaying, type ForecastDay } from "@/lib/newsletters/weather"

/**
 * The city's next days from Open-Meteo, which needs no key. **Its free service
 * is for non-commercial use** (`workspace/docs/newsletter-drafts-and-the-ai.md`).
 *
 * A newsletter is never held up by the weather: anything that goes wrong here
 * means the Intro says nothing about it.
 */

const TIMEOUT_MS = 4_000
const FORECAST_DAYS = 7
/** The usual high is the average of the same dates in this many years before. */
const YEARS_BACK = 3

type Fetch = typeof fetch

async function read(fetcher: Fetch, address: string, query: Record<string, string>): Promise<Record<string, unknown>> {
  const response = await fetcher(`${address}?${new URLSearchParams(query)}`, { signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (!response.ok) throw new Error(`Open-Meteo answered with HTTP ${response.status}.`)
  return (await response.json()) as Record<string, unknown>
}

const numbers = (value: unknown): (number | null)[] => (Array.isArray(value) ? value.map((each) => (typeof each === "number" ? each : null)) : [])

async function usualHighs(fetcher: Fetch, place: Record<string, string>, from: string): Promise<(number | null)[]> {
  const years = await Promise.all(
    Array.from({ length: YEARS_BACK }, async (_, back) => {
      const start = `${Number(from.slice(0, 4)) - back - 1}${from.slice(4)}`
      const { daily } = await read(fetcher, "https://archive-api.open-meteo.com/v1/archive", {
        ...place,
        start_date: start,
        end_date: addDays(start, FORECAST_DAYS - 1),
        daily: "temperature_2m_max",
      })
      return numbers((daily as Record<string, unknown> | undefined)?.temperature_2m_max)
    })
  )
  return Array.from({ length: FORECAST_DAYS }, (_, day) => {
    const highs = years.flatMap((year) => year[day] ?? [])
    return highs.length ? highs.reduce((sum, high) => sum + high, 0) / highs.length : null
  })
}

/** The lines about weather worth a mention, or none on an ordinary week. */
export async function readWeather(city: string, timeZone: string, fetcher: Fetch = fetch): Promise<string[]> {
  if (!city.trim()) return []
  try {
    const found = await read(fetcher, "https://geocoding-api.open-meteo.com/v1/search", { name: city.trim(), count: "1", language: "en", format: "json" })
    const [spot] = Array.isArray(found.results) ? (found.results as { latitude: number; longitude: number }[]) : []
    if (!spot) return []
    const place = { latitude: String(spot.latitude), longitude: String(spot.longitude), timezone: timeZone }
    const { daily } = await read(fetcher, "https://api.open-meteo.com/v1/forecast", {
      ...place,
      forecast_days: String(FORECAST_DAYS),
      daily: "weather_code,temperature_2m_max,snowfall_sum,wind_gusts_10m_max",
    })
    const forecast = (daily ?? {}) as Record<string, unknown>
    const days = Array.isArray(forecast.time) ? forecast.time.map(String) : []
    if (!days[0]) return []
    const [codes, highs, snow, gusts] = ["weather_code", "temperature_2m_max", "snowfall_sum", "wind_gusts_10m_max"].map((key) => numbers(forecast[key]))
    // Without the usual highs only a nice day goes unsaid. A blizzard still counts.
    const usual = await usualHighs(fetcher, place, days[0]).catch(() => [])
    return weatherWorthSaying(
      days.flatMap((day, index): ForecastDay[] => {
        const high = highs[index]
        return high === null || high === undefined
          ? []
          : [{ day, high, code: codes[index] ?? 0, snow: snow[index] ?? 0, gusts: gusts[index] ?? 0, usualHigh: usual[index] ?? null }]
      })
    )
  } catch (error) {
    console.error("The newsletter's weather could not be read", error)
    return []
  }
}
