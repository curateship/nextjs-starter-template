import * as React from "react"
import { PlusIcon, Trash2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { FormDialog } from "@/components/ui/form-dialog"
import { Input } from "@/components/ui/input"
import { LoadingRow } from "@/components/ui/loading-row"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { dayForPicker, dayFromPicker } from "@/lib/events/picker-day"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import {
  OPEN_HOUSES_MOST,
  openHousesProblem,
  VIEWING_MINUTES,
  VIEWING_PLACES_MOST,
  VIEWING_TIMES_MOST,
  viewingTimesProblem,
  type RealEstateTimes,
  type RealEstateTimesInput,
} from "@/lib/real-estate/real-estate-times"

/** One row as it is being typed. `key` stays the same while it is, so its boxes keep their place. */
type OpenHouseRow = { key: string; day: string; starts: string; ends: string }
type ViewingRow = { key: string; id?: string; day: string; starts: string; minutes: number; places: string; booked: number }

const openHouseRows = (times: RealEstateTimes | null): OpenHouseRow[] =>
  (times?.openHouses ?? []).map((time) => ({ key: time.id, day: time.day, starts: time.starts, ends: time.ends }))

const viewingRows = (times: RealEstateTimes | null): ViewingRow[] =>
  (times?.viewingTimes ?? []).map((time) => ({
    key: time.id,
    id: time.id,
    day: time.day,
    starts: time.starts,
    minutes: time.minutes,
    places: String(time.places),
    booked: time.booked,
  }))

const bookedWords = (count: number) => (count === 1 ? "1 person has booked it" : `${count} people have booked it`)

/**
 * A property's open houses and viewing times (task real-estate/01, Parts 34
 * and 36), in one window for an admin and for the agent who posted it.
 *
 * It is saved with Save changes and not by itself, because moving a viewing
 * time or taking one off emails everybody who booked it. Times go up with no
 * review, and one that has passed is not listed: it dropped off by itself.
 */
export function RealEstateTimesDialog({
  propertyId,
  title,
  load,
  save,
  message,
  onClose,
  onSaved,
}: {
  /** The property whose times are open, or nothing while the window is shut. */
  propertyId: string | undefined
  /** The property's title, for the window's heading. */
  title: string
  load: (propertyId: string) => Promise<RealEstateTimes | null>
  save: (propertyId: string, times: RealEstateTimesInput) => Promise<unknown>
  message: (error: unknown) => string
  onClose: () => void
  /** The times changed: whatever counts them reads again. */
  onSaved: () => void
}) {
  // Read when the window opens, so somebody who booked a minute ago is counted.
  const read = useLoad(
    async () => {
      if (!propertyId) return null
      const times = await load(propertyId)
      if (!times) throw new Error("That property is not one of yours.")
      return { propertyId, times }
    },
    message,
    { keys: [propertyId] }
  )
  const times = read.data && read.data.propertyId === propertyId ? read.data.times : null

  const [from, setFrom] = React.useState<RealEstateTimes | null>(null)
  const [openHouses, setOpenHouses] = React.useState<OpenHouseRow[]>([])
  const [viewings, setViewings] = React.useState<ViewingRow[]>([])
  const [made, setMade] = React.useState(0)
  // The rows start again from each read, and only then: typing never moves them.
  if (from !== times) {
    setFrom(times)
    setOpenHouses(openHouseRows(times))
    setViewings(viewingRows(times))
  }
  const [run, busy] = useAsyncAction(message)

  const dirty =
    JSON.stringify(openHouses) !== JSON.stringify(openHouseRows(times)) ||
    JSON.stringify(viewings) !== JSON.stringify(viewingRows(times))
  const newKey = () => {
    setMade((count) => count + 1)
    return `new-${made}`
  }
  const changeOpenHouse = (key: string, patch: Partial<OpenHouseRow>) =>
    setOpenHouses((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)))
  const changeViewing = (key: string, patch: Partial<ViewingRow>) =>
    setViewings((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)))

  const submit = () =>
    void run(async () => {
      if (!propertyId || !times) return
      const input: RealEstateTimesInput = {
        openHouses: openHouses.map(({ day, starts, ends }) => ({ day, starts, ends })),
        viewingTimes: viewings.map(({ id, day, starts, minutes, places }) => ({
          id,
          day,
          starts,
          minutes,
          places: /^\d+$/.test(places.trim()) ? Number(places.trim()) : 0,
        })),
      }
      // Said here first, in the same words the server would use.
      const problem = openHousesProblem(input.openHouses, times.today) ?? viewingTimesProblem(input.viewingTimes, times.today)
      if (problem) throw new Error(problem)
      await save(propertyId, input)
      onSaved()
      onClose()
    })

  return (
    <FormDialog open={Boolean(propertyId)} dirty={dirty} busy={busy} onClose={onClose}>
      {(requestClose) => (
        <DialogContent variant="admin">
          <DialogHeader>
            {/* The property's name sits in the line under the title, where a long one wraps and is not cut short. */}
            <DialogTitle>Open houses and viewing times</DialogTitle>
            <DialogDescription>
              {title ? `${title}. ` : ""}Times are on the site's own clock and go up as soon as you save. One that has passed
              drops off by itself.
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={(event) => {
              event.preventDefault()
              submit()
            }}
          >
            <DialogBody className="grid gap-6">
              {times ? (
                <>
                  <section className="grid gap-3">
                    <div className="grid gap-1">
                      <h3 className="text-sm font-medium">Open houses</h3>
                      <p className="text-sm text-muted-foreground">
                        Anybody can come, and nobody books. The page says when, and the card gets an Open house tag.
                      </p>
                    </div>
                    {openHouses.map((row) => {
                      const id = `open-house-${row.key}`
                      return (
                        <div key={row.key} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[minmax(0,1fr)_7.5rem_7.5rem_auto] sm:items-end">
                          <div className="grid gap-2">
                            <FieldLabel htmlFor={`${id}-day`}>Day</FieldLabel>
                            <DatePicker
                              id={`${id}-day`}
                              value={dayForPicker(row.day)}
                              disabled={busy}
                              onChange={(day) => changeOpenHouse(row.key, { day: dayFromPicker(day) })}
                            />
                          </div>
                          <div className="grid gap-2">
                            <FieldLabel htmlFor={`${id}-starts`}>Starts</FieldLabel>
                            <Input
                              id={`${id}-starts`}
                              type="time"
                              value={row.starts}
                              disabled={busy}
                              onChange={(event) => changeOpenHouse(row.key, { starts: event.target.value })}
                            />
                          </div>
                          <div className="grid gap-2">
                            <FieldLabel htmlFor={`${id}-ends`}>Ends</FieldLabel>
                            <Input
                              id={`${id}-ends`}
                              type="time"
                              value={row.ends}
                              disabled={busy}
                              onChange={(event) => changeOpenHouse(row.key, { ends: event.target.value })}
                            />
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => setOpenHouses((rows) => rows.filter((each) => each.key !== row.key))}
                          >
                            <Trash2Icon className="size-4" />
                            Remove
                          </Button>
                        </div>
                      )
                    })}
                    {openHouses.length < OPEN_HOUSES_MOST ? (
                      <div>
                        <Button
                          type="button"
                          variant="outline"
                          disabled={busy}
                          onClick={() => {
                            const key = newKey()
                            setOpenHouses((rows) => [...rows, { key, day: "", starts: "14:00", ends: "16:00" }])
                          }}
                        >
                          <PlusIcon className="size-4" />
                          Add an open house
                        </Button>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        A property can have {OPEN_HOUSES_MOST} open houses to come. Remove one to add another.
                      </p>
                    )}
                  </section>
                  <section className="grid gap-3">
                    <div className="grid gap-1">
                      <h3 className="text-sm font-medium">Viewing times</h3>
                      <p className="text-sm text-muted-foreground">
                        A visitor books one with a name and an email, and you are both emailed. Moving a time or removing
                        it emails everybody who booked it.
                      </p>
                    </div>
                    {viewings.map((row) => {
                      const id = `viewing-time-${row.key}`
                      return (
                        <div key={row.key} className="grid gap-3 rounded-lg border p-3">
                          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_7.5rem_9rem_6rem_auto] sm:items-end">
                            <div className="grid gap-2">
                              <FieldLabel htmlFor={`${id}-day`}>Day</FieldLabel>
                              <DatePicker
                                id={`${id}-day`}
                                value={dayForPicker(row.day)}
                                disabled={busy}
                                onChange={(day) => changeViewing(row.key, { day: dayFromPicker(day) })}
                              />
                            </div>
                            <div className="grid gap-2">
                              <FieldLabel htmlFor={`${id}-starts`}>Starts</FieldLabel>
                              <Input
                                id={`${id}-starts`}
                                type="time"
                                value={row.starts}
                                disabled={busy}
                                onChange={(event) => changeViewing(row.key, { starts: event.target.value })}
                              />
                            </div>
                            <div className="grid gap-2">
                              <FieldLabel htmlFor={`${id}-minutes`}>Runs for</FieldLabel>
                              <Select
                                value={String(row.minutes)}
                                disabled={busy}
                                onValueChange={(next) => changeViewing(row.key, { minutes: Number(next) })}
                              >
                                <SelectTrigger id={`${id}-minutes`} className="w-full">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {VIEWING_MINUTES.map((minutes) => (
                                    <SelectItem key={minutes} value={String(minutes)}>
                                      {minutes} minutes
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            <div className="grid gap-2">
                              <FieldLabel htmlFor={`${id}-places`} hint={`How many bookings it takes, from 1 to ${VIEWING_PLACES_MOST}.`}>
                                Bookings
                              </FieldLabel>
                              <Input
                                id={`${id}-places`}
                                inputMode="numeric"
                                maxLength={2}
                                value={row.places}
                                disabled={busy}
                                onChange={(event) => changeViewing(row.key, { places: event.target.value })}
                              />
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              disabled={busy}
                              onClick={() => setViewings((rows) => rows.filter((each) => each.key !== row.key))}
                            >
                              <Trash2Icon className="size-4" />
                              Remove
                            </Button>
                          </div>
                          {row.booked ? <p className="text-sm text-muted-foreground">{bookedWords(row.booked)}.</p> : null}
                        </div>
                      )
                    })}
                    {viewings.length < VIEWING_TIMES_MOST ? (
                      <div>
                        <Button
                          type="button"
                          variant="outline"
                          disabled={busy}
                          onClick={() => {
                            const key = newKey()
                            setViewings((rows) => [...rows, { key, day: "", starts: "18:00", minutes: 30, places: "1", booked: 0 }])
                          }}
                        >
                          <PlusIcon className="size-4" />
                          Add a viewing time
                        </Button>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        A property can have {VIEWING_TIMES_MOST} viewing times to come. Remove one to add another.
                      </p>
                    )}
                  </section>
                </>
              ) : read.error ? (
                <ErrorRow message={read.error} onRetry={read.retry} />
              ) : (
                <LoadingRow label="Reading the times…" />
              )}
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={busy} onClick={requestClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                Save changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      )}
    </FormDialog>
  )
}
