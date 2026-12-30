import { CheckIcon } from "lucide-react"

import { DayFinder } from "@/components/travel/day-finder"
import { CHOICE_CLASS, CHOICES_HEIGHT } from "@/components/travel/place-choices"
import { useTrip } from "@/components/travel/trip-context"
import { useDayLabel } from "@/components/travel/use-day-label"
import { todaysDay } from "@/lib/travel/dates"
import { tickedRowRef } from "@/lib/travel/ticked-row"

const showTicked = tickedRowRef('[data-slot="scroll-area-viewport"]')

/**
 * The trip's days to pick from, then Ideas (Travel features 11, parts 12 and
 * 13): each with its city under it and, on the right, the time the place would
 * get there. The day it is on already is ticked.
 */
export function TripDayChoices({
  on,
  timeOn,
  busy,
  onPick,
}: {
  /** The day it is on, null for Ideas. Left out for a place that isn't on the trip. */
  on?: number | null
  timeOn: (day: number) => string | null
  busy: boolean
  /** Null is Ideas. */
  onPick: (day: number | null) => void
}) {
  const { page, places } = useTrip()
  const { trip } = page
  const dayLabel = useDayLabel()
  const today = todaysDay(trip)
  const pick = (day: number | null) => (busy ? undefined : onPick(day))
  return (
    <DayFinder days={Array.from({ length: trip.days }, (_, index) => index + 1)} startDate={trip.startDate} last="Ideas" onPick={pick} viewportClassName={CHOICES_HEIGHT}>
      {(day) => {
        const city = day === null ? null : places.cities.ofDay[day - 1]
        const time = day === null ? null : timeOn(day)
        return (
          <button type="button" className={CHOICE_CLASS} ref={on === day ? showTicked : undefined} aria-current={on === day ? "true" : undefined} onClick={() => pick(day)}>
            <span className="grid min-w-0 flex-1">
              <span className="truncate">{day === null ? "Ideas" : dayLabel(day, trip.startDate, today)}</span>
              {city ? <span className="truncate text-xs text-muted-foreground">{city.name}</span> : null}
            </span>
            {on === day ? (
              <CheckIcon className="size-4 shrink-0" aria-label="Picked" />
            ) : time ? (
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{time}</span>
            ) : null}
          </button>
        )
      }}
    </DayFinder>
  )
}
