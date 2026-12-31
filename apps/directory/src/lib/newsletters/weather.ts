import { formatEventDayHeading } from "@/lib/events/event-time"

/**
 * Which weather is worth a line in a newsletter (task newsletters/01, Part 13).
 * Tyler, 30 Dec 2026: "it should only mention the weather if its worth
 * mentioning like if there is a blizzard today or if the day as an unusual nice
 * weather". The numbers are Claude's reading of that and his to change. On any
 * other day the AI is told nothing about the weather, so it can't bring it up.
 */

const WEATHER_RULES = {
  /** Centimetres of snow in one day. */
  heavySnow: 15,
  /** Kilometres an hour, with a thunderstorm and without one. */
  stormGusts: 70,
  windGusts: 90,
  /** Celsius, the day's high. */
  bitterCold: -20,
  greatHeat: 32,
  /** Degrees above the usual high for the date. */
  unusuallyWarm: 7,
} as const

export type ForecastDay = {
  /** "2026-12-31". */
  day: string
  /** The World Meteorological Organization's code for the day's weather. */
  code: number
  high: number
  snow: number
  gusts: number
  /** The usual high for this date, or null when it is not known. */
  usualHigh: number | null
}

const FREEZING_RAIN = [66, 67]
const THUNDER = [95, 96, 99]

function worthSaying({ code, high, snow, gusts, usualHigh }: ForecastDay): string {
  const R = WEATHER_RULES
  if (snow >= R.heavySnow) return `heavy snow, about ${Math.round(snow)} centimetres`
  if (FREEZING_RAIN.includes(code)) return "freezing rain"
  if (THUNDER.includes(code) && gusts >= R.stormGusts) return `a thunderstorm with wind gusts of ${Math.round(gusts)} kilometres an hour`
  if (gusts >= R.windGusts) return `a storm with wind gusts of ${Math.round(gusts)} kilometres an hour`
  if (high < R.bitterCold) return `bitter cold, with a high of ${Math.round(high)} Celsius`
  if (high > R.greatHeat) return `great heat, with a high of ${Math.round(high)} Celsius`
  if (usualHigh !== null && high >= usualHigh + R.unusuallyWarm) {
    return `unusually nice weather, with a high of ${Math.round(high)} Celsius when ${Math.round(usualHigh)} is usual`
  }
  return ""
}

/** One line for each day worth mentioning: "Thursday, December 31: heavy snow, about 25 centimetres". */
export const weatherWorthSaying = (days: ForecastDay[]): string[] =>
  days.flatMap((day) => {
    const line = worthSaying(day)
    return line ? [`${formatEventDayHeading(day.day)}: ${line}`] : []
  })
