import type { Activity } from "@/lib/api/travel/trips"
import type { ActivityType } from "@/lib/travel/activity-types"
import { staysForDay } from "@/lib/travel/best-order"
import { listOf } from "@/lib/travel/repeat-words"

/**
 * Which hotel each night of a trip is spent in (Travel features 11, parts 10
 * and 17). A night belongs to the day it starts on, and the trip's last day has none.
 */

type Stay = Pick<Activity, "title" | "day" | "nights" | "typeId">
type Types = ReadonlyMap<string, Pick<ActivityType, "builtin">>

/** The hotel of each night, Day 1's first, or null. A hotel with no nights typed counts for one. */
export function hotelsByNight(days: number, cards: readonly Stay[], typesById: Types): (string | null)[] {
  const stays = cards.flatMap(({ title, day, nights, typeId }) => {
    const slept = nights ?? (typesById.get(typeId ?? "")?.builtin === "hotel" ? 1 : null)
    return day === null || slept === null ? [] : [{ title, day, nights: slept }]
  })
  return Array.from({ length: Math.max(0, days - 1) }, (_, index) => staysForDay(stays, index + 1).end?.title ?? null)
}

/** The most nights a hotel can have from a day: up to the trip's last night. One, on the last day. */
export const mostNights = (days: number, day: number) => Math.max(1, days - day)

/** "3 nights" */
export const nightsWords = (nights: number) => `${nights} ${nights === 1 ? "night" : "nights"}`

/** "Days 1 to 3 · 3 nights", for a stay's button. */
export function stayWords(day: number, nights: number) {
  return `${nights === 1 ? `Day ${day}` : `Days ${day} to ${day + nights - 1}`} · ${nightsWords(nights)}`
}

/** "Day 5 already has Hotel Nishi", for the first night of a new stay that is taken, or null. */
export function takenNightLine(hotels: readonly (string | null)[], day: number, nights: number) {
  const taken = hotels.findIndex((hotel, index) => hotel !== null && index + 1 >= day && index + 1 < day + nights)
  return taken === -1 ? null : `Day ${taken + 1} already has ${hotels[taken]}`
}

/** "No hotel yet for the nights of Day 1 and Days 4 to 6.", or null with every night covered. */
export function bareNightsLine(hotels: readonly (string | null)[]) {
  const bare = hotels.flatMap((hotel, index) => (hotel === null ? [index + 1] : []))
  if (!bare.length) return null
  const runs: number[][] = []
  for (const day of bare) {
    const last = runs.at(-1)
    if (last?.at(-1) === day - 1) last.push(day)
    else runs.push([day])
  }
  const words = runs.flatMap((run) => (run.length > 2 ? [`Days ${run[0]} to ${run.at(-1)}`] : run.map((day) => `Day ${day}`)))
  return `No hotel yet for the ${bare.length === 1 ? "night" : "nights"} of ${listOf(words)}.`
}
