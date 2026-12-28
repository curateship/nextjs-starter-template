import { formatTime, minutesOf } from "@/lib/travel/board"
import { dateOfDay, formatDayDate } from "@/lib/travel/dates"
import type { Place } from "@/lib/travel/rules"
import { RAIN_SHOWN_FROM } from "@/lib/travel/weather"

/**
 * Swap a rainy day (More Travel features part 9; Tyler: "From Google's place
 * type"). A card counts as outdoors when Google calls its place one of the
 * kinds below. Only places picked or pasted since 4 Nov 2026 carry Google's
 * kinds, so older cards never warn.
 */
export const OUTDOOR_KINDS = new Set([
  "park",
  "national_park",
  "state_park",
  "city_park",
  "garden",
  "botanical_garden",
  "beach",
  "hiking_area",
  "zoo",
  "wildlife_park",
  "wildlife_refuge",
  "amusement_park",
  "water_park",
  "campground",
  "picnic_ground",
  "playground",
  "dog_park",
  "marina",
  "ski_resort",
  "golf_course",
  "natural_feature",
  "scenic_spot",
  "vineyard",
  "farm",
])

/** A day this rainy or more warns its outdoor cards. */
export const RAINY_FROM = 70
/** A day is dry enough to move to when its chance of rain is under this. */
export const DRY_BELOW = 30

export function isOutdoors(place: Pick<Place, "kinds"> | null) {
  return Boolean(place?.kinds?.some((kind) => OUTDOOR_KINDS.has(kind)))
}

/**
 * For an outdoor card on a day with rain 70 out of 100 or more: "Rain on
 * Tue", and the trip day to move it to, the driest forecast day under 30, the
 * nearer one when two are as dry. Only a day in the same area counts, so a
 * Kyoto card is never sent to a dry day in Tokyo (Travel features 6, part 12).
 * `toDay` is null when no day is dry enough. A dry day where the card's time
 * `isFree` comes before a drier one where it is taken (Travel features 9, part 72).
 * Null when the card isn't outdoors, or its day isn't that rainy or has no
 * forecast.
 */
export function rainyDayMove(
  card: { day: number | null; place: Pick<Place, "kinds"> | null },
  trip: { startDate: string | null },
  forecast: readonly { day: number; rain: number | null; area?: number }[],
  isFree: (day: number) => boolean = () => true
): { warning: string; toDay: number | null } | null {
  if (card.day === null || !isOutdoors(card.place)) return null
  const here = forecast.find((item) => item.day === card.day)
  if (!here || here.rain === null || here.rain < RAINY_FROM) return null
  const date = dateOfDay(trip.startDate, card.day)
  const warning = `Rain on ${date ? formatDayDate(date).split(" ")[0] : `Day ${card.day}`}`
  const from = card.day
  const dry = forecast
    .filter((item) => item.day !== from && item.area === here.area)
    .filter((item): item is typeof item & { rain: number } => item.rain !== null && item.rain < DRY_BELOW)
    .sort((a, b) => a.rain - b.rain || Math.abs(a.day - from) - Math.abs(b.day - from) || b.day - a.day)
  return { warning, toDay: (dry.find((item) => isFree(item.day)) ?? dry[0])?.day ?? null }
}

/**
 * Rain at the card's hour (Travel features 4, part 3; Tyler, 6 Nov 2026:
 * "Card + panel"): "40% rain at 2:30 PM" for an outdoor card with a start
 * time, from the chance in the hour it starts. It shows from 30 out of 100,
 * the same as the day's own rain line. Null for an indoor or untimed card, a
 * day past the forecast, or an hour with no chance given.
 */
export function cardRainLine(
  card: { day: number | null; startTime: string | null; place: Pick<Place, "kinds"> | null },
  forecast: readonly { day: number; hourlyRain?: readonly (number | null)[] }[]
) {
  if (card.day === null || !card.startTime || !isOutdoors(card.place)) return null
  // After midnight it is the next day's weather.
  const hour = Math.floor(minutesOf(card.startTime) / 60)
  const day = card.day + Math.floor(hour / 24)
  const rain = forecast.find((item) => item.day === day)?.hourlyRain?.[hour % 24]
  if (typeof rain !== "number" || rain < RAIN_SHOWN_FROM) return null
  return `${rain}% rain at ${formatTime(card.startTime)}`
}
