/** Open-Meteo's weather codes, in the few kinds a day's heading shows (copied from Project's Daily card). */
export const WEATHER_KINDS = ["clear", "partly-cloudy", "cloudy", "fog", "drizzle", "rain", "snow", "storm"] as const
export type WeatherKind = (typeof WEATHER_KINDS)[number]

export const WEATHER_LABEL: Record<WeatherKind, string> = {
  clear: "Clear",
  "partly-cloudy": "Partly cloudy",
  cloudy: "Cloudy",
  fog: "Fog",
  drizzle: "Drizzle",
  rain: "Rain",
  snow: "Snow",
  storm: "Storms",
}

export function weatherKindOf(code: number): WeatherKind {
  if (code === 0) return "clear"
  if (code <= 2) return "partly-cloudy"
  if (code === 3) return "cloudy"
  if (code === 45 || code === 48) return "fog"
  if (code >= 51 && code <= 57) return "drizzle"
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return "rain"
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow"
  return "storm"
}

/**
 * One day's forecast: Celsius, rounded, and the chance of rain out of 100, or
 * null when there is none. `hourlyRain` is the chance for each hour of the
 * day at the destination, midnight first, for a card's own hour (Travel
 * features 4, part 3); an hour with none is null. Days with the same `area`
 * number are near each other (Travel features 6, part 12).
 */
export type DayWeather = {
  day: number
  area: number
  high: number
  low: number
  kind: WeatherKind
  rain: number | null
  hourlyRain: (number | null)[]
}

/** The chance of rain a day's forecast shows from (Tyler, 3 Nov 2026: "70% rain", only at 30% or more). */
export const RAIN_SHOWN_FROM = 30

/** "70% rain", or null under 30 out of 100 or with no chance given. */
export function rainLine(weather: Pick<DayWeather, "rain">) {
  return weather.rain !== null && weather.rain >= RAIN_SHOWN_FROM ? `${weather.rain}% rain` : null
}

/** How far ahead a forecast is shown (task part 33: "inside the next 14 days"). */
export const FORECAST_DAYS = 14

/**
 * What a day is usually like, for a trip day past the forecast (More Travel
 * features part 7; Tyler: "Usual high, low, rain"): the typical high and low
 * for that date over the last 10 years, in Celsius, and how many of the 30
 * days around it had rain.
 */
export type TypicalDay = { day: number; high: number; low: number; rainDays: number }

/** "Usually 24° / 15° · rain on 8 of 30 days". */
export function typicalLine(typical: Pick<TypicalDay, "high" | "low" | "rainDays">) {
  return `Usually ${typical.high}° / ${typical.low}° · rain on ${typical.rainDays} of 30 days`
}

/** A public holiday at the destination on one of the trip's days (More Travel features part 8). */
export type DayHoliday = { day: number; name: string }

/** The line on a sight or a meal on a public holiday (Tyler: "Heading + card warning"). */
export const HOLIDAY_WARNING = "Holiday, may be shut"

/**
 * What the lists below leave out because nobody knows, rather than because
 * there is none (Travel polish 8, part 18). Overview's Weather and Holidays
 * say so; a trip's own page doesn't.
 */
export type WeatherGaps = {
  /** The forecast, or what later days are usually like, couldn't be read. */
  weather?: boolean
  /** A country's holidays, or which country it is, couldn't be read. */
  holidays?: boolean
  /** Neither the destination nor any activity says which country the trip is in. */
  noCountry?: boolean
  /** The countries the holiday service has no list for, by name. */
  noHolidayList?: string[]
}

/** Everything a day's heading shows about the day: the forecast, or what it is usually like, and any holiday. */
export type TripWeather = { forecast: DayWeather[]; typical: TypicalDay[]; holidays: DayHoliday[]; gaps?: WeatherGaps }

/**
 * The Weather row in an open activity's details (Tyler, 4 Nov 2026: "put it
 * in the 3 dot dropdown right panel", then task "Misc 3", drawn as "9° / 0° ·
 * rain 5 of 30 days"): the high and low first, then the rest in grey. The
 * forecast gives "70% rain" when the chance is 30 out of 100 or more; a day
 * past the forecast gives how many of the 30 days around it usually had rain.
 * Null when the day has neither.
 */
export function weatherRow(weather: TripWeather, day: number): { kind: WeatherKind | null; main: string; more: string | null } | null {
  const forecast = weather.forecast.find((item) => item.day === day)
  if (forecast) return { kind: forecast.kind, main: `${forecast.high}° / ${forecast.low}°`, more: rainLine(forecast) }
  const typical = weather.typical.find((item) => item.day === day)
  if (typical) return { kind: null, main: `${typical.high}° / ${typical.low}°`, more: `rain ${typical.rainDays} of 30 days` }
  return null
}
