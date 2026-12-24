import * as React from "react"
import { Loader2Icon, PlusIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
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
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useLoad } from "@/lib/hooks/use-load"
import {
  nextOpenHouse,
  nextViewingTime,
  OPEN_HOUSES_MOST,
  openHouseName,
  openHouseProblem,
  touchedViewings,
  VIEWING_MINUTES,
  VIEWING_PLACES_MOST,
  VIEWING_TIMES_MOST,
  viewingsNotEmailedWords,
  viewingTimeName,
  viewingTimeProblem,
  type RealEstateTimes,
  type RealEstateTimesInput,
  type SavedRealEstateTimes,
  type TouchedViewing,
  type ViewingTimeInput,
} from "@/lib/real-estate/real-estate-times"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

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

/** One typed viewing time as it is sent. Bookings that are not a whole number read as none, which is refused. */
const viewingInput = ({ id, day, starts, minutes, places }: ViewingRow): ViewingTimeInput => ({
  id,
  day,
  starts,
  minutes,
  places: /^\d+$/.test(places.trim()) ? Number(places.trim()) : 0,
})

const bookedWords = (count: number) => (count === 1 ? "1 person has booked it" : `${count} people have booked it`)

/** Why one time cannot be saved, on a line of its own: its boxes are too narrow to hold the words. */
function TimeProblemLine({ id, words }: { id: string; words: string | undefined }) {
  return words ? (
    <p id={`${id}-problem`} className="col-span-full text-xs text-destructive">
      {words}
    </p>
  ) : null
}

/**
 * A property's open houses and viewing times (task real-estate/01, Parts 34
 * and 36), in one window for an admin and for the agent who posted it.
 *
 * It is saved with Save changes and not by itself, because moving a viewing
 * time or taking one off emails everybody who booked it. When somebody has,
 * it asks first and names the times. Times go up with no review, and one that
 * has passed is not listed: it dropped off by itself.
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
  save: (propertyId: string, times: RealEstateTimesInput) => Promise<SavedRealEstateTimes>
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
  /** The rows a refused Save read, so a box says what is wrong until it is put right, and a row added after it starts clean. */
  const [checked, setChecked] = React.useState<ReadonlySet<string>>(new Set())
  /** What is waiting for a yes, because people booked the times it moves or removes. */
  const [asking, setAsking] = React.useState<{ input: RealEstateTimesInput; touched: TouchedViewing[] } | null>(null)
  // Kept while that window fades out, so its list never empties first.
  const asked = useLastValue(asking)
  // The rows start again from each read, and only then: typing never moves them.
  if (from !== times) {
    setFrom(times)
    setOpenHouses(openHouseRows(times))
    setViewings(viewingRows(times))
    setChecked(new Set())
    setAsking(null)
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

  const today = times?.today ?? ""
  const openHouseWrong = (row: OpenHouseRow) => (checked.has(row.key) ? openHouseProblem(row, today) : null)
  const viewingWrong = (row: ViewingRow) => (checked.has(row.key) ? viewingTimeProblem(viewingInput(row), today) : null)
  /** The first box that is wrong, from the top, and the words that name its time. */
  const firstWrong = () => {
    for (const [index, row] of openHouses.entries()) {
      const wrong = openHouseProblem(row, today)
      if (wrong) return { boxId: `open-house-${row.key}-${wrong.box}`, words: `${openHouseName(index)}: ${wrong.words}` }
    }
    for (const [index, row] of viewings.entries()) {
      const wrong = viewingTimeProblem(viewingInput(row), today)
      if (wrong) return { boxId: `viewing-time-${row.key}-${wrong.box}`, words: `${viewingTimeName(index)}: ${wrong.words}` }
    }
    return null
  }

  const send = async (input: RealEstateTimesInput) => {
    await run(async () => {
      if (!propertyId) return
      const { notEmailed } = await save(propertyId, input)
      if (notEmailed.length) toast.warning(viewingsNotEmailedWords(notEmailed))
      onSaved()
      onClose()
    })
    // Refused or not, the question has been answered, and a refusal is about the rows behind it.
    setAsking(null)
  }
  const submit = () => {
    if (!times) return
    // Checked before the save starts, while the boxes can still take the cursor.
    const wrong = firstWrong()
    if (wrong) {
      setChecked(new Set([...openHouses, ...viewings].map((row) => row.key)))
      document.getElementById(wrong.boxId)?.focus()
      showErrorToast(wrong.words)
      return
    }
    dismissErrorToast()
    const input: RealEstateTimesInput = {
      openHouses: openHouses.map(({ day, starts, ends }) => ({ day, starts, ends })),
      viewingTimes: viewings.map(viewingInput),
    }
    const touched = touchedViewings(times.viewingTimes, input.viewingTimes)
    if (touched.length) setAsking({ input, touched })
    else void send(input)
  }

  return (
    <>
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
                      {openHouses.map((row, index) => {
                        const id = `open-house-${row.key}`
                        const wrong = openHouseWrong(row)
                        const problemId = wrong ? `${id}-problem` : undefined
                        return (
                          <div
                            key={row.key}
                            role="group"
                            aria-label={openHouseName(index)}
                            className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[minmax(0,1fr)_7.5rem_7.5rem_auto] sm:items-end"
                          >
                            <div className="grid gap-2">
                              <FieldLabel htmlFor={`${id}-day`}>Day</FieldLabel>
                              <DatePicker
                                id={`${id}-day`}
                                value={dayForPicker(row.day)}
                                disabled={busy}
                                aria-invalid={wrong?.box === "day"}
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
                                aria-invalid={wrong?.box === "starts"}
                                aria-describedby={wrong?.box === "starts" ? problemId : undefined}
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
                                aria-invalid={wrong?.box === "ends"}
                                aria-describedby={wrong?.box === "ends" ? problemId : undefined}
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
                            <TimeProblemLine id={id} words={wrong?.words} />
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
                              setOpenHouses((rows) => [...rows, { key, ...nextOpenHouse(rows.at(-1)) }])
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
                      {viewings.map((row, index) => {
                        const id = `viewing-time-${row.key}`
                        const wrong = viewingWrong(row)
                        const problemId = wrong ? `${id}-problem` : undefined
                        return (
                          <div
                            key={row.key}
                            role="group"
                            aria-label={viewingTimeName(index)}
                            className="grid gap-3 rounded-lg border p-3"
                          >
                            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_7.5rem_9rem_6rem_auto] sm:items-end">
                              <div className="grid gap-2">
                                <FieldLabel htmlFor={`${id}-day`}>Day</FieldLabel>
                                <DatePicker
                                  id={`${id}-day`}
                                  value={dayForPicker(row.day)}
                                  disabled={busy}
                                  aria-invalid={wrong?.box === "day"}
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
                                  aria-invalid={wrong?.box === "starts"}
                                  aria-describedby={wrong?.box === "starts" ? problemId : undefined}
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
                                  aria-invalid={wrong?.box === "places"}
                                  aria-describedby={wrong?.box === "places" ? problemId : undefined}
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
                            <TimeProblemLine id={id} words={wrong?.words} />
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
                              setViewings((rows) => {
                                const last = rows.at(-1)
                                return [...rows, { key, ...nextViewingTime(last), places: last?.places ?? "1", booked: 0 }]
                              })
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
                  {busy && !asking ? <Loader2Icon className="size-4 animate-spin" /> : null}
                  Save changes
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        )}
      </FormDialog>
      <ConfirmDialog
        open={asking !== null}
        onOpenChange={(open) => {
          if (!open) setAsking(null)
        }}
        title="Email the people who booked?"
        description="People have booked times you moved or removed. Each of them is emailed as soon as you save."
        confirmLabel="Save and email them"
        destructive={asked?.touched.some((time) => time.now === null) ?? false}
        loading={busy}
        onConfirm={() => {
          if (asking) void send(asking.input)
        }}
      >
        <ul className="grid gap-2 text-sm">
          {asked?.touched.map((time) => (
            <li key={time.id}>
              {time.now ? `${time.was} moves to ${time.now}` : `${time.was} is removed`}.{" "}
              <span className="text-muted-foreground">
                {bookedWords(time.booked)}
                {time.now ? "." : time.booked === 1 ? ", and the booking is cancelled." : ", and their bookings are cancelled."}
              </span>
            </li>
          ))}
        </ul>
      </ConfirmDialog>
    </>
  )
}
