import * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { ActivityPanel } from "@/components/travel/activity-panel"
import { useTripWeather } from "@/components/travel/day-weather"
import { SchedulePanel } from "@/components/travel/schedule-panel"
import { markClickedOpen, TripProvider, type ShowCosts, type TripContextValue } from "@/components/travel/trip-context"
import { TripDetailsPanel } from "@/components/travel/trip-details-panel"
import { useCaughtUp } from "@/components/travel/use-caught-up"
import { useTravelOffline } from "@/components/travel/use-travel-offline"
import { useTripRefresh } from "@/components/travel/use-trip-refresh"
import { ThreePanels } from "@/components/shared/three-panels"
import type { TripPage } from "@/lib/api/travel/trips"
import { boardColumns } from "@/lib/travel/board"
import { spotsByDay } from "@/lib/travel/day-area"
import type { LandOn } from "@/lib/travel/landing"
import { TRIP_PANEL_LAYOUT_KEY, tripPlaceKey } from "@/lib/travel/panel-keys"
import { openSearch, repeatsOf, runId } from "@/lib/travel/repeat-cards"
import type { TripSearch } from "@/lib/travel/trip-search"

export const TRIP_ROUTE_ID = "/_authenticated/trips/$tripId"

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
  page: loaded,
  search,
  onSearch,
}: {
  page: TripPage
  search: TripSearch
  onSearch: (patch: Partial<TripSearch>, options?: { history?: boolean }) => void
}) {
  const navigate = useNavigate()
  const page = useCaughtUp(loaded)
  const tripId = page.trip.id
  const readOnly = useTravelOffline()
  // Loaded once here, for the board's warnings and the open card's ⋮ menu (Tyler, 4 Nov 2026).
  const spots = React.useMemo(() => spotsByDay(page.trip.days, page.activities), [page.activities, page.trip.days])
  const weather = useTripWeather(page.trip, spots)

  const refresh = useTripRefresh(TRIP_ROUTE_ID)

  const openId = openIdOf(page, search)
  // What the tabs open on: what the address said as the page loaded, then whatever is clicked open. ThreePanels
  // opens the first activity by itself after that, which never counts (Travel polish 5, part 22).
  const [landOn, setLandOn] = React.useState<LandOn>(() =>
    search.day && search.day <= page.trip.days ? { day: search.day } : openId ? { activityId: openId } : null
  )

  // A new card gets a history entry of its own, so Back steps through what was opened.
  const openActivity = React.useCallback(
    (activityId: string) => {
      markClickedOpen(activityId)
      setLandOn({ activityId })
      return navigate({
        to: ".",
        search: (previous: Record<string, unknown>) => ({ ...previous, on: undefined, ...openSearch(activityId) }),
      })
    },
    [navigate]
  )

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
  const showCosts = React.useMemo<ShowCosts>(
    () => ({
      type: (typeId) => {
        schedule.current?.type(typeId)
        setScheduleAsked((was) => was + 1)
      },
      day: (day) => {
        schedule.current?.day(day)
        setScheduleAsked((was) => was + 1)
      },
    }),
    []
  )

  const typesById = React.useMemo(() => new Map(page.types.map((type) => [type.id, type])), [page.types])

  // The first activity of the first day opens on arrival; Ideas come last, then the repeats.
  const placeIds = React.useMemo(() => {
    const columns = boardColumns(page.trip.days, page.activities)
    const ideas = columns.get("ideas") ?? []
    columns.delete("ideas")
    return [...[...columns.values()].flat(), ...ideas, ...repeatsOf(page)].map((each) => each.id)
  }, [page])

  const context = React.useMemo<TripContextValue>(
    () => ({ page, typesById, refresh, openActivity, openActivityId: openId, landOn, readOnly, weather, openTripNote, noteRequest, showCosts }),
    [landOn, noteRequest, openActivity, openId, openTripNote, page, readOnly, refresh, showCosts, typesById, weather]
  )

  return (
    <TripProvider value={context}>
      <ThreePanels
        layoutKey={TRIP_PANEL_LAYOUT_KEY}
        place={{ key: tripPlaceKey(tripId), search, ids: placeIds }}
        reopenInHeader
        showMiddleFor={scheduleAsked ? String(scheduleAsked) : undefined}
        showRightFor={openId}
        left={{ label: "Trip", showLabel: "Show the trip details", content: <TripDetailsPanel /> }}
        middle={{ label: "Schedule", content: <SchedulePanel search={search} onSearch={onSearch} costsRef={schedule} /> }}
        right={{
          label: "Activity",
          showLabel: "Show the activity",
          content: <ActivityPanel key={openId ?? "none"} activityId={openId} />,
        }}
      />
    </TripProvider>
  )
}
