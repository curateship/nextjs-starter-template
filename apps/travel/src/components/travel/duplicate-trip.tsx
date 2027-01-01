import * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { FormDropdown } from "@/components/shared/clicked-dropdown"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { copyTripAs } from "@/lib/api/travel/trip-admin"
import type { TripListRow } from "@/lib/api/travel/trips"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { TRIP_NAME_MAX } from "@/lib/travel/rules"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * Duplicate, on a trip (task part 39): a small form that hangs from what was
 * clicked. It asks for the new name, starting as "Copy of Tokyo" and selected,
 * so typing replaces it. The copy opens straight away. A trip with repeats has
 * a tick to bring them, on from the start (Travel features 9, part 34).
 */
export function DuplicateTrip({ trip, onClose }: { trip: TripListRow; onClose: () => void }) {
  const navigate = useNavigate()
  const first = `Copy of ${trip.name}`.slice(0, TRIP_NAME_MAX)
  const [name, setName] = React.useState(first)
  const [repeats, setRepeats] = React.useState(true)
  // A blank name is marked on the field, as New trip marks it (Travel polish part 22).
  const [invalid, setInvalid] = React.useState(false)
  const nameRef = React.useRef<HTMLInputElement>(null)
  const [run, busy] = useAsyncAction(getTravelErrorMessage)

  async function copy() {
    if (!name.trim()) {
      setInvalid(true)
      nameRef.current?.focus()
      showErrorToast("Give the copy a name.")
      return
    }
    let id = ""
    const ok = await run(async () => {
      id = (await copyTripAs(trip.id, name, repeats)).id
    })
    if (!ok) return
    onClose()
    await navigate({ to: "/trips/$tripId", params: { tripId: id } })
  }

  return (
    <FormDropdown
      open
      title={`Duplicate ${trip.name}`}
      tip={`The copy keeps the days and activities. Dates, Done ticks, ratings and the trip's notes stay with ${trip.name}.`}
      dirty={name !== first || !repeats}
      busy={busy}
      submitLabel="Duplicate"
      onSubmit={() => void copy()}
      onClose={onClose}
    >
      <div className="grid gap-2">
        <Label htmlFor="copy-trip-name">Name</Label>
        <Input
          ref={nameRef}
          id="copy-trip-name"
          aria-invalid={invalid || undefined}
          value={name}
          maxLength={TRIP_NAME_MAX}
          autoFocus
          onFocus={(event) => event.target.select()}
          onChange={(event) => {
            setName(event.target.value)
            if (invalid && event.target.value.trim()) setInvalid(false)
          }}
        />
      </div>
      {trip.hasRepeats ? (
        <div className="flex items-center gap-2">
          <Checkbox id="copy-trip-repeats" checked={repeats} onCheckedChange={(checked) => setRepeats(checked === true)} />
          <Label htmlFor="copy-trip-repeats">Bring its repeats</Label>
        </div>
      ) : null}
    </FormDropdown>
  )
}
