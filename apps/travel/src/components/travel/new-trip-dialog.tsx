import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { format } from "date-fns"
import { CalendarIcon, Loader2Icon } from "lucide-react"

import { DayChoices } from "@/components/travel/day-choices"
import { draftWhenOpened } from "@/components/travel/draft-on-arrival"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { DatePicker } from "@/components/ui/date-picker"
import {
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { FormDialog } from "@/components/ui/form-dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NumberField } from "@/components/ui/number-field"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { loadLastTripRepeats } from "@/lib/api/travel/repeats"
import { loadSavedPlaces } from "@/lib/api/travel/saved-places"
import { makeTrip } from "@/lib/api/travel/trips"
import { getActivityTypes } from "@/lib/api/travel/types"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { cityOf } from "@/lib/travel/city"
import { daysBetween, isoToLocalDate, lastDate, localDateToIso } from "@/lib/travel/dates"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { placesFor } from "@/lib/travel/places-for"
import { CURRENCIES, currencyLabel, MAX_TRIP_DAYS, TRIP_NAME_MAX, type Currency } from "@/lib/travel/rules"
import { showErrorToast } from "@/lib/toast/error-toast"

/** The days a new trip starts on. */
const FIRST_DAYS = 5

/**
 * New trip asks for a name and a number of days. Dates are optional and can
 * be added later (Tyler, 2 Nov 2026), and the currency is the trip's one
 * currency for every cost and its budget. The currency starts on the one the
 * person used last (`usualCurrency`, Travel features 5, part 1) until they
 * pick another. Once there is a start date, End date and Days are one thing
 * said two ways: changing either moves the other (Travel polish 6, part 10).
 */
export function NewTripDialog({
  open,
  usualCurrency,
  onClose,
}: {
  open: boolean
  usualCurrency: Currency
  onClose: () => void
}) {
  const navigate = useNavigate()
  const [name, setName] = React.useState("")
  const [destination, setDestination] = React.useState("")
  const [days, setDays] = React.useState(FIRST_DAYS)
  // Null until a currency is picked, so the usual one shows as the list of trips changes.
  const [pickedCurrency, setCurrency] = React.useState<Currency | null>(null)
  const currency = pickedCurrency ?? usualCurrency
  const [startDate, setStartDate] = React.useState<string | null>(null)
  const [draft, setDraft] = React.useState(false)
  const [bringing, setBringing] = React.useState<string[]>([])
  // Read as the window opens. A last trip with no repeats has no list (Travel features 9, part 135).
  const last = useLoad(() => (open ? loadLastTripRepeats() : Promise.resolve(null)), getTravelErrorMessage, { keys: [open] })
  // His saved places, for the ones in the city the destination names (Travel features 11, part 33).
  const saved = useLoad(() => (open ? loadSavedPlaces() : Promise.resolve(null)), getTravelErrorMessage, { keys: [open] })
  const types = useLoad(() => (open ? getActivityTypes() : Promise.resolve(null)), getTravelErrorMessage, { keys: [open] })
  const [takenPlaces, setTakenPlaces] = React.useState<string[]>([])
  const yours = React.useMemo(() => placesFor(destination, saved.data ?? []), [destination, saved.data])
  const [invalid, setInvalid] = React.useState(false)
  const [destinationInvalid, setDestinationInvalid] = React.useState(false)
  const [run, saving] = useAsyncAction(getTravelErrorMessage)
  const dirty = Boolean(name.trim() || destination.trim() || startDate || days !== FIRST_DAYS || pickedCurrency || draft || bringing.length || takenPlaces.length)
  const endDate = lastDate(startDate, days)

  function close() {
    setName("")
    setDestination("")
    setDays(FIRST_DAYS)
    setCurrency(null)
    setStartDate(null)
    setDraft(false)
    setBringing([])
    setTakenPlaces([])
    setInvalid(false)
    setDestinationInvalid(false)
    onClose()
  }

  async function create() {
    if (!name.trim()) {
      setInvalid(true)
      showErrorToast("Give the trip a name.")
      return
    }
    if (draft && !destination.trim()) {
      setDestinationInvalid(true)
      showErrorToast("Add a destination, so the AI knows where to plan.")
      return
    }
    // In the order they are listed. One ticked for a city since typed over isn't taken.
    const placeIds = (yours?.places ?? []).flatMap((place) => (takenPlaces.includes(place.id) ? place.id : []))
    let tripId = ""
    let placesFailed = false
    const ok = await run(async () => {
      const made = await makeTrip({ name, days, currency, startDate, destination: destination || null, repeatIds: bringing, placeIds })
      tripId = made.id
      placesFailed = made.placesFailed
    })
    if (!ok) return
    // The trip opens on its drafted plan, still to be checked before anything is saved (Travel features part 7).
    if (draft) draftWhenOpened(tripId)
    close()
    await navigate({ to: "/trips/$tripId", params: { tripId } })
    // Said once the trip is open: a change of address clears an error toast.
    if (placesFailed) showErrorToast("The trip is made, but your places could not be added to it. Add them from its Places block.")
  }

  return (
    <FormDialog open={open} dirty={dirty} busy={saving} onClose={close}>
      {(requestClose) => (
        <DialogContent variant="admin" className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>New trip</DialogTitle>
            <DialogDescription>Dates are optional. Plan the days now and add dates later.</DialogDescription>
          </DialogHeader>
          <form
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={(event) => {
              event.preventDefault()
              void create()
            }}
          >
            <DialogBody>
              <Card size="sm">
                <CardHeader>
                  <CardTitle>Trip</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="new-trip-name">Name</Label>
                    <Input
                      id="new-trip-name"
                      value={name}
                      maxLength={TRIP_NAME_MAX}
                      placeholder="Tokyo in spring"
                      aria-invalid={invalid || undefined}
                      onChange={(event) => {
                        setName(event.target.value)
                        setInvalid(false)
                      }}
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="new-trip-destination">Destination</Label>
                    <Input
                      id="new-trip-destination"
                      value={destination}
                      maxLength={120}
                      placeholder="Tokyo, Japan"
                      aria-invalid={destinationInvalid || undefined}
                      onChange={(event) => {
                        setDestination(event.target.value)
                        setDestinationInvalid(false)
                      }}
                    />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <NumberField
                      id="new-trip-days"
                      label="Days"
                      value={days}
                      min={1}
                      max={MAX_TRIP_DAYS}
                      onChange={setDays}
                    />
                    <div className="grid gap-2">
                      <Label htmlFor="new-trip-currency">Currency</Label>
                      <Select value={currency} onValueChange={(value) => setCurrency(value as Currency)}>
                        <SelectTrigger id="new-trip-currency" className="w-full sm:w-fit">
                          {/* The list names each currency; the picked one stays the short code. */}
                          <SelectValue>{currency}</SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {CURRENCIES.map((code) => (
                            <SelectItem key={code} value={code}>
                              {currencyLabel(code)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid content-start gap-2">
                      <Label htmlFor="new-trip-start">Start date</Label>
                      <DatePicker
                        id="new-trip-start"
                        value={isoToLocalDate(startDate)}
                        placeholder="No dates yet"
                        onChange={(date) => setStartDate(localDateToIso(date))}
                      />
                    </div>
                    {/* Days have no dates before the trip does, so there is no end to pick until then. */}
                    {startDate && endDate ? (
                      <EndDateField
                        startDate={startDate}
                        endDate={endDate}
                        onPick={(date) => setDays(daysBetween(startDate, date) + 1)}
                      />
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="new-trip-draft"
                      checked={draft}
                      onCheckedChange={(on) => setDraft(on === true)}
                    />
                    <Label htmlFor="new-trip-draft" className="font-normal">
                      Fill it with a first plan, drafted by AI
                    </Label>
                  </div>
                </CardContent>
              </Card>
              {saved.error ? <ErrorRow message="Your saved places didn't load." onRetry={saved.retry} /> : null}
              {yours ? (
                <Card size="sm">
                  <CardHeader>
                    <CardTitle>Your places in {yours.where}</CardTitle>
                    <CardDescription>The ones you tick go into the trip&apos;s Ideas.</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ul className="grid gap-3">
                      {yours.places.map((place) => (
                        <TakeRow
                          key={place.id}
                          id={`new-trip-place-${place.id}`}
                          title={place.title}
                          line={[types.data?.find((type) => type.id === place.typeId)?.name, cityOf(place)?.name].filter(Boolean).join(" · ")}
                          checked={takenPlaces.includes(place.id)}
                          onChange={(on) => setTakenPlaces((was) => (on ? [...was, place.id] : was.filter((each) => each !== place.id)))}
                        />
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              ) : null}
              {last.error ? <ErrorRow message="Your last trip's repeats didn't load." onRetry={last.retry} /> : null}
              {last.data?.length ? (
                <Card size="sm">
                  <CardHeader>
                    <CardTitle>Repeats from your last trip</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="grid gap-3">
                      {last.data.map(({ id, title, line }) => (
                        <TakeRow
                          key={id}
                          id={`new-trip-repeat-${id}`}
                          title={title}
                          line={line}
                          checked={bringing.includes(id)}
                          onChange={(on) => setBringing((was) => (on ? [...was, id] : was.filter((each) => each !== id)))}
                        />
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              ) : null}
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={requestClose} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2Icon className="size-4 animate-spin" /> : null}
                Create trip
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      )}
    </FormDialog>
  )
}

/** One thing the new trip can start with: a tick, its name and a line under it. */
function TakeRow({ id, title, line, checked, onChange }: { id: string; title: string; line: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <li className="flex items-start gap-2">
      <Checkbox id={id} className="mt-0.5" checked={checked} onCheckedChange={(on) => onChange(on === true)} />
      <Label htmlFor={id} className="grid min-w-0 flex-1 gap-0.5 font-normal">
        <span className="break-words">{title}</span>
        {line ? <span className="text-xs text-muted-foreground">{line}</span> : null}
      </Label>
    </li>
  )
}

/** The shell's date field, whose calendar can't be limited, over the one Trip settings picks its End date from. */
function EndDateField({ startDate, endDate, onPick }: { startDate: string; endDate: string; onPick: (date: string) => void }) {
  const [open, setOpen] = React.useState(false)
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor="new-trip-end">End date</Label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button id="new-trip-end" type="button" variant="outline" className="w-full justify-start px-2.5 font-normal">
            <CalendarIcon className="size-4 text-muted-foreground" />
            {format(isoToLocalDate(endDate)!, "PPP")}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <DayChoices
            value={endDate}
            from={startDate}
            to={lastDate(startDate, MAX_TRIP_DAYS)!}
            onPick={(date) => {
              setOpen(false)
              // A click on the picked day clears it in the calendar; the trip keeps its end.
              if (date) onPick(date)
            }}
          />
        </PopoverContent>
      </Popover>
    </div>
  )
}
