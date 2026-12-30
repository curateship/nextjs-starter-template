import * as React from "react"

import { useTrip } from "@/components/travel/trip-context"
import { useDayPlan } from "@/components/travel/use-day-plan"
import { useTripAction } from "@/components/travel/use-trip-action"
import { addGoAgain, addManyPlaces, addSavedPlace } from "@/lib/api/travel/saved-places"
import { timeOfMinutes } from "@/lib/travel/day-hours"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { hotelsByNight } from "@/lib/travel/hotel-nights"
import type { PlaceItem, YourItem } from "@/lib/travel/trip-places"
import { addedToTripLine } from "@/lib/travel/trips-lists"
import { showErrorToast } from "@/lib/toast/error-toast"

/** Where his places go on the open trip. With no `startTime` each gets one of its own (Travel features 11, shared rule 5). */
type AddOn = { day: number | null; startTime?: string | null; nights?: number | null; mustDo?: boolean }

/**
 * Adds saved places, and ones from other trips, to the open trip: from a free
 * time, a day's +, the Places lists and the trip's search (Travel features 11).
 * Every one of them goes through here, so a place gets the same time everywhere.
 */
export function useAddPlaces() {
  const { page, places, typesById, refresh } = useTrip()
  const plan = useDayPlan()
  const [run, busy] = useTripAction(getTravelErrorMessage)
  const { trip } = page
  const builtinOf = React.useCallback((item: Pick<PlaceItem, "typeId">) => typesById.get(item.typeId ?? "")?.builtin, [typesById])
  const hotels = React.useMemo(() => hotelsByNight(trip.days, page.activities, typesById), [page.activities, trip.days, typesById])
  /** The time each would get on a day, "" with none. */
  const timesOn = React.useCallback(
    (day: number, items: readonly Pick<PlaceItem, "typeId">[]) =>
      plan.placeTimes(day, items.map(builtinOf)).map((minutes) => (minutes === null ? null : timeOfMinutes(minutes))),
    [builtinOf, plan]
  )

  /** Answers with the first card made, or null when none was, which the error says why. */
  async function add(items: readonly YourItem[], { day, startTime, nights, mustDo = false }: AddOn): Promise<string | null> {
    const city = day === null ? null : places.cities.ofDay[day - 1]
    const times = day === null ? items.map(() => null) : startTime !== undefined ? items.map(() => startTime) : timesOn(day, items)
    const nightsOf = (item: YourItem) => (day !== null && builtinOf(item) === "hotel" ? (nights ?? 1) : null)
    let first: string | null = null
    let line: string | null = null
    await run(async () => {
      const [only] = items
      if (items.length === 1) {
        // One by itself is refused with the day it is already on.
        const on = { day, startTime: times[0], nights: nightsOf(only), mustDo, city }
        first = (await (only.kind === "saved" ? addSavedPlace(trip.id, only.id, on) : addGoAgain(trip.id, only.id, on))).id
      } else {
        const result = await addManyPlaces(
          trip.id,
          items.map((item, index) => ({ id: item.id, from: item.kind === "saved" ? "saved" : "trip", startTime: times[index], nights: nightsOf(item) })),
          { day, mustDo, city }
        )
        first = result.firstId
        line = addedToTripLine(result, trip.name)
      }
      await refresh()
    })
    if (line) showErrorToast(line)
    return first
  }

  return { add, busy, timesOn, hotels, isHotel: (item: Pick<PlaceItem, "typeId">) => builtinOf(item) === "hotel" }
}
