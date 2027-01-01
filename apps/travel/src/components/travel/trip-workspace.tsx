import * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { ActivityPanel } from "@/components/travel/activity-panel"
import { CopyQuestions } from "@/components/travel/copy-question"
import { useTripWeather } from "@/components/travel/day-weather"
import { SchedulePanel } from "@/components/travel/schedule-panel"
import { markClickedOpen, TripProvider, type ShowCosts, type TripContextValue, type TripList } from "@/components/travel/trip-context"
import { TripDetailsPanel } from "@/components/travel/trip-details-panel"
import { TripPlacePanel } from "@/components/travel/trip-place-panel"
import { TripPlacesPanel } from "@/components/travel/trip-places-panel"
import { placesMayHaveChanged, useCaughtUp, type OpenTrip } from "@/components/travel/use-caught-up"
import { useTravelOffline } from "@/components/travel/use-travel-offline"
import { useTripRefresh } from "@/components/travel/use-trip-refresh"
import { RightCoverProvider } from "@/components/shared/notes/page-cover"
import { ThreePanels } from "@/components/shared/three-panels"
import type { TripPage } from "@/lib/api/travel/trips"
import { boardColumns } from "@/lib/travel/board"
import { spotsByDay } from "@/lib/travel/day-area"
import type { LandOn } from "@/lib/travel/landing"
import { TRIP_PANEL_LAYOUT_KEY, tripPlaceKey } from "@/lib/travel/panel-keys"
import { openSearch, repeatsOf, runId } from "@/lib/travel/repeat-cards"
import { readList } from "@/lib/travel/place-lists"
import { NO_LIST, type TripSearch } from "@/lib/travel/trip-search"

export const TRIP_ROUTE_ID = "/_authenticated/trips/$tripId"

const NO_IDS: string[] = []

/** What the address has open: an activity, a repeat on one of the trip's days, or a repeat on none. */
function openIdOf(page: TripPage, { open, on }: TripSearch) {
  if (!open || page.activities.some((activity) => activity.id === open)) return open
  if (!repeatsOf(page).some((repeat) => repeat.id === open)) return undefined
  const [day, slot] = (on ?? "").split("-").map(Number)
  return day >= 1 && day <= page.trip.days ? runId(open, day, slot) : open
}

/**
 * The trip page, Project's project page drawn for a trip: the trip's details
 * on the left, its days as a board in the middle, and the open activity on the
 * right (Tyler, 2 Nov 2026: "left panel trip details, middle panel schedule
 * with board view as default ... clicking on the card opens up the activity
 * details on right panel").
 *
 * The open activity is `?open=<id>`, so a reload or a pasted link keeps it,
 * and the shell's `ThreePanels` opens the first activity of the first day on
 * arrival so the right panel is never empty. An open repeat has its day beside
 * it, as `?open=<id>&on=<day>-<time>` (Travel features 9, part 11).
 */
export function TripWorkspace({
  loaded,
  search,
  onSearch,
}: {
  loaded: OpenTrip
  search: TripSearch
  onSearch: (patch: Partial<TripSearch>, options?: { history?: boolean }) => void
}) {
  const navigate = useNavigate()
  const { page, yours } = useCaughtUp(loaded)
  const listKey = readList(search.list, page.types)
  const tripId = page.trip.id
  const readOnly = useTravelOffline()
  // Loaded once here, for the board's warnings and the open card's ⋮ menu (Tyler, 4 Nov 2026).
  const spots = React.useMemo(() => spotsByDay(page.trip.days, page.activities), [page.activities, page.trip.days])
  const weather = useTripWeather(page.trip, spots)

  // The read after a change takes the trip alone. `refresh` says first that his places may have changed, so it takes both.
  const refreshTrip = useTripRefresh(TRIP_ROUTE_ID)
  const refresh = React.useCallback(() => {
    placesMayHaveChanged()
    return refreshTrip()
  }, [refreshTrip])

  const openId = openIdOf(page, search)
  // What the tabs open on: what the address said as the page loaded, then whatever is clicked open. ThreePanels
  // opens the first activity by itself after that, which never counts (Travel polish 5, part 22).
  const [landOn, setLandOn] = React.useState<LandOn>(() =>
    search.day && search.day <= page.trip.days ? { day: search.day } : openId ? { activityId: openId } : null
  )

  // What the Board had open as a list closed. Coming back to it is no click on that card, so a narrow screen stays on
  // the Board and doesn't jump to the card.
  const [quietId, setQuietId] = React.useState<string>()
  const [wasList, setWasList] = React.useState(listKey)
  if (wasList !== listKey) {
    setWasList(listKey)
    if (listKey === null) setQuietId(openId)
  }

  // A new card gets a history entry of its own, so Back steps through what was opened. With a list of places open the
  // list keeps its own, and the Board's stays as it was.
  const listOpen = listKey !== null
  const openIn = React.useCallback(
    (activityId: string, onBoard: boolean) => {
      markClickedOpen(activityId)
      setLandOn({ activityId })
      setQuietId(undefined)
      return navigate({
        to: ".",
        search: (previous: Record<string, unknown>) =>
          onBoard ? { ...previous, ...NO_LIST, on: undefined, ...openSearch(activityId) } : { ...previous, listOpen: activityId },
      })
    },
    [navigate]
  )
  const openActivity = React.useCallback((activityId: string) => openIn(activityId, !listOpen), [listOpen, openIn])
  const openOnBoard = React.useCallback((activityId: string) => void openIn(activityId, true), [openIn])

  // The Photos tab asks the left panel to show the note a picture is in, and
  // a pinned note pressed on the Trips dashboard arrives as `?note=`.
  const [noteRequest, setNoteRequest] = React.useState<TripContextValue["noteRequest"]>(() =>
    search.note ? { noteId: search.note, at: Date.now() } : null
  )
  const openTripNote = React.useCallback<TripContextValue["openTripNote"]>(
    (noteId, options) => setNoteRequest({ noteId, at: Date.now(), fresh: options?.fresh }),
    []
  )
  // Shown once: the address lets the note go, so a reload or coming back keeps the description, and the day with it.
  const arrivedWithOnce = Boolean(search.note || search.day)
  React.useEffect(() => {
    if (arrivedWithOnce) onSearch({ note: undefined, day: undefined })
  }, [arrivedWithOnce, onSearch])

  // The Budget block on the left asks the schedule in the middle to show its cards (Travel features 6, part 14).
  // Where one panel shows at a time, each press brings the schedule to the front.
  const schedule = React.useRef<ShowCosts>(null)
  const [scheduleAsked, setScheduleAsked] = React.useState(0)
  // With a list of places open the schedule isn't drawn, so it is asked once it is (Travel features 11, shared rule 7).
  const waiting = React.useRef<((schedule: ShowCosts) => void) | null>(null)
  const showCosts = React.useMemo<ShowCosts>(() => {
    const ask = (request: (schedule: ShowCosts) => void) => {
      if (schedule.current) request(schedule.current)
      else {
        waiting.current = request
        onSearch(NO_LIST, { history: true })
      }
      setScheduleAsked((was) => was + 1)
    }
    return { type: (typeId) => ask((now) => now.type(typeId)), day: (day) => ask((now) => now.day(day)) }
  }, [onSearch])
  React.useEffect(() => {
    if (!schedule.current || !waiting.current) return
    waiting.current(schedule.current)
    waiting.current = null
  }, [listOpen])

  const list = React.useMemo<TripList>(
    () => ({
      key: listKey,
      q: search.listQ ?? "",
      city: search.listCity,
      open: search.listOpen,
      show: (key, q, open) => {
        onSearch(key === null ? NO_LIST : { list: key, listQ: q || undefined, listOpen: open, ...(q || open ? { listCity: undefined } : {}) }, { history: true })
        setScheduleAsked((was) => was + 1)
      },
      change: onSearch,
    }),
    [listKey, onSearch, search.listCity, search.listOpen, search.listQ]
  )

  const typesById = React.useMemo(() => new Map(page.types.map((type) => [type.id, type])), [page.types])

  // The first activity of the first day opens on arrival; Ideas come last, then the repeats.
  const placeIds = React.useMemo(() => {
    const columns = boardColumns(page.trip.days, page.activities)
    const ideas = columns.get("ideas") ?? []
    columns.delete("ideas")
    return [...[...columns.values()].flat(), ...ideas, ...repeatsOf(page)].map((each) => each.id)
  }, [page])

  const openActivityId = listOpen ? search.listOpen : openId
  const context = React.useMemo<TripContextValue>(
    () => ({ page, yours, typesById, refresh, refreshTrip, openActivity, openOnBoard, openActivityId, list, landOn, readOnly, weather, openTripNote, noteRequest, showCosts }),
    [landOn, list, noteRequest, openActivity, openActivityId, openOnBoard, openTripNote, page, readOnly, refresh, refreshTrip, showCosts, typesById, weather, yours]
  )

  return (
    <TripProvider value={context}>
      <CopyQuestions openId={openActivityId}>
        <ThreePanels
          layoutKey={TRIP_PANEL_LAYOUT_KEY}
          // A list opens its own first place and writes nothing, so it hands over no ids. Back on the Board, the Board does.
          place={{ key: tripPlaceKey(tripId), search, ids: listOpen ? NO_IDS : placeIds, section: listOpen ? "places" : "schedule" }}
          reopenInHeader
          showMiddleFor={scheduleAsked ? String(scheduleAsked) : undefined}
          showRightFor={listOpen ? search.listOpen : openId === quietId ? undefined : openId}
          left={{ label: "Trip", showLabel: "Show the trip details", content: <TripDetailsPanel /> }}
          middle={
            listOpen
              ? { label: "Places", content: <TripPlacesPanel key={listKey} /> }
              : { label: "Schedule", content: <SchedulePanel search={search} onSearch={onSearch} costsRef={schedule} /> }
          }
          right={{
            label: listOpen ? "Place" : "Activity",
            showLabel: listOpen ? "Show the place" : "Show the activity",
            content: (
              // The trip's cover carries on here from the left, under an activity with no picture of its own.
              <RightCoverProvider value={page.trip.coverUrl}>
                {listOpen ? <TripPlacePanel /> : <ActivityPanel key={openId ?? "none"} activityId={openId} />}
              </RightCoverProvider>
            ),
          }}
        />
      </CopyQuestions>
    </TripProvider>
  )
}
