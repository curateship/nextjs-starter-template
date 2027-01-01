import * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { NewQuestion, NewRecord, NewText, type NewRecordForm } from "@/components/shared/three-panel/new-record"
import { CurrencyBox } from "@/components/travel/currency-select"
import { DateBox } from "@/components/travel/date-box"
import { draftWhenOpened } from "@/components/travel/draft-on-arrival"
import { TickRow } from "@/components/travel/place-choices"
import { Checkbox } from "@/components/ui/checkbox"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel, InfoTip } from "@/components/ui/field-label"
import { Label } from "@/components/ui/label"
import { NumberField } from "@/components/ui/number-field"
import { ScrollArea } from "@/components/ui/scroll-area"
import { loadLastTripRepeats } from "@/lib/api/travel/repeats"
import { loadSavedPlaces } from "@/lib/api/travel/saved-places"
import { makeTrip } from "@/lib/api/travel/trips"
import { getActivityTypes } from "@/lib/api/travel/types"
import { useLoad } from "@/lib/hooks/use-load"
import { cityOf } from "@/lib/travel/city"
import { daysBetween, lastDate } from "@/lib/travel/dates"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { placesFor } from "@/lib/travel/places-for"
import { MAX_TRIP_DAYS, TRIP_NAME_MAX, type Currency } from "@/lib/travel/rules"
import { showErrorToast } from "@/lib/toast/error-toast"

type NewTripValues = {
  name: string
  destination: string
  days: number
  /** Null until one is picked, so the usual one shows as the list of trips changes. */
  currency: Currency | null
  start: string | null
  /** Fill it with a first plan, drafted by AI. */
  draft: boolean
  places: string[]
  repeats: string[]
}

const EMPTY: NewTripValues = { name: "", destination: "", days: 5, currency: null, start: null, draft: false, places: [], repeats: [] }

/**
 * New trip: its button and its dropdown. It asks for a name and a number of
 * days. Dates are optional and can be added later (Tyler, 2 Nov 2026), and the
 * currency is the trip's one currency for every cost and its budget. It starts
 * on the one the person used last (`usualCurrency`, Travel features 5, part 1).
 * Once there is a start date, End date and Days are one thing said two ways:
 * changing either moves the other (Travel polish 6, part 10).
 */
export function NewTrip({
  usualCurrency,
  left = false,
}: {
  usualCurrency: Currency
  /** The + in the left panel's header. */
  left?: boolean
}) {
  const navigate = useNavigate()
  const [open, setOpen] = React.useState(false)
  // Read as it opens. A last trip with no repeats has no list (Travel features 9, part 135).
  const last = useLoad(() => (open ? loadLastTripRepeats() : Promise.resolve(null)), getTravelErrorMessage, { keys: [open] })
  // The saved places, for the ones in the city the destination names (Travel features 11, part 33).
  const saved = useLoad(() => (open ? loadSavedPlaces() : Promise.resolve(null)), getTravelErrorMessage, { keys: [open] })
  const types = useLoad(() => (open ? getActivityTypes() : Promise.resolve(null)), getTravelErrorMessage, { keys: [open] })
  const yoursIn = (destination: string) => placesFor(destination, saved.data ?? [])

  return (
    <NewRecord<NewTripValues, { id: string; placesFailed: boolean; draft: boolean }>
      noun="trip"
      left={left}
      open={open}
      onOpenChange={setOpen}
      empty={EMPTY}
      describeError={getTravelErrorMessage}
      missing={({ name, destination, draft }) => ({
        ...(name.trim() ? {} : { name: "Give the trip a name." }),
        ...(draft && !destination.trim() ? { destination: "Add a destination, so the AI knows where to plan." } : {}),
      })}
      create={async ({ name, destination, days, currency, start, draft, places, repeats }) => ({
        ...(await makeTrip({
          name,
          days,
          currency: currency ?? usualCurrency,
          startDate: start,
          destination: destination || null,
          repeatIds: repeats,
          // In the order they are listed. One ticked for a city since typed over isn't taken.
          placeIds: (yoursIn(destination)?.places ?? []).flatMap((place) => (places.includes(place.id) ? place.id : [])),
        })),
        draft,
      })}
      onCreated={async ({ id, placesFailed, draft }) => {
        // The trip opens on its drafted plan, still to be checked before anything is saved (Travel features part 7).
        if (draft) draftWhenOpened(id)
        await navigate({ to: "/trips/$tripId", params: { tripId: id } })
        // Said once the trip is open: a change of address clears an error toast.
        if (placesFailed) showErrorToast("The trip is made, but your places could not be added to it. Add them from its Places block.")
      }}
    >
      {(form) => {
        const { values, set } = form
        const yours = yoursIn(values.destination)
        return (
          // On a short screen the questions scroll, and Create trip stays in view. The 5rem is that button, its gap and the padding.
          <ScrollArea className="-mx-1" viewportClassName="max-h-[max(10rem,calc(var(--radix-popover-content-available-height)-5rem))]">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-1">
              <NewText form={form} name="name" label="Name" max={TRIP_NAME_MAX} example="Tokyo in spring" />
              <NewText form={form} name="destination" label="Destination" max={120} example="Tokyo, Japan" />
              <div className="grid grid-cols-2 items-start gap-4">
                <NumberField id={form.id("days")} label="Days" value={values.days} min={1} max={MAX_TRIP_DAYS} onChange={(days) => set({ days })} />
                <NewQuestion form={form} name="currency" label="Currency">
                  <CurrencyBox id={form.id("currency")} value={values.currency ?? usualCurrency} onPick={(currency) => set({ currency })} />
                </NewQuestion>
              </div>
              <TripDates form={form} />
              <TickRow label="Fill it with a first plan, drafted by AI" checked={values.draft} onChange={(draft) => set({ draft })} />
              {saved.error ? <ErrorRow message="Your saved places didn't load." onRetry={saved.retry} className="py-0" /> : null}
              {yours ? (
                <TakeList
                  title={`Your places in ${yours.where}`}
                  tip="The ones you tick go into the trip's Ideas."
                  id={form.id("places")}
                  rows={yours.places.map((place) => ({
                    id: place.id,
                    title: place.title,
                    line: [types.data?.find((type) => type.id === place.typeId)?.name, cityOf(place)?.name].filter(Boolean).join(" · "),
                  }))}
                  taken={values.places}
                  onChange={(places) => set({ places })}
                />
              ) : null}
              {last.error ? <ErrorRow message="Your last trip's repeats didn't load." onRetry={last.retry} className="py-0" /> : null}
              {last.data?.length ? (
                <TakeList
                  title="Repeats from your last trip"
                  id={form.id("repeats")}
                  rows={last.data}
                  taken={values.repeats}
                  onChange={(repeats) => set({ repeats })}
                />
              ) : null}
            </div>
          </ScrollArea>
        )
      }}
    </NewRecord>
  )
}

/** Start date, then End date once there is one: days have no dates before the trip does, so there is no end to pick until then. */
function TripDates({ form }: { form: NewRecordForm<NewTripValues> }) {
  const { start, days } = form.values
  const endId = `${form.id("start")}-end`
  return (
    <div className="grid grid-cols-2 items-start gap-4">
      <NewQuestion form={form} name="start" label="Start date" hint="Dates are optional. Plan the days now and add dates later.">
        <DateBox id={form.id("start")} value={start} className="w-full" onPick={(day) => form.set({ start: day })} />
      </NewQuestion>
      {start ? (
        <div className="grid gap-2">
          <FieldLabel htmlFor={endId}>End date</FieldLabel>
          <DateBox
            id={endId}
            value={lastDate(start, days)}
            from={start}
            to={lastDate(start, MAX_TRIP_DAYS)}
            className="w-full"
            // A click on the picked day clears it in the calendar; the trip keeps its end.
            onPick={(day) => (day ? form.set({ days: daysBetween(start, day) + 1 }) : undefined)}
          />
        </div>
      ) : null}
    </div>
  )
}

/** Things the new trip can start with: a tick, a name and a line under it for each. */
function TakeList({
  title,
  tip,
  id,
  rows,
  taken,
  onChange,
}: {
  title: string
  tip?: string
  id: string
  rows: readonly { id: string; title: string; line: string }[]
  taken: readonly string[]
  onChange: (taken: string[]) => void
}) {
  return (
    <section className="grid gap-3" aria-labelledby={`${id}-title`}>
      <h3 className="flex items-center gap-1.5 text-sm font-medium">
        <span id={`${id}-title`}>{title}</span>
        {tip ? <InfoTip about={title} tip={tip} /> : null}
      </h3>
      <ul className="grid gap-3">
        {rows.map((row) => (
          <li key={row.id} className="flex items-start gap-2">
            <Checkbox
              id={`${id}-${row.id}`}
              className="mt-0.5"
              checked={taken.includes(row.id)}
              onCheckedChange={(on) => onChange(on === true ? [...taken, row.id] : taken.filter((each) => each !== row.id))}
            />
            <Label htmlFor={`${id}-${row.id}`} className="grid min-w-0 flex-1 gap-0.5 font-normal">
              <span className="break-words">{row.title}</span>
              {row.line ? <span className="text-xs text-muted-foreground">{row.line}</span> : null}
            </Label>
          </li>
        ))}
      </ul>
    </section>
  )
}
