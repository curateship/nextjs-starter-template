import * as React from "react"
import { CheckIcon } from "lucide-react"

import { MenuAction } from "@/components/shared/folding-menu"
import { DayPick } from "@/components/travel/day-pick"
import { HoursFields } from "@/components/travel/hours-fields"
import { useTrip } from "@/components/travel/trip-context"
import { useTripAction } from "@/components/travel/use-trip-action"
import { Button } from "@/components/ui/button"
import { saveDayHours } from "@/lib/api/travel/trips"
import { hoursOfTrip } from "@/lib/travel/day-times"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import type { HoursSpan } from "@/lib/travel/rules"

/** Saves a day's hours, or the same for a stretch of days, then reads the trip again. */
export function useSaveDayHours() {
  const { page, refreshTrip } = useTrip()
  const [run, busy] = useTripAction(getTravelErrorMessage)
  const save = (first: number, last: number, hours: Partial<HoursSpan> | null) =>
    run(async () => {
      await saveDayHours({ tripId: page.trip.id, first, last, hours })
      await refreshTrip()
    })
  return [save, busy] as const
}

/**
 * Hours in a day's ⋮ (Travel features 9, part 74): when the day starts and
 * ends, the way back to the trip's, and the same hours for other days too
 * (part 76). Each day keeps them as its own, so changing one later leaves the
 * rest.
 */
export function DayHoursView({ day, onDone }: { day: number; onDone: () => void }) {
  const { trip } = useTrip().page
  const [save, busy] = useSaveDayHours()
  const { own, usual } = hoursOfTrip(trip)
  const hours = own(day) ?? usual(day)
  const beside = day === trip.days ? day - 1 : day + 1
  const [stretch, setStretch] = React.useState({ first: beside, last: beside })
  const { first, last } = stretch
  return (
    <div className="grid w-64 gap-1">
      <div className="px-2 py-1.5">
        <HoursFields id={`day-${day}-hours`} value={hours} onPick={(picked) => void save(day, day, picked)} />
      </div>
      <MenuAction icon={null} onClick={() => (own(day) ? void save(day, day, null) : undefined)}>
        Same as the trip
        {own(day) ? null : <CheckIcon className="ml-auto size-4" aria-label="Picked" />}
      </MenuAction>
      {trip.days > 1 ? (
        <section className="grid gap-3 border-t px-2 pt-3 pb-1" aria-labelledby={`day-${day}-also`}>
          <h4 id={`day-${day}-also`} className="text-sm font-medium">
            Also set these days
          </h4>
          <div className="grid grid-cols-2 gap-3">
            <DayPick id={`day-${day}-first`} label="First day" value={first} onPick={(next) => setStretch({ first: next, last: Math.max(next, last) })} />
            <DayPick id={`day-${day}-last`} label="Last day" value={last} onPick={(next) => setStretch({ first: Math.min(first, next), last: next })} />
          </div>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => void save(first, last, { from: hours.from, to: hours.to }).then((ok) => (ok ? onDone() : undefined))}
          >
            {first === last ? `Set Day ${first}` : `Set Days ${first} to ${last}`}
          </Button>
        </section>
      ) : null}
    </div>
  )
}
