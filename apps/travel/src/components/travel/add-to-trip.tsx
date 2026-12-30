import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { CalendarPlusIcon, Loader2Icon } from "lucide-react"

import { PointAnchor } from "@/components/crm/point-anchor"
import { sharedCity, type GoingPlace } from "@/components/travel/place-actions"
import { NightsField, TickRow } from "@/components/travel/place-choices"
import { StartTimeField } from "@/components/travel/start-time-field"
import { useDayLabel } from "@/components/travel/use-day-label"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { addGoAgain, addManyPlaces, addSavedPlace, copyToTrip } from "@/lib/api/travel/saved-places"
import { loadTrip, loadTrips, type TripListRow, type TripPage } from "@/lib/api/travel/trips"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { minutesOf } from "@/lib/travel/board"
import { sameCity, type City } from "@/lib/travel/city"
import { timeOfMinutes } from "@/lib/travel/day-hours"
import { listedTimes, takenOn } from "@/lib/travel/day-plan"
import { hoursOfTrip } from "@/lib/travel/day-times"
import { formatTripDates, minutesInto, todaysDay } from "@/lib/travel/dates"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { hotelsByNight } from "@/lib/travel/hotel-nights"
import { ADD_TO_TRIP_KEY } from "@/lib/travel/panel-keys"
import { placeTimes } from "@/lib/travel/place-times"
import { planTrip } from "@/lib/travel/repeat-cards"
import { tripCities } from "@/lib/travel/trip-cities"
import { addedToTripLine, tabOf } from "@/lib/travel/trips-lists"
import { showErrorToast } from "@/lib/toast/error-toast"

const IDEAS = "ideas"
/** The trip's repeats are placed without its holidays and forecast, which this box doesn't read. */
const NO_WEATHER = { forecast: [], holidays: [] }

/**
 * The trips to add to: the upcoming ones that go to the places' city, then the
 * other upcoming ones, soonest first in both, then the rest. The Bin and
 * archived trips are left out, and so is the trip the place is on already.
 */
function tripChoices(trips: readonly TripListRow[], city: City | null, leaveOut?: string) {
  const goes = (trip: TripListRow) => city !== null && tabOf(trip) === "upcoming" && (trip.cities ?? []).some((each) => sameCity(each, city))
  const rank = (trip: TripListRow) => (goes(trip) ? 0 : tabOf(trip) === "upcoming" ? 1 : 2)
  return trips
    .filter((trip) => trip.id !== leaveOut && (tabOf(trip) === "upcoming" || tabOf(trip) === "past"))
    .map((trip) => ({ trip, goes: goes(trip) }))
    .sort(
      ({ trip: a }, { trip: b }) =>
        rank(a) - rank(b) || (a.startDate ?? "9999").localeCompare(b.startDate ?? "9999") || a.name.localeCompare(b.name)
    )
}

/** What the picked trip has on a day, and the time and nights the places get there. */
function readDay(page: TripPage, day: number, places: readonly GoingPlace[]) {
  const typesById = new Map(page.types.map((type) => [type.id, type]))
  const builtins = places.map((place) => typesById.get(place.typeId ?? "")?.builtin)
  const hours = hoursOfTrip(page.trip).on(day)
  const taken = takenOn(day, page.activities, planTrip(page, NO_WEATHER))
  return {
    hours,
    listed: listedTimes(taken, hours),
    times: placeTimes(builtins, taken, hours, minutesInto(page.trip, day, hours.end)).map((minutes) => (minutes === null ? null : timeOfMinutes(minutes))),
    isHotel: builtins.map((builtin) => builtin === "hotel"),
    hotels: hotelsByNight(page.trip.days, page.activities, typesById),
    city: tripCities(page.trip, page.activities, typesById).ofDay[day - 1] ?? null,
  }
}

/** Several from one start time are an hour each, up to midnight or the end of a day that runs past it. A hotel has none. */
function hourApart(startTime: string, isHotel: readonly boolean[], end: number) {
  let next = minutesOf(startTime)
  return isHotel.map((hotel) => {
    if (hotel || next >= Math.max(24 * 60, end)) return null
    next += 60
    return timeOfMinutes(next - 60)
  })
}

/**
 * What Add to a trip's box holds, drawn afresh each time it opens. It starts on
 * the soonest upcoming trip that goes to the places' city, else on the trip last
 * added to, and always on that trip's Ideas (Travel features 11, part 30). On a
 * day the start time is the one the place gets by itself, and can be changed. A
 * hotel asks for its nights instead (part 10).
 */
function AddBox({
  idBase,
  trips,
  places,
  leaveOut,
  stay = false,
  onAdded,
}: {
  idBase: string
  trips: readonly TripListRow[]
  /** One, or the ticked ones in the order they are listed. */
  places: readonly GoingPlace[]
  /** The trip he is on, which isn't listed. */
  leaveOut?: string
  /** He stays where he is, in place of going to the trip (part 31). */
  stay?: boolean
  onAdded: () => void
}) {
  const navigate = useNavigate()
  const dayLabel = useDayLabel()
  const [run, busy] = useAsyncAction(getTravelErrorMessage)
  const city = sharedCity(places)
  const choices = tripChoices(trips, city, leaveOut)
  // The trip last added to, unless that one is over, archived, in the Bin or gone (Travel polish 7, part 25).
  const [tripId, setTripId] = React.useState(() => {
    if (choices[0]?.goes) return choices[0].trip.id
    const last = window.localStorage.getItem(ADD_TO_TRIP_KEY)
    return choices.find(({ trip }) => trip.id === last && tabOf(trip) === "upcoming")?.trip.id ?? ""
  })
  const [day, setDay] = React.useState<number | null>(null)
  // Null is the time the place gets by itself.
  const [typedTime, setTypedTime] = React.useState<string | null>(null)
  const [nights, setNights] = React.useState(1)
  const [mustDo, setMustDo] = React.useState(false)
  const trip = (choices.find((each) => each.trip.id === tripId) ?? choices[0])?.trip ?? null
  const openTripId = trip?.id
  const { data } = useLoad(async () => (openTripId ? loadTrip(openTripId) : null), getTravelErrorMessage, { keys: [openTripId] })
  const page = data && data.trip.id === openTripId ? data : null
  const onDay = page && day !== null ? readDay(page, day, places) : null

  if (!trip) {
    return <p className="text-sm text-muted-foreground">{`No trip to add ${places.length === 1 ? "it" : "them"} to yet. Make one with New trip in Trips.`}</p>
  }
  const one = places.length === 1
  const asksNights = one && Boolean(onDay?.isHotel[0])
  const everyHotel = Boolean(onDay?.isHotel.every(Boolean))
  const startTime = typedTime ?? (one ? (onDay?.times[0] ?? "") : "")
  // With no signal the trip isn't read, and its times are listed with none marked taken.
  const hours = onDay?.hours ?? hoursOfTrip({ startDate: null }).on(day ?? 1)

  async function add() {
    if (!trip) return
    let first: string | null = null
    let line: string | null = null
    const ok = await run(async () => {
      // Add clicked before the trip was read waits for it, so the time is still the one the place gets.
      const read = day === null ? null : (onDay ?? readDay(await loadTrip(trip.id), day, places))
      const times =
        day === null || !read
          ? places.map(() => null)
          : typedTime === null
            ? read.times
            : typedTime === ""
              ? places.map(() => null)
              : hourApart(typedTime, read.isHotel, read.hours.end)
      const nightsOf = (index: number) => (read?.isHotel[index] ? (one ? nights : 1) : null)
      const where = { day, mustDo, city: read?.city ?? null }
      if (one) {
        const [{ id, from }] = places
        const on = { ...where, startTime: times[0], nights: nightsOf(0) }
        first = (await (from === "saved" ? addSavedPlace(trip.id, id, on) : from === "trip" ? addGoAgain(trip.id, id, on) : copyToTrip(trip.id, id, on))).id
        return
      }
      const result = await addManyPlaces(
        trip.id,
        places.map(({ id, from }, index) => ({ id, from: from === "saved" ? "saved" : "trip", startTime: times[index], nights: nightsOf(index) })),
        where
      )
      first = result.firstId
      line = addedToTripLine(result, trip.name)
    })
    if (!ok) return
    if (first) {
      rememberTrip(trip.id)
      onAdded()
      if (!stay) await navigate({ to: "/trips/$tripId", params: { tripId: trip.id }, search: { open: first } })
    }
    // Said once the trip is open: a change of address clears an error toast.
    if (line) showErrorToast(line)
  }

  const today = todaysDay(trip)
  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
        <FieldLabel htmlFor={`${idBase}-trip`}>Trip</FieldLabel>
        <Select
          value={trip.id}
          onValueChange={(id) => {
            setTripId(id)
            setDay(null)
            setTypedTime(null)
          }}
        >
          <SelectTrigger id={`${idBase}-trip`} className="w-full">
            {/* The list tells two trips of one name apart by their dates; the picked one keeps its name alone. */}
            <SelectValue placeholder="Pick a trip">{trip.name}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {choices.map(({ trip: each, goes }) => (
              <SelectItem key={each.id} value={each.id} textValue={each.name}>
                <span className="grid min-w-0">
                  <span className="truncate">{each.name}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {[formatTripDates(each.startDate, each.days) ?? "No dates", goes ? `Goes to ${city!.name}` : null].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor={`${idBase}-day`}>Day</FieldLabel>
        <Select
          value={day === null ? IDEAS : String(day)}
          onValueChange={(next) => {
            setDay(next === IDEAS ? null : Number(next))
            if (typedTime === "") setTypedTime(null)
          }}
        >
          <SelectTrigger id={`${idBase}-day`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={IDEAS}>Ideas</SelectItem>
            {Array.from({ length: trip.days }, (_, index) => (
              <SelectItem key={index} value={String(index + 1)}>
                {dayLabel(index + 1, trip.startDate, today)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {day === null ? null : asksNights && onDay ? (
        <NightsField id={`${idBase}-nights`} days={trip.days} day={day} value={nights} hotels={onDay.hotels} onChange={setNights} />
      ) : everyHotel ? null : (
        <div className="grid gap-2">
          <StartTimeField id={`${idBase}-time`} value={startTime} times={onDay?.listed ?? listedTimes([], hours)} hours={hours} onChange={setTypedTime} />
          {one || startTime ? null : <p className="text-xs text-muted-foreground">Left empty, each gets a free time of its own.</p>}
        </div>
      )}
      <TickRow label="Must do" checked={mustDo} onChange={setMustDo} />
      <Button type="button" className="justify-self-end" disabled={busy} onClick={() => void add()}>
        {busy ? <Loader2Icon className="size-4 animate-spin" aria-hidden /> : null}
        Add to trip
      </Button>
    </>
  )
}

/** Remembered once a place is on the trip, never from a trip only picked or an add refused. */
function rememberTrip(tripId: string) {
  try {
    window.localStorage.setItem(ADD_TO_TRIP_KEY, tripId)
  } catch {
    // Storage may be full. The place is on the trip all the same, so the trip still opens.
  }
}

// The column is held to the box, so a long trip name is cut short and never pushes Add past the edge.
const boxClassName = "grid w-64 grid-cols-[minmax(0,1fr)] gap-4 p-3"

/**
 * Add to a trip, from a place on the Trips dashboard (Tyler, 12 Nov 2026):
 * a small box under the button with the trip, the day, a start time and Must
 * do, then Add. The place is copied to that day, or into the trip's Ideas, and
 * the trip opens on the copy. A place already on the trip is skipped, and the
 * error says where the first one is.
 */
export function AddToTrip({ trips, place }: { trips: readonly TripListRow[]; place: GoingPlace }) {
  const [open, setOpen] = React.useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" size="sm" variant="outline">
          <CalendarPlusIcon className="size-4" />
          Add to a trip
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className={boxClassName}>
        <AddBox idBase="add-to-trip" trips={trips} places={[place]} onAdded={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  )
}

/** The same box where a row was right-clicked, from its menu's Add to a trip (Travel polish 7, part 23). */
export function AddToTripAt({
  at,
  trips,
  place,
  onClose,
}: {
  at: { x: number; y: number }
  trips: readonly TripListRow[]
  place: GoingPlace
  onClose: () => void
}) {
  return (
    <BoxAt at={at} onClose={onClose}>
      <AddBox idBase="add-to-trip" trips={trips} places={[place]} onAdded={onClose} />
    </BoxAt>
  )
}

/**
 * Add to another trip, on a trip's own activity or repeat (Travel features 11,
 * part 31): the same box without this trip in it. He stays on the trip he is
 * on, which isn't changed. The trips are read as the box opens.
 */
export function AddToAnotherTrip({ at, tripId, place, onClose }: { at: { x: number; y: number }; tripId: string; place: GoingPlace; onClose: () => void }) {
  const { data, error, retry } = useLoad(loadTrips, getTravelErrorMessage)
  return (
    <BoxAt at={at} onClose={onClose}>
      {data ? (
        <AddBox idBase="add-to-another-trip" trips={data.trips} places={[place]} leaveOut={tripId} stay onAdded={onClose} />
      ) : error ? (
        <ErrorRow message={error} onRetry={retry} className="py-0" />
      ) : (
        <LoadingRow label="Loading your trips…" className="py-0" />
      )}
    </BoxAt>
  )
}

function BoxAt({ at, onClose, children }: { at: { x: number; y: number }; onClose: () => void; children: React.ReactNode }) {
  return (
    <Popover open onOpenChange={(open) => (open ? undefined : onClose())}>
      <PopoverAnchor asChild>
        <PointAnchor x={at.x} y={at.y} />
      </PopoverAnchor>
      <PopoverContent align="start" className={boxClassName}>
        {children}
      </PopoverContent>
    </Popover>
  )
}

/**
 * Add to a trip in "N selected" on Saved (Travel features 7, part 2): the same
 * box for every place ticked, in one request. Each gets a time of its own, or a
 * start time picked spaces them an hour apart. The trip opens on the first
 * copy, with a line when some were skipped. With every one already there
 * nothing is added, the line says so, and Places stays.
 */
export function AddManyToTrip({
  trips,
  places,
  onDone,
}: {
  trips: readonly TripListRow[]
  /** The ticked places, in the order they are listed. */
  places: readonly GoingPlace[]
  /** The places are on the trip, which opens next. */
  onDone: () => void
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-2">
      <AddBox idBase="add-many-to-trip" trips={trips} places={places} onAdded={onDone} />
    </div>
  )
}
