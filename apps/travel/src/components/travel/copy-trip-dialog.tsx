import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { FormDialog } from "@/components/ui/form-dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { copyTripAs } from "@/lib/api/travel/trip-admin"
import type { TripListRow } from "@/lib/api/travel/trips"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { TRIP_NAME_MAX } from "@/lib/travel/rules"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * Copy trip (task part 39), from the copy button on a Trips row, copied from
 * Project's Copy project. It asks for the new name, starting as "Copy of
 * Tokyo" and selected, so typing replaces it. The copy opens straight away.
 * A trip with repeats has a tick to bring them, on from the start (Travel
 * features 9, part 34).
 */
export function CopyTripDialog({ trip, onClose }: { trip: TripListRow | null; onClose: () => void }) {
  const navigate = useNavigate()
  const closing = useLastValue(trip)
  const shown = trip ?? closing
  const [name, setName] = React.useState("")
  const [repeats, setRepeats] = React.useState(true)
  // A blank name is marked on the field, as New trip marks it (Travel polish part 22).
  const [invalid, setInvalid] = React.useState(false)
  const nameRef = React.useRef<HTMLInputElement>(null)
  const [openedFor, setOpenedFor] = React.useState<string | null>(null)
  if (trip && openedFor !== trip.id) {
    setOpenedFor(trip.id)
    setName(`Copy of ${trip.name}`.slice(0, TRIP_NAME_MAX))
    setInvalid(false)
    setRepeats(true)
  }
  if (!trip && openedFor !== null) setOpenedFor(null)
  const [run, busy] = useAsyncAction(getTravelErrorMessage)

  async function copy() {
    if (!trip) return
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
    <FormDialog open={trip !== null} dirty={false} busy={busy} onClose={onClose}>
      {(requestClose) => (
        <DialogContent variant="admin" className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Copy trip</DialogTitle>
            <DialogDescription>
              The copy keeps the days and activities. Dates, Done ticks, ratings and the trip's notes stay with {shown?.name ?? "the trip"}.
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={(event) => {
              event.preventDefault()
              void copy()
            }}
          >
            <DialogBody>
              <Card size="sm">
                <CardHeader>
                  <CardTitle>New trip</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4">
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
                  {shown?.hasRepeats ? (
                    <div className="flex items-center gap-2">
                      <Checkbox id="copy-trip-repeats" checked={repeats} onCheckedChange={(checked) => setRepeats(checked === true)} />
                      <Label htmlFor="copy-trip-repeats">Bring its repeats</Label>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={requestClose} disabled={busy}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
                Copy trip
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      )}
    </FormDialog>
  )
}
