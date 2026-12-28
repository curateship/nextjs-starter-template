import { sortColumn } from "@/lib/travel/board"
import { placeCardsByDay, type Spot } from "@/lib/travel/day-area"
import { addDays, daysBetween, todayIn } from "@/lib/travel/dates"
import { countryName } from "@/lib/travel/countries"
import { countryAt } from "@/lib/travel/trips-lists"
import { FORECAST_DAYS, type DayHoliday, type TypicalDay, type WeatherGaps } from "@/lib/travel/weather"
import { db, type CustomShellDb } from "@/server/db"
import { requireTrip, type ActivityRow, type TripRow } from "@/server/travel/access"
import { keep, tripAreas } from "@/server/travel/weather"

/**
 * What a trip's days are usually like, and their public holidays, from two
 * free services that need no key. A failed answer shows nothing on the trip:
 * both are nice extras, never errors there. It is told apart from "none" in
 * `gaps`, for Overview's widgets (Travel polish 8, part 18).
 *
 * Typical weather (More Travel features part 7; Tyler: "Usual high, low,
 * rain") is for the days past the 14-day forecast. It comes from Open-Meteo's
 * historical archive, for where you are each day or the trip's destination
 * (Travel features 6, part 12), in one request per area for the same dates in each of the last 10 years. The high and low are the averages of
 * the 15 days around each date; the rain is how many of the 31 days around it
 * had 1mm or more, scaled to 30.
 *
 * Holidays (More Travel features part 8; Tyler: "Heading + card warning")
 * come from Nager.Date, for the country you are in that day (`countriesByDay`).
 * Only holidays kept by the whole country count; regional ones would warn where
 * nothing is shut. It has no list for some countries, Thailand, India and the
 * UAE among them, and says so with an empty 204, or a 404 for one it doesn't
 * know (checked 27 Dec 2026).
 */

const ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"
const HOLIDAYS_URL = "https://date.nager.at/api/v3/PublicHolidays"
const TIMEOUT_MS = 8000
const KEEP_MS = 24 * 60 * 60_000
/** How long a failed answer is kept, so a page that reloads doesn't ask again and again. Try again passes over it. */
const KEEP_FAILED_MS = 10 * 60_000
/** How many past years the typical weather is taken from. */
const YEARS = 10
/** Days either side of a date for its typical high and low, and for its rain. */
const TEMPERATURE_SPREAD = 7
const RAIN_SPREAD = 15
/** The archive is a few days behind today; dates newer than this are left out. */
const ARCHIVE_LAG_DAYS = 7
/** A day with this much rain, in millimetres, counts as a rainy day. */
const RAINY_MM = 1

type ArchiveDay = { high: number | null; low: number | null; rain: number | null }
/** An answer and when it came. Null is a failed one. */
type Kept<T> = { at: number; answer: T | null }
/** A country's holidays by date, or that the service has no list for it. */
type HolidayList = Map<string, string> | "no list"
const archivesKept = new Map<string, Kept<Map<string, ArchiveDay>>>()
const holidaysKept = new Map<string, Kept<HolidayList>>()

/** When the services are asked, and whether Try again is asking, which passes over a kept failure. */
type Asking = { nowMs: number; again: boolean }

/** The kept answer to use, null for a failure still kept, or undefined to ask anew. */
function stillKept<T>(kept: Kept<T> | undefined, { nowMs, again }: Asking) {
  if (!kept) return undefined
  if (kept.answer === null && again) return undefined
  return nowMs - kept.at < (kept.answer === null ? KEEP_FAILED_MS : KEEP_MS) ? kept.answer : undefined
}

/** For tests: forget every kept archive and holiday list. */
export function forgetOutlook() {
  archivesKept.clear()
  holidaysKept.clear()
}

/** The same calendar date some years back. 29 February falls on 1 March in a year without one. */
function yearsBefore(iso: string, years: number) {
  const [year, month, day] = iso.split("-").map(Number)
  return new Date(Date.UTC(year - years, month - 1, day)).toISOString().slice(0, 10)
}

/** The answer's status, or null when none came, and its body, or null when it wasn't one to read. */
async function fetchJson(url: string): Promise<{ status: number | null; body: unknown }> {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) }).catch(() => null)
  return { status: response?.status ?? null, body: response?.ok ? await response.json().catch(() => null) : null }
}

async function archive(point: Spot, start: string, end: string, asking: Asking) {
  const key = `${point.latitude.toFixed(2)},${point.longitude.toFixed(2)}|${start}|${end}`
  const kept = stillKept(archivesKept.get(key), asking)
  if (kept !== undefined) return kept
  const { body } = (await fetchJson(
    `${ARCHIVE_URL}?${new URLSearchParams({
      latitude: String(point.latitude),
      longitude: String(point.longitude),
      start_date: start,
      end_date: end,
      daily: "temperature_2m_max,temperature_2m_min,precipitation_sum",
      timezone: "auto",
    })}`
  )) as {
    body: {
      daily?: {
        time?: string[]
        temperature_2m_max?: (number | null)[]
        temperature_2m_min?: (number | null)[]
        precipitation_sum?: (number | null)[]
      }
    } | null
  }
  const daily = body?.daily
  const number = (value: number | null | undefined) => (typeof value === "number" && Number.isFinite(value) ? value : null)
  const days = daily?.time
    ? new Map(
        daily.time.map((date, index) => [
          date,
          {
            high: number(daily.temperature_2m_max?.[index]),
            low: number(daily.temperature_2m_min?.[index]),
            rain: number(daily.precipitation_sum?.[index]),
          },
        ])
      )
    : null
  keep(archivesKept, key, { at: asking.nowMs, answer: days })
  return days
}

const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length

/**
 * The typical high, low and rain for each date, from past years' days. A date
 * with too little history (under half the days) is left out.
 */
export function typicalFor(dates: readonly string[], firstYearBack: number, days: ReadonlyMap<string, ArchiveDay>) {
  const result = new Map<string, Omit<TypicalDay, "day">>()
  for (const date of dates) {
    const highs: number[] = []
    const lows: number[] = []
    let rainy = 0
    let measured = 0
    for (let back = firstYearBack; back < firstYearBack + YEARS; back += 1) {
      const centre = yearsBefore(date, back)
      for (let offset = -RAIN_SPREAD; offset <= RAIN_SPREAD; offset += 1) {
        const day = days.get(addDays(centre, offset))
        if (!day) continue
        if (day.rain !== null) {
          measured += 1
          if (day.rain >= RAINY_MM) rainy += 1
        }
        if (Math.abs(offset) <= TEMPERATURE_SPREAD) {
          if (day.high !== null) highs.push(day.high)
          if (day.low !== null) lows.push(day.low)
        }
      }
    }
    const wanted = YEARS * (2 * TEMPERATURE_SPREAD + 1)
    if (highs.length < wanted / 2 || lows.length < wanted / 2 || measured < (YEARS * (2 * RAIN_SPREAD + 1)) / 2) continue
    result.set(date, {
      high: Math.round(average(highs)),
      low: Math.round(average(lows)),
      rainDays: Math.round((rainy / measured) * 30),
    })
  }
  return result
}

/** Each date's usual weather, or null when the archive couldn't be read. */
async function typicalWeather(point: Spot, dates: string[], today: string, asking: Asking) {
  if (dates.length === 0) return new Map<string, Omit<TypicalDay, "day">>()
  const first = dates[0]
  const last = dates[dates.length - 1]
  const newest = addDays(today, -ARCHIVE_LAG_DAYS)
  // The most recent past year whose dates, and the days around them, have all happened.
  let back = 1
  while (yearsBefore(addDays(last, RAIN_SPREAD), back) > newest) back += 1
  const start = addDays(yearsBefore(first, back + YEARS - 1), -RAIN_SPREAD)
  const end = addDays(yearsBefore(last, back), RAIN_SPREAD)
  const days = await archive(point, start, end, asking)
  return days && typicalFor(dates, back, days)
}

/** A country's holidays in one year, or null when they couldn't be read. */
async function holidaysIn(countryCode: string, year: number, asking: Asking) {
  const key = `${countryCode}|${year}`
  const kept = stillKept(holidaysKept.get(key), asking)
  if (kept !== undefined) return kept
  const { status, body } = await fetchJson(`${HOLIDAYS_URL}/${year}/${countryCode}`)
  let answer: HolidayList | null = status === 204 || status === 404 ? "no list" : null
  if (Array.isArray(body)) {
    const holidays = new Map<string, string>()
    for (const item of body as { date?: unknown; name?: unknown; global?: unknown }[]) {
      if (typeof item.date !== "string" || typeof item.name !== "string" || item.global !== true) continue
      const name = item.name.trim().slice(0, 80)
      if (!name) continue
      const was = holidays.get(item.date)
      holidays.set(item.date, was && was !== name ? `${was} and ${name}` : name)
    }
    answer = holidays
  }
  keep(holidaysKept, key, { at: asking.nowMs, answer })
  return answer
}

type CountryCard = Parameters<typeof placeCardsByDay>[1][number] & Pick<ActivityRow, "place">

/**
 * The country each of a trip's days is in (Travel features 8, part 5): the one
 * in the address of the card its weather follows, or where that names none, of
 * another card on the day, or else the destination's.
 */
export function countriesByDay(days: number, cards: readonly CountryCard[], destination: string | null) {
  return placeCardsByDay(days, cards).map((chosen, index) => {
    const onDay = sortColumn(cards.filter((card) => card.day === index + 1))
    for (const card of chosen ? [chosen, ...onDay] : onDay) {
      const code = countryAt(card.place?.address)?.code
      if (code) return code
    }
    return destination
  })
}

/** The public holidays on a trip's dates, with each list it read by "JP|2026", one per country and year however many days share it. */
async function holidaysOn(dates: readonly string[], countries: readonly (string | null)[], asking: Asking) {
  const listOf = (index: number) => (countries[index] ? `${countries[index]}|${dates[index].slice(0, 4)}` : null)
  const wanted = [...new Set(dates.flatMap((_, index) => listOf(index) ?? []))]
  const lists = new Map(
    await Promise.all(
      wanted.map(async (list) => {
        const [country, year] = list.split("|")
        return [list, await holidaysIn(country, Number(year), asking)] as const
      })
    )
  )
  const holidays = dates.flatMap((date, index): DayHoliday[] => {
    const list = lists.get(listOf(index) ?? "")
    const name = list instanceof Map ? list.get(date) : undefined
    return name ? [{ day: index + 1, name }] : []
  })
  return { holidays, lists }
}

const datesOf = (startDate: string, days: number) => Array.from({ length: days }, (_, index) => addDays(startDate, index))

/** A trip's public holidays alone, for the days its repeats leave out (Travel features 9, stage 2). */
export async function tripHolidays(trip: TripRow, database: CustomShellDb = db, at: Date = new Date()): Promise<DayHoliday[]> {
  if (!trip.startDate) return []
  const { destinationCountry, cards } = await tripAreas(trip, at.getTime(), database)
  const countries = countriesByDay(trip.days, cards, destinationCountry)
  return (await holidaysOn(datesOf(trip.startDate, trip.days), countries, { nowMs: at.getTime(), again: false })).holidays
}

/** Each trip day's typical weather past the forecast, and each public holiday on it. Empty for a trip with no dates. */
export async function loadTripOutlook(
  userId: string,
  tripId: string,
  database: CustomShellDb = db,
  at: Date = new Date(),
  /** Try again: a failure kept from a moment ago is asked for once more. */
  again = false
): Promise<{ typical: TypicalDay[]; holidays: DayHoliday[]; gaps: WeatherGaps }> {
  const trip = await requireTrip(userId, tripId, database)
  if (!trip.startDate) return { typical: [], holidays: [], gaps: {} }
  const asking = { nowMs: at.getTime(), again }
  const { destinationCountry, destinationFailed, cards, areas, areaOfDay } = await tripAreas(trip, at.getTime(), database)
  const today = todayIn(trip.timeZone, at)
  const dates = datesOf(trip.startDate, trip.days)
  const countries = countriesByDay(trip.days, cards, destinationCountry)
  const pastForecast = (date: string) => daysBetween(today, date) >= FORECAST_DAYS
  const [typical, { holidays, lists }] = await Promise.all([
    Promise.all(
      areas.map((area, index) =>
        typicalWeather(
          area,
          dates.filter((date, day) => areaOfDay[day] === index && pastForecast(date)),
          today,
          asking
        )
      )
    ),
    holidaysOn(dates, countries, asking),
  ])
  const typicalDays: TypicalDay[] = []
  dates.forEach((date, index) => {
    const area = areaOfDay[index]
    const usual = area === null ? undefined : typical[area]?.get(date)
    if (usual) typicalDays.push({ day: index + 1, ...usual })
  })
  const unlisted = [...lists].filter(([, list]) => list === "no list").map(([key]) => countryName(key.split("|")[0]))
  return {
    typical: typicalDays,
    holidays,
    gaps: {
      weather: typical.includes(null) || (destinationFailed && dates.some((date, day) => areaOfDay[day] === null && pastForecast(date))),
      holidays: [...lists.values()].includes(null) || (destinationFailed && countries.includes(null)),
      noCountry: !destinationFailed && countries.every((country) => country === null),
      noHolidayList: [...new Set(unlisted)],
    },
  }
}
