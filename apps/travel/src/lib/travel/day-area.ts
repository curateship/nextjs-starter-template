import { sortColumn, type BoardActivity } from "@/lib/travel/board"
import { staysForDay } from "@/lib/travel/best-order"

/** A position on the map. */
export type Spot = { latitude: number; longitude: number }

type DayCard = BoardActivity & {
  nights: number | null
  place: { lat?: number | null; lng?: number | null } | null
}

function spotOf(card: DayCard): Spot | null {
  const { lat, lng } = card.place ?? {}
  return typeof lat === "number" && typeof lng === "number" ? { latitude: lat, longitude: lng } : null
}

/**
 * The card that says where you are on each of a trip's days, for its weather
 * (Travel features 6, part 12) and its holidays (Travel features 8, part 5):
 * the stay you sleep in that night, or else the day's first card with a place
 * on the map. Null is a day with neither, which uses the trip's destination.
 * A stay with no place on the map is passed over.
 */
export function placeCardsByDay<T extends DayCard>(days: number, cards: readonly T[]): (T | null)[] {
  const placed = cards.filter((card) => card.day !== null && spotOf(card))
  const stays = sortColumn(placed.filter((card) => card.nights))
  return Array.from(
    { length: days },
    (_, index) => staysForDay(stays, index + 1).end ?? sortColumn(placed.filter((each) => each.day === index + 1))[0] ?? null
  )
}

/** Where that card is, on each day. */
export function spotsByDay(days: number, cards: readonly DayCard[]): (Spot | null)[] {
  return placeCardsByDay(days, cards).map((card) => card && spotOf(card))
}

/** Days this close to each other, in kilometres, share one forecast. */
export const SAME_AREA_KM = 25

/** Straight-line kilometres between two spots. */
export function kilometresBetween(a: Spot, b: Spot) {
  const radians = (degrees: number) => (degrees * Math.PI) / 180
  const half =
    Math.sin(radians(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(radians(b.longitude - a.longitude) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(half))
}

/**
 * The areas a trip's days are in, and which one each day is in, so the weather
 * is asked for once per area. The destination is the first area, so a trip
 * round one city asks once, as it did before. A day with no spot and no
 * destination to fall back on has no area.
 */
export function areasOf(spots: readonly (Spot | null)[], destination: Spot | null) {
  const areas: Spot[] = destination ? [destination] : []
  const areaOfDay = spots.map((spot) => {
    if (!spot) return destination ? 0 : null
    const near = areas.findIndex((area) => kilometresBetween(area, spot) <= SAME_AREA_KM)
    return near >= 0 ? near : areas.push(spot) - 1
  })
  return { areas, areaOfDay }
}
