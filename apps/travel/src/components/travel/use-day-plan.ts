import * as React from "react"

import { useTrip } from "@/components/travel/trip-context"
import type { BuiltinType } from "@/lib/travel/activity-types"
import { minutesOf } from "@/lib/travel/board"
import { minutesInto } from "@/lib/travel/dates"
import { listedTimes, takenOn, type Taken } from "@/lib/travel/day-plan"
import { clashes, freeMinutes, freeStretches, hoursOfTrip, nextFreeTime, takenSpan } from "@/lib/travel/day-times"
import { placeTimes } from "@/lib/travel/place-times"
import type { DrawnCard } from "@/lib/travel/repeat-cards"

/** What is on each day of the open trip and what is free, worked out as it is asked for. */
export function useDayPlan() {
  const { page, repeats } = useTrip()
  const { trip, activities } = page
  return React.useMemo(() => {
    const { on: hoursOn } = hoursOfTrip(trip)
    const taken = (day: number, but?: string | null): Taken[] => takenOn(day, activities, repeats, { but })
    return {
      hoursOn,
      taken,
      /** The start times to pick from, the ones with something on marked. Nothing is ever on in Ideas. */
      times: (day: number | null, but?: string | null) => listedTimes(day === null ? [] : taken(day, but), hoursOn(day)),
      /** What is free in a day's hours, stretch by stretch, and added up (parts 136 and 139). */
      freeOn: (day: number) => freeStretches(taken(day), hoursOn(day)),
      freeMinutes: (day: number) => freeMinutes(taken(day), hoursOn(day)),
      /** Whether a card's time has something else on that day. Never, for one with no time and for a stay. */
      isTaken: (day: number, card: DrawnCard) => {
        const span = takenSpan(card)
        return span !== null && clashes(span, taken(day, card.id))
      },
      /** The time a place of a type gets when it is added with none clicked (Travel features 11, shared rule 5), and one for each of several. */
      placeTimes: (day: number, builtins: readonly (BuiltinType | null | undefined)[]) =>
        placeTimes(builtins, taken(day), hoursOn(day), minutesInto(trip, day, hoursOn(day).end)),
      /**
       * The first listed time with room for this long, on today from now on. Null with none. A card that is `after` a
       * time moves on from it, and starts from the top of the day when nothing later is free.
       */
      nextFree: (day: number, length: number | null = null, { but, after = null }: { but?: string; after?: string | null } = {}) => {
        const now = minutesInto(trip, day, hoursOn(day).end) ?? undefined
        const from = (start?: number) => nextFreeTime(taken(day, but), hoursOn(day), length, start)
        return (after === null ? null : from(Math.max(now ?? 0, minutesOf(after) + 1))) ?? from(now)
      },
    }
  }, [activities, repeats, trip])
}
