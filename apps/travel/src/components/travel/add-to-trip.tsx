import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { CalendarPlusIcon, Loader2Icon } from "lucide-react"

import { PointAnchor } from "@/components/crm/point-anchor"
import { StartTimeField } from "@/components/travel/start-time-field"
import { useDayLabel } from "@/components/travel/use-day-label"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { addManySavedPlaces, type LandsOn } from "@/lib/api/travel/saved-places"
import { loadTrip, type TripListRow } from "@/lib/api/travel/trips"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { listedTimes, takenOn } from "@/lib/travel/day-plan"
import { hoursOfTrip } from "@/lib/travel/day-times"
import { formatTripDates, todaysDay } from "@/lib/travel/dates"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { ADD_TO_TRIP_KEY } from "@/lib/travel/panel-keys"
import { planTrip } from "@/lib/travel/repeat-cards"
import { addedToTripLine, tabOf } from "@/lib/travel/trips-lists"
import { showErrorToast } from "@/lib/toast/error-toast"

const IDEAS = "ideas"
/** The trip's repeats are placed without its holidays and forecast, which this box doesn't read. */
const NO_WEATHER = { forecast: [], holidays: [] }

/** Makes the copy and answers with its id. */
type AddPlace = (tripId: string, on: LandsOn) => Promise<{ id: string }>

/** The trip, the day and the start time picked for a copy, for one place's Add to a trip and for many ticked on Saved. */
function useTripAndDay(trips: readonly TripListRow[]) {
  // Upcoming trips first, soonest first; then the rest. The Bin and archived trips are left out.
  const choices = React.useMemo(() => {
    const live = trips.filter((trip) => tabOf(trip) === "upcoming" || tabOf(trip) === "past")
    const rank = (trip: TripListRow) => (tabOf(trip) === "upcoming" ? 0 : 1)
    return [...live].sort(
      (a, b) => rank(a) - rank(b) || (a.startDate ?? "9999").localeCompare(b.startDate ?? "9999") || a.name.localeCompare(b.name)
    )
  }, [trips])
  // It starts on the trip last added to, unless that one is over, archived, in the Bin or gone (Travel polish 7, part 25).
  const [tripId, setTripId] = React.useState(() => {
    const last = window.localStorage.getItem(ADD_TO_TRIP_KEY)
    return choices.find((trip) => trip.id === last && tabOf(trip) === "upcoming")?.id ?? ""
  })
  const [day, setDay] = React.useState(IDEAS)
  const [startTime, setStartTime] = React.useState("")
  const trip = choices.find((each) => each.id === tripId) ?? choices[0] ?? null
  return {
    choices,
    trip,
    /** Null is the trip's Ideas, which ask for no time here. */
    day: day === IDEAS ? null : Number(day),
    startTime: day === IDEAS ? "" : startTime,
    setStartTime,
    /** A trip picked starts on its Ideas. */
    pickTrip: (id: string) => {
      setTripId(id)
      setDay(IDEAS)
      setStartTime("")
    },
    pickDay: (next: number | null) => setDay(next === null ? IDEAS : String(next)),
  }
}

/**
 * The start time on the day picked (Travel features 9, part 44), empty at first. The trip is read for what is on that
 * day; until it arrives, or with no signal, its times are listed with none marked taken.
 */
function DayTime({ idBase, trip, day, value, onChange }: { idBase: string; trip: TripListRow; day: number; value: string; onChange: (next: string) => void }) {
  const { data: page } = useLoad(() => loadTrip(trip.id), getTravelErrorMessage, { keys: [trip.id] })
  const times = React.useMemo(() => {
    const read = page?.trip.id === trip.id ? page : null
    const hours = hoursOfTrip(read?.trip ?? { startDate: null }).on(day)
    const taken = read ? takenOn(day, read.activities, planTrip(read, NO_WEATHER)) : []
    return { listed: listedTimes(taken, hours), hours }
  }, [day, page, trip.id])
  return <StartTimeField id={`${idBase}-time`} value={value} times={times.listed} hours={times.hours} onChange={onChange} />
}

/** The Trip and Day selects and the Add button, or a line when there is no trip yet. */
function TripAndDay({
  idBase,
  picked,
  busy,
  none,
  onAdd,
}: {
  idBase: string
  picked: ReturnType<typeof useTripAndDay>
  busy: boolean
  /** What to say with no trip to add to. */
  none: string
  onAdd: () => void
}) {
  const dayLabel = useDayLabel()
  const { choices, trip, day, startTime, setStartTime, pickTrip, pickDay } = picked
  if (!trip) return <p className="text-sm text-muted-foreground">{none}</p>
  const today = todaysDay(trip)
  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
        <FieldLabel htmlFor={`${idBase}-trip`}>Trip</FieldLabel>
        <Select value={trip.id} onValueChange={pickTrip}>
          <SelectTrigger id={`${idBase}-trip`} className="w-full">
            {/* The list tells two trips of one name apart by their dates; the picked one keeps its name alone. */}
            <SelectValue placeholder="Pick a trip">{trip.name}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {choices.map((each) => (
              <SelectItem key={each.id} value={each.id} textValue={each.name}>
                <span className="grid min-w-0">
                  <span className="truncate">{each.name}</span>
                  <span className="text-xs text-muted-foreground">{formatTripDates(each.startDate, each.days) ?? "No dates"}</span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor={`${idBase}-day`}>Day</FieldLabel>
        <Select value={day === null ? IDEAS : String(day)} onValueChange={(next) => pickDay(next === IDEAS ? null : Number(next))}>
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
      {day === null ? null : <DayTime idBase={idBase} trip={trip} day={day} value={startTime} onChange={setStartTime} />}
      <Button type="button" className="justify-self-end" disabled={busy} onClick={onAdd}>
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

/** What the box holds. It is drawn afresh each time the box opens, so it always starts on a trip's Ideas. */
function AddBox({ trips, add, onAdded }: { trips: readonly TripListRow[]; add: AddPlace; onAdded: () => void }) {
  const navigate = useNavigate()
  const picked = useTripAndDay(trips)
  const [run, busy] = useAsyncAction(getTravelErrorMessage)
  const { trip, day, startTime } = picked

  async function addIt() {
    if (!trip) return
    let made = ""
    const ok = await run(async () => {
      made = (await add(trip.id, { day, startTime: startTime || null })).id
    })
    if (!ok) return
    rememberTrip(trip.id)
    onAdded()
    await navigate({ to: "/trips/$tripId", params: { tripId: trip.id }, search: { open: made } })
  }

  return (
    <TripAndDay
      idBase="add-to-trip"
      picked={picked}
      busy={busy}
      none="No trip to add it to yet. Make one with New trip in Trips."
      onAdd={() => void addIt()}
    />
  )
}

/**
 * Add to a trip, from a place on the Trips dashboard (Tyler, 12 Nov 2026):
 * a small box under the button with the trip, the day and a start time, upcoming
 * trips first, then Add. The place is copied to that day, or into the
 * trip's Ideas, and the trip opens on the copy. A place already on the trip
 * is skipped, and the error says where the first one is.
 */
export function AddToTrip({ trips, add }: { trips: readonly TripListRow[]; add: AddPlace }) {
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
        <AddBox trips={trips} add={add} onAdded={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  )
}

/** The same box where a row was right-clicked, from its menu's Add to a trip (Travel polish 7, part 23). */
export function AddToTripAt({
  at,
  trips,
  add,
  onClose,
}: {
  at: { x: number; y: number }
  trips: readonly TripListRow[]
  add: AddPlace
  onClose: () => void
}) {
  return (
    <Popover open onOpenChange={(open) => (open ? undefined : onClose())}>
      <PopoverAnchor asChild>
        <PointAnchor x={at.x} y={at.y} />
      </PopoverAnchor>
      <PopoverContent align="start" className={boxClassName}>
        <AddBox trips={trips} add={add} onAdded={onClose} />
      </PopoverContent>
    </Popover>
  )
}

/**
 * Add to a trip in "N selected" on Saved (Travel features 7, part 2): the same
 * trip and day, for every place ticked, in one request. The trip opens on the
 * first copy, with a line when some were skipped. With every one already
 * there nothing is added, the line says so, and Places stays.
 */
export function AddManyToTrip({
  trips,
  placeIds,
  onDone,
}: {
  trips: readonly TripListRow[]
  /** The ticked places, in the order they are listed. */
  placeIds: string[]
  /** The places are on the trip, which opens next. */
  onDone: () => void
}) {
  const navigate = useNavigate()
  const picked = useTripAndDay(trips)
  const [run, busy] = useAsyncAction(getTravelErrorMessage)
  const { trip, day, startTime } = picked

  async function addThem() {
    if (!trip) return
    let result: Awaited<ReturnType<typeof addManySavedPlaces>> | null = null
    await run(async () => {
      result = await addManySavedPlaces(trip.id, placeIds, { day, startTime: startTime || null })
    })
    const added = result as Awaited<ReturnType<typeof addManySavedPlaces>> | null
    if (!added) return
    if (added.firstId) {
      rememberTrip(trip.id)
      onDone()
      await navigate({ to: "/trips/$tripId", params: { tripId: trip.id }, search: { open: added.firstId } })
    }
    // Said once the trip is open: a change of address clears an error toast.
    const line = addedToTripLine(added, trip.name)
    if (line) showErrorToast(line)
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-2">
      <TripAndDay
        idBase="add-many-to-trip"
        picked={picked}
        busy={busy}
        none="No trip to add them to yet. Make one with New trip in Trips."
        onAdd={() => void addThem()}
      />
    </div>
  )
}
