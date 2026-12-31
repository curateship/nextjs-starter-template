import * as React from "react"

import { useTrip } from "@/components/travel/trip-context"
import { useTripAction } from "@/components/travel/use-trip-action"
import { Input } from "@/components/ui/input"
import { addTripDays } from "@/lib/api/travel/days"
import { getTravelErrorMessage, TRAVEL_ERRORS } from "@/lib/travel/errors"
import { MAX_TRIP_DAYS } from "@/lib/travel/rules"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/**
 * Adding days after one of the trip's, several in one save (Travel features 9,
 * part 150): the number to add, 1 at first, and the adding. A trip stops at 365
 * days, so asking for more says how many still fit and adds none.
 */
export function useAddDays(after: number, onAdded?: () => void) {
  const { page, refreshTrip } = useTrip()
  const { trip } = page
  const [run, busy] = useTripAction(getTravelErrorMessage)
  const [typed, setTyped] = React.useState("1")
  const count = Number(typed)
  const room = MAX_TRIP_DAYS - trip.days
  const isNumber = Number.isInteger(count) && count >= 1

  /** Adds them, or says why not. */
  async function add() {
    if (room < 1) showErrorToast(TRAVEL_ERRORS.tooManyDays)
    else if (!isNumber) showErrorToast("Type how many days to add, 1 or more.")
    else if (count > room) showErrorToast(`Only ${room} more ${room === 1 ? "day fits" : "days fit"}. ${TRAVEL_ERRORS.tooManyDays}`)
    else {
      const added = await run(async () => {
        await addTripDays(trip.id, after, count)
        await refreshTrip()
      })
      if (!added) return
      setTyped("1")
      onAdded?.()
    }
  }
  return { typed, setTyped, add, busy, words: isNumber && count > 1 ? `${count} days` : "a day" }
}

/** The number to add, beside the button that adds them. Enter in it is that button. */
export function DayCount({ days, onAdd, className }: { days: ReturnType<typeof useAddDays>; onAdd: () => void; className?: string }) {
  return (
    <Input
      aria-label="How many days to add"
      inputMode="numeric"
      autoComplete="off"
      maxLength={3}
      value={days.typed}
      disabled={days.busy}
      className={cn("h-7 w-10 px-1 text-center tabular-nums", className)}
      onChange={(event) => days.setTyped(event.target.value.replace(/\D/g, ""))}
      onFocus={(event) => event.currentTarget.select()}
      onKeyDown={(event) => {
        if (event.key !== "Enter") return
        event.preventDefault()
        onAdd()
      }}
    />
  )
}
