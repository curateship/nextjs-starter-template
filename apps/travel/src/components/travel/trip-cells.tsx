import * as React from "react"
import { useRouter } from "@tanstack/react-router"

import { Chip } from "@/components/crm/crm-table"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { BoxCell, ChoiceCell, NoneCell, TextCell } from "@/components/shared/table-cells"
import { CellButton, PickCell } from "@/components/travel/cells"
import { DateBox } from "@/components/travel/date-box"
import { DayChoices } from "@/components/travel/day-choices"
import { RateTrip } from "@/components/travel/rate-trip"
import { daysThatGo, RemoveDaysDropdown, type LostCards } from "@/components/travel/remove-days"
import { RatingValue } from "@/components/travel/stars"
import { TripProvider, type TripContextValue } from "@/components/travel/trip-context"
import { STATUS_CHOICES, StatusWords } from "@/components/travel/trip-fields"
import { ErrorRow } from "@/components/ui/error-row"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { addTripDays, removeTripDays } from "@/lib/api/travel/days"
import { loadTrip, saveTrip, type TripListRow } from "@/lib/api/travel/trips"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { daysBetween, formatTripDates, lastDate } from "@/lib/travel/dates"
import { getTravelErrorMessage, TRAVEL_ERRORS } from "@/lib/travel/errors"
import { MAX_TRIP_DAYS, type TripStatus } from "@/lib/travel/rules"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

type Asking = { trip: TripListRow; from: number; to: number; count: number }

/**
 * Saves a trip from its row in the Trips table (Travel trips 4, part 9).
 * `version` goes up with each save, for the open trip to be read again.
 * Fewer days ask about the activities on the ones that go, as End date does,
 * and `question` is drawn once beside the table.
 */
export function useTripRows() {
  const router = useRouter()
  const [run] = useAsyncAction(getTravelErrorMessage)
  const [version, setVersion] = React.useState(0)
  const [asking, setAsking] = React.useState<Asking | null>(null)
  const readAgain = React.useCallback(async () => {
    setVersion((count) => count + 1)
    await router.invalidate()
  }, [router])

  const save = (trip: TripListRow, patch: Omit<Parameters<typeof saveTrip>[0], "tripId">) =>
    run(async () => {
      await saveTrip({ tripId: trip.id, ...patch })
      await readAgain()
    })

  const takeOff = (tripId: string, from: number, to: number, cards: LostCards) =>
    run(async () => {
      await removeTripDays(tripId, Array.from({ length: from - to }, (_, index) => to + index + 1), cards)
      await readAgain()
    })

  /** The row doesn't hold the trip's activities, so the trip is read to see what is on the days that go. */
  const setDays = (trip: TripListRow, days: number) =>
    run(async () => {
      const page = await loadTrip(trip.id)
      const from = page.trip.days
      const count = page.activities.filter((activity) => activity.day !== null && activity.day > days).length
      if (days > from) await addTripDays(trip.id, from, days - from)
      else if (days < from && count) return setAsking({ trip, from, to: days, count })
      else if (days < from) await removeTripDays(trip.id, Array.from({ length: from - days }, (_, index) => days + index + 1), "ideas")
      await readAgain()
    })

  return {
    version,
    readAgain,
    save,
    setDays,
    question: asking ? (
      <RemoveDaysDropdown
        open
        title={`Make ${asking.trip.name} ${asking.to === 1 ? "1 day" : `${asking.to} days`}?`}
        description={daysThatGo(asking.to + 1, asking.from, asking.count)}
        count={asking.count}
        onRemove={(cards) => takeOff(asking.trip.id, asking.from, asking.to, cards)}
        onClose={() => setAsking(null)}
      />
    ) : null,
  }
}

type TripRows = ReturnType<typeof useTripRows>
type CellProps = { trip: TripListRow; rows: TripRows; readOnly: boolean }

/** The start and the end, each in its own box. An earlier end asks about what is on the days that go. */
export function DatesCell({ trip, rows, readOnly }: CellProps) {
  const dates = formatTripDates(trip.startDate, trip.days)
  if (readOnly) return dates ?? <NoneCell />
  const ids = `row-${trip.id}`
  return (
    <BoxCell
      label={`Dates of ${trip.name}: ${dates ?? "None"}`}
      box={
        <>
          <div className="grid gap-1.5">
            <Label htmlFor={`${ids}-start`}>Start date</Label>
            <DateBox id={`${ids}-start`} value={trip.startDate} onPick={(startDate) => void rows.save(trip, { startDate })} />
          </div>
          {trip.startDate ? (
            <div className="grid gap-1.5">
              <Label htmlFor={`${ids}-end`}>End date</Label>
              <DateBox
                id={`${ids}-end`}
                value={lastDate(trip.startDate, trip.days)}
                from={trip.startDate}
                to={lastDate(trip.startDate, MAX_TRIP_DAYS)}
                onPick={(end) => (end ? void rows.setDays(trip, daysBetween(trip.startDate!, end) + 1) : undefined)}
              />
            </div>
          ) : null}
        </>
      }
    >
      {dates ?? <NoneCell />}
    </BoxCell>
  )
}

/** How long until it starts has nothing of its own to change, so it opens the start date, which decides it. */
export function CountdownCell({ trip, rows, words }: Omit<CellProps, "readOnly"> & { words: string }) {
  return (
    <PickCell
      label={`Start date of ${trip.name}: ${words}`}
      box={(close) => (
        <div className="-m-3 grid [&>[data-slot=calendar]]:mx-auto">
          <DayChoices
            value={trip.startDate}
            clearLabel="Clear"
            onPick={(startDate) => {
              close()
              if (startDate !== trip.startDate) void rows.save(trip, { startDate })
            }}
          />
        </div>
      )}
    >
      <span className={cn(words === "on now" && "font-medium text-foreground")}>{words}</span>
    </PickCell>
  )
}

export function DaysCell({ trip, rows, readOnly }: CellProps) {
  if (readOnly) return trip.days
  return (
    <TextCell
      label={`Days of ${trip.name}: ${trip.days}`}
      name="Days"
      value={String(trip.days)}
      inputMode="numeric"
      maxLength={3}
      onCommit={(typed) => {
        const days = Number(typed)
        if (!/^\d+$/.test(typed) || days < 1 || days > MAX_TRIP_DAYS) {
          showErrorToast(TRAVEL_ERRORS.daysNotNumber)
          return false
        }
        void rows.setDays(trip, days)
      }}
    >
      {trip.days}
    </TextCell>
  )
}

export function StatusCell({ trip, rows, readOnly }: CellProps) {
  const chip = (status: TripStatus) => (
    <Chip muted>
      <StatusWords status={status} />
    </Chip>
  )
  if (readOnly) return chip(trip.status)
  return (
    <ChoiceCell
      label={`Status of ${trip.name}`}
      value={trip.status as string}
      options={STATUS_CHOICES}
      onPick={(status) => rows.save(trip, { status: status as TripStatus })}
    >
      {(status) => chip(status as TripStatus)}
    </ChoiceCell>
  )
}

/** An average, so it opens Rate the trip, which has the stars it is made of. */
export function RatingCell({ trip, readOnly, onRate }: Pick<CellProps, "trip" | "readOnly"> & { onRate: () => void }) {
  const rating = <RatingValue rating={trip.rating} />
  if (readOnly) return rating
  return (
    <CellButton aria-label={`Rate ${trip.name}`} aria-haspopup="dialog" onClick={onRate}>
      {rating}
    </CellButton>
  )
}

const NO_WEATHER: TripContextValue["weather"] = { forecast: [], typical: [], holidays: [] }

/** Rate the trip from a row, which holds none of the trip's activities: they are read as it opens. */
export function RateTripOf({ tripId, onSaved, ...dropdown }: ActionView & { tripId: string; onSaved: () => Promise<unknown> }) {
  const read = useLoad(() => loadTrip(tripId), getTravelErrorMessage, { keys: [tripId] })
  const { data: page, setData } = read
  const value = React.useMemo<TripContextValue | null>(
    () =>
      page && {
        page,
        typesById: new Map(page.types.map((type) => [type.id, type])),
        refresh: async () => {
          setData(await loadTrip(tripId))
          await onSaved()
        },
        openActivity: () => undefined,
        openActivityId: undefined,
        readOnly: false,
        weather: NO_WEATHER,
        openTripNote: () => undefined,
        noteRequest: null,
      },
    [onSaved, page, setData, tripId]
  )
  if (!value) {
    return (
      <DropdownView title="Rate the trip" back={dropdown.back} onLeave={dropdown.onLeave}>
        {read.error ? <ErrorRow message={read.error} onRetry={read.retry} className="py-0" /> : <LoadingRow label="Loading the trip…" className="py-0" />}
      </DropdownView>
    )
  }
  return (
    <TripProvider value={value}>
      <RateTrip {...dropdown} />
    </TripProvider>
  )
}
