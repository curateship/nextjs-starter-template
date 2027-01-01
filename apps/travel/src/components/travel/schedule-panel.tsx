import * as React from "react"
import { Link } from "@tanstack/react-router"
import {
  ArrowLeftIcon,
  ArrowLeftRightIcon,
  BookmarkIcon,
  BookmarkPlusIcon,
  CalendarDaysIcon,
  CheckIcon,
  CircleCheckIcon,
  FlagIcon,
  LightbulbIcon,
  LightbulbOffIcon,
  ListChecksIcon,
  RepeatIcon,
  ShapesIcon,
  Trash2Icon,
} from "lucide-react"

import { SectionTabs } from "@/components/travel/section-tabs"
import { SuggestTime, type SuggestAt } from "@/components/travel/suggest-time"
import { useSelectedDays } from "@/components/travel/use-selected-days"
import { BinDropdown } from "@/components/travel/bin-dropdown"
import { useBoardActions } from "@/components/travel/board-actions"
import { BoardCorner } from "@/components/travel/board-corner"
import { CalendarLinkDropdown } from "@/components/travel/calendar-link"
import { PasteBooking } from "@/components/travel/paste-booking"
import { PasteLinks } from "@/components/travel/paste-links"
import { NoMatchLine } from "@/components/travel/no-match-line"
import { RouteTime } from "@/components/travel/route-time"
import { SearchedPlaces } from "@/components/travel/searched-places"
import { TripDayView } from "@/components/travel/trip-day-view"
import { TripMapView, type MapPick } from "@/components/travel/trip-map-view"
import { TripPhotosView } from "@/components/travel/trip-photos-view"
import { SuggestIdeas } from "@/components/travel/suggest-ideas"
import { DayBoard } from "@/components/travel/day-board"
import { DayFinder } from "@/components/travel/day-finder"
import { JoinQuestion } from "@/components/travel/join-question"
import { JumpToDay } from "@/components/travel/jump-to-day"
import { HiddenLine } from "@/components/travel/hidden-line"
import { useBoardLayout } from "@/components/travel/use-board-layout"
import { useNewActivity } from "@/components/travel/new-activity"
import { AddMenu, ScheduleMenu } from "@/components/travel/schedule-menus"
import { TripCalendarView } from "@/components/travel/trip-calendar-view"
import { useTrip, type ShowCosts } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { wantsDraftOnArrival } from "@/components/travel/draft-on-arrival"
import { NoSignalLine } from "@/components/travel/no-signal-line"
import { HeaderSearch } from "@/components/travel/header-search"
import { DraftPlan } from "@/components/travel/draft-plan"
import { TripFilter } from "@/components/travel/trip-filter"
import { TripListView } from "@/components/travel/trip-list-view"
import { useDayLabel } from "@/components/travel/use-day-label"
import { useDayPlan } from "@/components/travel/use-day-plan"
import { useKeepTodaysRain } from "@/components/travel/use-keep-todays-rain"
import { StepArrow } from "@/components/travel/step-arrow"
import { DashboardCardHeader } from "@/components/shared/dashboard-card-header"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { SelectedMenu, SelectedMenuRow, SelectedMenuSeparator } from "@/components/shared/mass-select"
import { BulkPickRows } from "@/components/shared/three-panel/records-list"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { SavedViewsControls, SaveViewDialog, type SavedViewsScreen } from "@/components/shared/saved-views"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { useBrowserChoice } from "@/lib/travel/browser-choice"
import { readHiddenParts } from "@/lib/travel/card-parts"
import { partNow } from "@/lib/travel/day-parts"
import { COMPACT_CARDS_KEY, HIDDEN_CARD_PARTS_KEY, SLIM_REPEATS_KEY, TRIP_VIEW_KEY } from "@/lib/travel/panel-keys"
import {
  daysDescribed,
  daysPicked,
  filterActivities,
  filterCount,
  listsDays,
  NO_FILTERS,
  OTHER_TYPES,
  pickedIn,
  readTripFilters,
  TRIP_VIEWS,
  type TripSearch,
  type TripView,
} from "@/lib/travel/trip-search"
import type { Activity } from "@/lib/api/travel/trips"
import { canJoin } from "@/lib/travel/join-cards"
import { eachRepeat, foundRepeats, nearestRuns } from "@/lib/travel/repeat-cards"
import { offSince } from "@/lib/travel/repeat-off"
import { listOf } from "@/lib/travel/repeat-words"
import { daysShowing, weekAway } from "@/lib/travel/trip-days"
import { ALL_PLACES } from "@/lib/travel/trip-places"
import {
  ALL_TRIPS_VIEW_SCREEN,
  describeTripView,
  keptTripFilters,
  savedTypeName,
  tripViewScreen,
  viewTimes,
} from "@/lib/travel/trip-views"
import { dayHasPassed, todaysDay } from "@/lib/travel/dates"
import { dayOfColumn } from "@/lib/travel/board"
import { dayInView, landingColumn, type DayJump, type LandOn } from "@/lib/travel/landing"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { tickedRowRef } from "@/lib/travel/ticked-row"
import { usePhone } from "@/lib/travel/use-phone"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const ON_OFF = ["on", "off"] as const
/** How long the Board takes to glide a week, so a second click counts from where the first one sent it. */
const STILL_MOVING_MS = 1000

/** The row of a list of days that is today: the list opens with it in the middle (Travel polish 7, part 6). */
const showToday = tickedRowRef('[data-slot="scroll-area-viewport"]')

/**
 * The trip's middle panel: the schedule as Board, List, Calendar, Day, Map or Photos, Board
 * first (Tyler, 2 Nov 2026: "board view as default"). The header holds, in
 * the UI standard's order: the "N selected" button while cards are ticked,
 * Mass select, the search, Show or hide Ideas, Filter (by type, task part
 * 17), Views, then "+ Add" (New activity, Paste a booking, Add to calendar).
 * The ⋮ after the tabs holds the bin. Compact cards and the fold buttons float
 * at the board's bottom right.
 */
export function SchedulePanel({
  search: asked,
  onSearch,
  costsRef,
}: {
  search: TripSearch
  /** Filled in with how to show what a Budget line adds up (Travel features 6, part 14). */
  costsRef?: React.Ref<ShowCosts>
  onSearch: (patch: Partial<TripSearch>, options?: { history?: boolean }) => void
}) {
  const dayLabel = useDayLabel()
  const { page, repeats, refresh, list, openActivity, landOn, readOnly, weather } = useTrip()
  useKeepTodaysRain()
  const { trip } = page
  // A trip with no dates has no weekdays, so a view that keeps some leaves its days alone.
  const search = React.useMemo(() => (trip.startDate ? asked : { ...asked, weekdays: undefined }), [asked, trip.startDate])
  // The trip's day that is today, which every list of days marks (Travel polish 4, part 5).
  const today = todaysDay(trip)
  const layout = useBoardLayout(trip.id, trip.days, today, landOn ?? null)
  const listsTimes = Array.from({ length: trip.days }, (_, index) => index + 1).some((day) => layout.showsTimes(day))
  const newActivity = useNewActivity(showLanded)
  // A trip just made with "Fill it with a first plan" opens on its drafted plan (Travel features part 7).
  const [windowOpen, setWindowOpen] = React.useState<"bin" | "paste" | "links" | "draft" | "gaps" | "ideas" | "calendar" | null>(
    () => (wantsDraftOnArrival(trip.id) ? "draft" : null)
  )
  const actions = useBoardActions()
  // Fill this day, from a day's menu (More Travel features part 6), and Suggest something, from a time's.
  const filling = useOnePer<number>(String)
  const suggesting = useOnePer<SuggestAt>(({ day, startTime }) => `${day} ${startTime}`)
  // The tab is in the address; with none there, the one this browser used last.
  const [rememberedView, rememberView] = useRememberedChoice<TripView>(TRIP_VIEW_KEY, "board", TRIP_VIEWS)
  const view: TripView = search.view ?? rememberedView
  const viewNow = React.useRef(view)
  React.useEffect(() => {
    viewNow.current = view
  }, [view])
  const [compact, setCompact] = useRememberedChoice(COMPACT_CARDS_KEY, "off", ON_OFF)
  const hiddenParts = readHiddenParts(useBrowserChoice(HIDDEN_CARD_PARTS_KEY))
  const phone = usePhone()
  const lastStep = React.useRef({ day: 1, at: 0 })
  const [slimRepeats, setSlimRepeats] = useRememberedChoice(SLIM_REPEATS_KEY, "on", ON_OFF)
  const [selecting, setSelecting] = React.useState(false)
  const [selected, setSelected] = React.useState<ReadonlySet<string>>(new Set())
  const [savingView, setSavingView] = React.useState(false)
  // The Map tab's day, or Ideas, held here so it is still picked after a look at another tab (Travel polish 3, part 19).
  const [mapPick, setMapPick] = React.useState<{ tripId: string; day: MapPick }>({ tripId: trip.id, day: null })
  const mapGone = mapPick.tripId !== trip.id || (typeof mapPick.day === "number" && mapPick.day > trip.days)
  const mapDay = mapGone ? null : mapPick.day
  // The day picked on the Day tab last, and what had been clicked open by then: whichever came later wins.
  const [dayPick, setDayPick] = React.useState<{ tripId: string; day: number; landOn: LandOn | undefined } | null>(null)
  // The Day tab's day, worked out as the tab opens and held while it shows, so only its own picker and arrows change
  // it, never Delete opening the next card (Travel polish 7, part 5). With no pick later than it, the tab opens on the
  // day of what was clicked open or of Open day plan (`landing.ts`), otherwise on today, or Day 1.
  const [dayShown, setDayShown] = React.useState<{ tripId: string; day: number } | null>(null)
  if (view !== "day" && dayShown) setDayShown(null)
  if (view === "day" && dayShown?.tripId !== trip.id) {
    const landing = landingColumn(landOn, page.activities, trip.days, today)
    const kept = dayPick?.tripId === trip.id && dayPick.landOn === landOn
    setDayShown({ tripId: trip.id, day: kept ? dayPick.day : (landing && dayOfColumn(landing)) || (today ?? 1) })
  }
  const pickedDay = dayShown && dayShown.day <= trip.days ? dayShown.day : (today ?? 1)
  // "+ Add" opens New activity on what the Day or Map tab shows, otherwise on today (Travel polish 6, part 2).
  const addDay =
    view === "day" ? pickedDay : view === "map" && mapDay !== null ? (mapDay === "ideas" ? null : mapDay) : (today ?? 1)
  // The day Jump to a day asked the List, the Calendar or Photos for; the Board has its own, in its layout.
  const [dayJump, setDayJump] = React.useState<DayJump>(null)
  // A search finds a day by its description too, and shows all that is on it (Travel features 9, part 107).
  const described = React.useMemo(() => daysDescribed(trip.dayInfo.slice(0, trip.days), search), [search, trip.dayInfo, trip.days])
  const shown = React.useMemo(() => filterActivities(page.activities, search, page.types, described), [described, page.activities, page.types, search])
  // Repeats go through the same filters. A search on the Board or the List shows each on one day (part 32).
  const searchedDays = Boolean(search.q) && listsDays(view)
  const shownRepeats = React.useMemo(() => {
    if (search.repeats) return []
    const found = filterActivities(repeats.cards, search, page.types)
    const near = searchedDays ? nearestRuns(found, today ?? 1) : found
    const there = new Set(near.map((card) => card.id))
    return [...near, ...filterActivities(repeats.cards, search, page.types, described).filter((card) => described.has(card.day!) && !there.has(card.id))]
  }, [described, page.types, repeats, search, searchedDays, today])
  // So many times a week, waiting in Ideas while they are on (part 117). They go through the same filters.
  const weekly = React.useMemo(
    () =>
      search.repeats
        ? []
        : filterActivities(eachRepeat(page), search, page.types).filter(({ repeat }) => repeat.rule.kind === "weekly" && offSince(repeat.offDays) === null),
    [page, search]
  )
  const foundDays = React.useMemo(() => {
    const named = new Set(filterActivities([...page.activities, ...repeats.cards], search, page.types).map((card) => card.day))
    return new Set([...described].filter((day) => !named.has(day)))
  }, [described, page.activities, page.types, repeats, search])
  const filtering = filterCount(search) > 0 || Boolean(search.q)
  const nothingMatches =
    filtering && shown.length === 0 && shownRepeats.length === 0 && foundDays.size === 0 && page.activities.length + repeats.cards.length > 0
  const showAll = () => onSearch({ q: undefined, ...NO_FILTERS })
  // The header's own line has Clear filters when nothing matches at all.
  const onShowAll = nothingMatches ? undefined : showAll
  // Empty days (Travel features 8, part 8) is the Board's and the List's; the other tabs never leave a day out.
  const hideEmpty = search.empty === "hide" && listsDays(view)
  // So is Hide past days in the ⋮ (Tyler, 27 Dec 2026: "give me an ability to hide days that have passed").
  const hidePast = layout.pastHidden && listsDays(view)
  // So are Free time and Weekday, which keep some days whatever is on them (Travel features 9, parts 141 and 142).
  const plan = useDayPlan()
  const pickedDays = React.useMemo(
    () => (listsDays(view) ? daysPicked(search, trip, today, plan.freeMinutes) : null),
    [plan, search, today, trip, view]
  )
  const onDays = { hidePast, today, foundDays, picked: pickedDays }
  const listed = daysShowing(trip.days, [], { ...onDays, hideEmpty: false })
  const daysWithSomething = daysShowing(trip.days, [...shown, ...foundRepeats(shownRepeats)], { ...onDays, picked: null, hideEmpty: true })
  const showing = hideEmpty ? listed.filter((day) => daysWithSomething.includes(day)) : listed
  const pastDays = hidePast && today !== null ? today - 1 : 0
  const everyDay = Array.from({ length: trip.days }, (_, index) => index + 1)
  const leftOutDays = trip.days - pastDays - listed.length
  const emptyDays = listed.length - showing.length
  // A card on a hidden day can't be ticked, or Delete would take one nobody sees.
  const inReach = pastDays || pickedDays ? shown.filter(({ day }) => day === null || (day > pastDays && (pickedDays?.has(day) ?? true))) : shown
  const selectedIds = [...selected].filter((id) => inReach.some((activity) => activity.id === id))
  const ticked = shown.filter((activity) => selectedIds.includes(activity.id))
  const tickedDays = useSelectedDays(showing)
  const selectedCount = selectedIds.length + tickedDays.days.length
  // Swap times is for two cards, a stay being neither (Travel features 9, part 57). Two with no time have none to swap.
  const [one, other] = ticked.length === 2 && !ticked.some((card) => card.nights) && ticked.some((card) => card.startTime) ? ticked : []
  // The ticked copies being made into one repeat (part 109).
  const [joining, setJoining] = React.useState<Activity[] | null>(null)
  const everyTicked = (is: (activity: Activity) => boolean) =>
    selectedIds.length > 0 && shown.every((activity) => !selectedIds.includes(activity.id) || is(activity))
  const allDone = everyTicked((activity) => activity.done)
  const allMust = everyTicked((activity) => activity.mustDo)

  // The view last opened is remembered per trip, so one opened on Tokyo doesn't open by itself on Paris.
  const here = React.useMemo<SavedViewsScreen>(
    () => ({
      screen: tripViewScreen(trip.id),
      // A type goes by its name now. A view not saved yet has no names of its own.
      describe: (filters, names) => describeTripView(filters, { ...names, ...Object.fromEntries(page.types.map((type) => [type.id, type.name])) }),
      kept: keptTripFilters,
      describeError: getTravelErrorMessage,
    }),
    [page.types, trip.id]
  )
  // A new view is kept for every trip (Travel features 6, part 10).
  const everyTrip = React.useMemo<SavedViewsScreen>(() => ({ ...here, screen: ALL_TRIPS_VIEW_SCREEN }), [here])
  const viewFilters = keptTripFilters({ ...asked } as Record<string, string>)

  function pickView(next: TripView) {
    rememberView(next)
    onSearch({ view: next })
    // Mass select belongs to one tab's cards, the Board's or the List's; changing tab turns it off.
    stopSelecting()
    if (next !== "board") layout.forgetJump()
  }

  // A Budget line (Travel features 6, part 14). A type shows the cards with a cost its amount adds up, so any
  // other filter goes; List stays List, since it filters the same. A day is a place on the Board.
  React.useImperativeHandle(costsRef, () => ({
    type: (typeId) => {
      const own = page.types.find((type) => type.id === typeId)
      const next = view === "list" ? "list" : "board"
      rememberView(next)
      stopSelecting()
      onSearch({
        ...NO_FILTERS,
        q: undefined,
        type: own && own.builtin !== "other" ? own.id : OTHER_TYPES,
        cost: "yes",
        view: next,
      })
    },
    day: (day) => {
      if (view !== "board") pickView("board")
      goToDay(day, "board")
    },
  }))

  /** Turns off what hides a day from the Board and the List, which is there to go to once that filter is off. */
  function showDay(day: number) {
    const picked = daysPicked(search, trip, today, plan.freeMinutes)
    if (picked && !picked.has(day)) onSearch({ free: undefined, weekdays: undefined })
    else if (search.empty && !daysWithSomething.includes(day)) onSearch({ empty: undefined })
  }

  /** Goes to a day on a tab, the one that shows unless told. */
  function goToDay(day: number, on: TripView = view) {
    if (listsDays(on)) showDay(day)
    if (on === "board") layout.jumpTo(day)
    else setDayJump({ day })
  }

  /** Reloads the trip after cards landed in Ideas, and brings the column back if it was hidden (Travel polish 5, part 5). */
  async function showInIdeas() {
    layout.unhide(null)
    await refresh()
  }

  /** Hides or shows the days that have passed, and stays on today, which moves as the days before it come and go. */
  function hidePastDays(hidden: boolean) {
    layout.setPastHidden(hidden)
    if (today === null) return
    if (view === "board") layout.jumpTo(today, { atOnce: true })
    else setDayJump({ day: today })
  }

  /**
   * Shows where one activity went, just made or put back (Travel polish 7, parts 1 and 2). Ideas or a past day comes
   * back if it was hidden, and the Board moves to the column unless it is already in view. Only the Board moves: another tab
   * stays where it is, and the Board opens on that activity when it is next picked. The tab is the one showing when
   * the save lands, since reading a Maps link takes seconds.
   */
  function showLanded(day: number | null, ownColumn = false) {
    layout.unhide(day)
    if (day !== null && pickedDays && !pickedDays.has(day)) onSearch({ free: undefined, weekdays: undefined })
    if (!ownColumn && viewNow.current === "board") layout.jumpTo(day, { onlyIfCut: true })
  }

  /** Moves the Board seven days, from the day it was last sent to when that was only just now. */
  function stepWeek(by: -1 | 1) {
    const { day, at } = lastStep.current
    const from = Date.now() - at < STILL_MOVING_MS ? day : (dayInView(trip.startDate) ?? 1)
    const to = weekAway(showing, from, by)
    if (to === undefined) return
    lastStep.current = { day: to, at: Date.now() }
    layout.jumpTo(to, { asItIs: true })
  }

  function toggleSelected(id: string) {
    setSelected((was) => {
      const next = new Set(was)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  /** Moves every ticked card to a day, or to Ideas. */
  function changeTicked(close: () => void, change: Parameters<typeof actions.changeMany>[1]) {
    close()
    void actions.changeMany(selectedIds, change).then((ok) => (ok ? setSelected(new Set()) : undefined))
  }
  function moveSelected(close: () => void, day: number | null) {
    close()
    void actions.moveMany(selectedIds, day).then((ok) => (ok ? setSelected(new Set()) : undefined))
  }

  function stopSelecting() {
    setSelecting(false)
    setSelected(new Set())
    tickedDays.clear()
  }

  /**
   * Mass select on or off, from the ⋮ or a card's right-click. Turned on from
   * a card, that card starts ticked, as on Project's lists; from the ⋮,
   * nothing is.
   */
  function toggleMassSelect(tickId?: string) {
    if (selecting) {
      stopSelecting()
      return
    }
    setSelecting(true)
    tickedDays.clear()
    setSelected(tickId ? new Set([tickId]) : new Set())
  }

  return (
    <>
      {/* On a phone the buttons take a second line when they don't fit beside the arrow and the view's name. */}
      <DashboardCardHeader className="@container max-sm:flex-wrap">
        {/* Back to Trips lives here, not on the left, so it stays with the left panel shut (Tyler, 19 Dec 2026:
            "move the arrow icon to the middle tab"). */}
        <PanelReopenButton side="left" label="Show the trip details" />
        <Tooltip>
          <TooltipTrigger asChild>
            <Button asChild variant="ghost" size="icon" className="-ml-1 shrink-0 rounded-lg">
              <Link to="/trips" aria-label="Back to trips">
                <ArrowLeftIcon className="size-4" />
              </Link>
            </Button>
          </TooltipTrigger>
          <TooltipContent>Back to trips</TooltipContent>
        </Tooltip>
        {/* A dropdown when the header is narrow, as the Trips dashboard's sections, so Map and Photos
            stay in reach on a phone (Travel polish part 12). */}
        <SectionTabs
          label="Which view"
          value={view}
          onValueChange={(value) => pickView(value as TripView)}
          tabs={[
            { value: "board", label: "Board" },
            { value: "list", label: "List" },
            { value: "calendar", label: "Calendar" },
            { value: "day", label: "Day" },
            { value: "map", label: "Map" },
            { value: "photos", label: "Photos" },
          ]}
        />
        {/* Every button but "+ Add" has the outline look, a white fill and a light grey line of its own,
            as on the shell's CRM header (the Admin 3 panel design). Every button has the search box's
            10px corners, and one showing only its icon is a 32px square (Tyler, 16 Nov 2026: "also
            need to fix the ui here too"). An icon button is told by its aria-label: "1 selected" is bare
            text beside an arrow, which :has() can't see, and was squeezed into the square too. Views' square has no room
            for how many there are. */}
        <div
          className={cn(
            "flex shrink-0 items-center gap-1.5 [&_button:not(.absolute)]:rounded-lg [&_button[aria-label]:not(.absolute):not(:has(>:not(svg)))]:w-8 [&_button[aria-label]:not(.absolute):not(:has(>:not(svg)))]:px-0 @max-3xl:[&_button[aria-label=Filter]]:w-8 @max-3xl:[&_button[aria-label=Filter]]:px-0 @max-4xl:[&_button:has(>.lucide-bookmark)]:w-8 @max-4xl:[&_button:has(>.lucide-bookmark)]:px-0 @max-4xl:[&_button:has(>.lucide-bookmark)>.text-muted-foreground]:hidden [&_[data-variant=ghost]]:border [&_[data-variant=ghost]]:bg-background [&_[data-variant=ghost]:hover]:bg-muted [&_[data-variant=ghost]]:border-zinc-200/60 [&_[data-variant=outline]]:border-zinc-200/60 [&_input]:border-zinc-200/60 dark:[&_[data-variant=ghost]]:border-zinc-700/60 dark:[&_[data-variant=outline]]:border-zinc-700/60 dark:[&_input]:border-zinc-700/60",
            // "N selected" makes the row wider than a phone, so the buttons then fill the first line too.
            selectedCount && "max-sm:contents"
          )}
        >
          {selectedCount && !readOnly ? (
            <SelectedMenu
              count={selectedCount}
              busy={actions.busy || tickedDays.busy}
              onClear={() => {
                setSelected(new Set())
                tickedDays.clear()
              }}
              main={(menu) => (
                <>
                  {selectedIds.length ? (
                    <>
                      {/* The most common change first (UI standard, mass select; More Travel features part 12). It reads
                          Mark not done when every ticked card is already done. */}
                      <SelectedMenuRow onClick={() => changeTicked(menu.close, { done: !allDone })}>
                        <CircleCheckIcon className="size-4" />
                        {allDone ? "Mark not done" : "Mark done"}
                      </SelectedMenuRow>
                      <SelectedMenuRow onClick={() => changeTicked(menu.close, { mustDo: !allMust })}>
                        <FlagIcon className="size-4" />
                        Must do
                        {allMust ? <CheckIcon className="ml-auto size-4" aria-label="Ticked" /> : null}
                      </SelectedMenuRow>
                      <SelectedMenuRow page="move" onClick={() => menu.step("move")}>
                        <CalendarDaysIcon className="size-4" />
                        Move to day
                      </SelectedMenuRow>
                      <SelectedMenuRow page="type" onClick={() => menu.step("type")}>
                        <ShapesIcon className="size-4" />
                        Change type
                      </SelectedMenuRow>
                      {one && other ? (
                        <SelectedMenuRow
                          onClick={() => {
                            menu.close()
                            const locked = [one, other].find((card) => card.locked && card.startTime)
                            if (locked) showErrorToast(`${locked.title} has a locked time. Unlock it to swap.`)
                            else {
                              void actions
                                .setTimes(new Map([[one.id, other.startTime], [other.id, one.startTime]]))
                                .then((ok) => (ok ? setSelected(new Set()) : undefined))
                            }
                          }}
                        >
                          <ArrowLeftRightIcon className="size-4" />
                          Swap times
                        </SelectedMenuRow>
                      ) : null}
                      {canJoin(ticked) ? (
                        <SelectedMenuRow
                          onClick={() => {
                            menu.close()
                            setJoining(ticked)
                          }}
                        >
                          <RepeatIcon className="size-4" />
                          Make one repeat
                        </SelectedMenuRow>
                      ) : null}
                      <SelectedMenuRow
                        onClick={() => {
                          menu.close()
                          void actions.savePlaces(selectedIds).then((ok) => (ok ? setSelected(new Set()) : undefined))
                        }}
                      >
                        <BookmarkPlusIcon className="size-4" />
                        Save to Places
                      </SelectedMenuRow>
                      <SelectedMenuSeparator />
                      <SelectedMenuRow
                        className="text-destructive"
                        onClick={() => {
                          menu.close()
                          void actions.remove(selectedIds).then((ok) => (ok ? setSelected(new Set()) : undefined))
                        }}
                      >
                        <Trash2Icon className="size-4" />
                        Delete
                      </SelectedMenuRow>
                    </>
                  ) : null}
                  {selectedIds.length && tickedDays.days.length ? <SelectedMenuSeparator /> : null}
                  {tickedDays.rows(menu)}
                </>
              )}
              pages={{
                ...tickedDays.pages(goToDay),
                type: {
                  title: "Change type",
                  content: (menu) => (
                    <BulkPickRows
                      menu={menu}
                      rows={[null, ...page.types].map((type) => ({
                        key: type?.id ?? "none",
                        value: type?.id ?? null,
                        label: (
                          <>
                            <ActivityTypeIcon type={type} />
                            <span className="truncate">{type?.name ?? "None"}</span>
                          </>
                        ),
                      }))}
                      onPick={(typeId) => changeTicked(menu.close, { typeId })}
                    />
                  ),
                },
                move: {
                  title: "Move to day",
                  content: (menu) => (
                    <DayFinder first="Ideas" days={everyDay} startDate={trip.startDate} onPick={(day) => moveSelected(menu.close, day)}>
                      {(day) => (
                        <SelectedMenuRow onClick={() => moveSelected(menu.close, day)}>
                          <span ref={day !== null && day === today ? showToday : undefined}>
                            {day === null ? "Ideas" : dayLabel(day, trip.startDate, today)}
                          </span>
                        </SelectedMenuRow>
                      )}
                    </DayFinder>
                  ),
                },
              }}
            />
          ) : null}
          {/* Search and Select sit in the header itself, not in the ⋮ (Tyler, 16 Nov 2026: "move the mass
              select and search outside"). Select is the Board's and the List's. */}
          <HeaderSearch
            name="activity-search"
            label="Search activities"
            placeholder="Search activities"
            value={search.q ?? ""}
            onChange={(q) => onSearch({ q: q || undefined })}
          />
          {!readOnly && (view === "board" || view === "list") ? (
            <DashboardToolbarButton
              type="button"
              variant="outline"
              aria-pressed={selecting}
              aria-label={selecting ? "Hide select" : "Mass select"}
              className={cn("@max-4xl:w-8 @max-4xl:px-0", selecting && "bg-muted")}
              onClick={() => toggleMassSelect()}
            >
              <ListChecksIcon className="size-4" />
              <span className="@max-4xl:sr-only">Select</span>
            </DashboardToolbarButton>
          ) : null}
          {/* Shows or hides the Ideas column, between the search and Filter
              (Tyler, 3 Nov 2026: "move the idea icon here"). Lit while Ideas shows. */}
          {view === "board" ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <DashboardToolbarButton
                  type="button"
                  variant="ghost"
                  aria-pressed={!layout.ideasHidden}
                  aria-label={layout.ideasHidden ? "Show the Ideas column" : "Hide the Ideas column"}
                  onClick={() => layout.setIdeasHidden(!layout.ideasHidden)}
                >
                  {layout.ideasHidden ? <LightbulbOffIcon className="size-4" /> : <LightbulbIcon className="size-4" />}
                </DashboardToolbarButton>
              </TooltipTrigger>
              <TooltipContent>{layout.ideasHidden ? "Show Ideas" : "Hide Ideas"}</TooltipContent>
            </Tooltip>
          ) : null}
          {view === "board" || view === "list" || view === "photos" || (view === "calendar" && trip.startDate) ? (
            <>
              {/* On a phone they are beside the day's name, where there is room (Travel features 9, part 94). */}
              {view === "board" && !phone ? <StepArrow by={-1} unit="week" onStep={stepWeek} /> : null}
              <JumpToDay
                // A day Free time or Weekday hides is still there to go to, which turns them off.
                days={hideEmpty ? daysWithSomething : daysShowing(trip.days, [], { ...onDays, picked: null, hideEmpty })}
                startDate={trip.startDate}
                today={today}
                onJump={goToDay}
              />
              {view === "board" && !phone ? <StepArrow by={1} unit="week" onStep={stepWeek} /> : null}
            </>
          ) : null}
          <TripFilter
            search={search}
            view={view}
            onSearch={onSearch}
            onSave={() => {
              const any = Object.keys(viewFilters).length > 0
              if (any) setSavingView(true)
              else showErrorToast("Search or pick a filter first, then save it as a view.")
              return any
            }}
          />
          <SavedViewsControls
            here={here}
            views={page.views}
            filters={viewFilters}
            saveButton={false}
            buttonVariant="ghost"
            onOpen={(saved) => {
              // Every filter the view holds, and none it doesn't, so it opens exactly as it was saved.
              const kept = readTripFilters(saved.filters)
              const known = new Set([OTHER_TYPES, ...page.types.map((type) => type.id)])
              const types = pickedIn(kept.type)
              const gone = types.filter((id) => !known.has(id))
              if (gone.length) {
                const names = listOf(gone.map((id) => savedTypeName(saved.names, id) ?? "A type"))
                showErrorToast(`${names} ${gone.length === 1 ? "was" : "were"} removed, so the view opens without ${gone.length === 1 ? "it" : "them"}.`)
              }
              onSearch({ ...NO_FILTERS, q: undefined, ...kept, type: types.filter((id) => known.has(id)).join() || undefined })
              // One saved before views kept the times leaves them as they are (Travel features 9, part 144).
              const times = viewTimes(saved.filters)
              if (times) layout.setTimesHidden(times === "hidden")
            }}
          />
          {readOnly ? null : <AddMenu
            newActivity={newActivity}
            startDay={addDay}
            onLinks={() => setWindowOpen("links")}
            onSaved={() => list?.show(ALL_PLACES)}
            onDraft={() => setWindowOpen("draft")}
            onGaps={() => setWindowOpen("gaps")}
            onIdeas={() => setWindowOpen("ideas")}
            onPaste={() => setWindowOpen("paste")}
            onCalendar={() => setWindowOpen("calendar")}
          />}
          {/* The ⋮ sits after "+ Add", the last thing in the header, as Project's does (Tyler, 6 Nov 2026,
              pointing past "+ Add": "The 3 dots icon is supposed to be here"). */}
          <ScheduleMenu
            binCount={page.binCount}
            // With no signal nothing comes back from the bin, but what this browser shows can still change.
            onBin={readOnly ? undefined : () => setWindowOpen("bin")}
            timesHidden={layout.timesHidden}
            // The Board's and the List's, and it works with no signal, since it only changes what this browser shows.
            onTimesHidden={listsDays(view) ? layout.setTimesHidden : undefined}
            pastHidden={layout.pastHidden}
            pastDays={pastDays}
            // A trip with no dates calls its days by their number alone.
            dated={trip.startDate !== null}
            // Once the trip is over every day has passed, so there is nothing left to hide them for.
            onPastHidden={listsDays(view) && trip.startDate && !dayHasPassed(trip, trip.days) ? hidePastDays : undefined}
            allFolded={layout.allFolded}
            // A phone shows one day at a time and never folds it.
            onFoldAll={view === "board" && !phone ? layout.toggleFoldAll : undefined}
          />
        </div>
        <PanelReopenButton side="right" label="Show the activity" />
      </DashboardCardHeader>
      {/* With no signal the trip is the copy kept from the last visit, and every change is off (Travel features part 10). */}
      {readOnly ? <NoSignalLine /> : null}
      {/* A search or filter that hides every card says so, with the way back (the Admin 3 panel design:
          "No tasks match "x"." with Clear filters, never a line telling the person what to do). */}
      {nothingMatches ? (
        <div className="border-b px-4 py-2">
          <NoMatchLine
            onClear={showAll}
          >
            {search.q ? `No activities match "${search.q}".` : "No activities match these filters."}
          </NoMatchLine>
        </div>
      ) : null}
      <SearchedPlaces
        q={search.q ?? ""}
        onAdded={(id, day) => {
          // The search goes, so the place shows on its day among the others.
          onSearch({ q: undefined })
          void openActivity(id)
          showLanded(day)
        }}
      />
      {/* Past days that are hidden are said in the ⋮ instead (Tyler, 27 Dec 2026: "Move this into the 3 dot
          dropdown middle panel."). */}
      {leftOutDays ? (
        <HiddenLine label="Show every day" onShow={() => onSearch({ free: undefined, weekdays: undefined })}>
          {leftOutDays} {leftOutDays === 1 ? "day" : "days"} hidden by the filter
        </HiddenLine>
      ) : null}
      {emptyDays ? (
        <HiddenLine label="Show empty days" onShow={() => onSearch({ empty: undefined })}>
          {emptyDays === trip.days && !filtering
            ? "Every day is empty, so none show."
            : `${emptyDays} empty ${emptyDays === 1 ? "day" : "days"} hidden`}
        </HiddenLine>
      ) : null}
      {view === "list" ? (
        <TripListView
          activities={inReach}
          repeats={shownRepeats}
          hideEmpty={hideEmpty}
          foundDays={foundDays}
          hidePast={hidePast}
          pickedDays={pickedDays}
          // Not while a filter is on, when a row that is hidden would look like free time.
          showsTimes={filtering ? undefined : layout.showsTimes}
          showsFound={filtering}
          jump={dayJump}
          sort={search.order ?? "order"}
          direction={search.direction ?? "asc"}
          onSort={(order, direction) =>
            onSearch({ order: order === "order" ? undefined : order, direction: direction === "asc" ? undefined : direction })
          }
          newActivity={newActivity}
          actions={actions}
          selecting={selecting && !readOnly}
          selected={selected}
          onToggleSelected={toggleSelected}
          tickedDays={tickedDays}
          onSelectMany={(ids) =>
            setSelected((was) => {
              const next = new Set(was)
              const all = ids.every((id) => next.has(id))
              for (const id of ids) {
                if (all) next.delete(id)
                else next.add(id)
              }
              return next
            })
          }
          onMassSelect={readOnly ? undefined : toggleMassSelect}
        />
      ) : view === "calendar" ? (
        <TripCalendarView activities={shown} repeats={shownRepeats} jump={dayJump} newActivity={newActivity} />
      ) : view === "day" ? (
        <TripDayView
          activities={shown}
          repeats={shownRepeats}
          day={pickedDay}
          onDay={(day) => {
            setDayPick({ tripId: trip.id, day, landOn })
            setDayShown({ tripId: trip.id, day })
          }}
          onShowAll={onShowAll}
          actions={actions}
        />
      ) : view === "map" ? (
        <TripMapView activities={shown} repeats={shownRepeats} day={mapDay} onDay={(day) => setMapPick({ tripId: trip.id, day })} onShowAll={onShowAll} />
      ) : view === "photos" ? (
        <TripPhotosView activities={shown} repeats={shownRepeats} jump={dayJump} onShowAll={onShowAll} />
      ) : (
        // The board fills the panel; its fold buttons float at its bottom right.
        <div className="relative flex min-h-0 flex-1 flex-col">
          <DayBoard
            activities={inReach}
            repeats={shownRepeats}
            weekly={weekly}
            slimRepeats={slimRepeats === "on"}
            newActivity={newActivity}
            actions={actions}
            compact={compact === "on"}
            hiddenParts={hiddenParts}
            selecting={selecting && !readOnly}
            selected={selected}
            onToggleSelected={toggleSelected}
            tickedDays={tickedDays}
            onMassSelect={readOnly ? undefined : toggleMassSelect}
            layout={layout}
            showGaps={!filtering}
            hideEmpty={hideEmpty}
            foundDays={foundDays}
            pickedDays={pickedDays}
            onFillDay={filling.open}
            onSuggest={suggesting.open}
            // The new day is empty, so it shows only once empty days do, and it can be a weekday that is left out.
            onDayAdded={(day) => {
              if (search.empty || search.weekdays) onSearch({ empty: undefined, weekdays: undefined })
              layout.jumpTo(day, { onlyIfCut: true })
            }}
            between={(first, next, line) => <RouteTime first={first} next={next} mode={trip.travelMode}>{line}</RouteTime>}
            ideasButton={
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Add from saved places"
                  onClick={() => list?.show(ALL_PLACES)}
                >
                  <BookmarkIcon className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Add from saved places</TooltipContent>
            </Tooltip>
            }
            holidayOn={(day) => weather.holidays.some((holiday) => holiday.day === day)}
            forecast={weather.forecast}
          />
          <BoardCorner
            compact={compact === "on"}
            onCompact={() => setCompact(compact === "on" ? "off" : "on")}
            hiddenParts={hiddenParts}
            allFolded={layout.allFolded}
            onFoldAll={layout.toggleFoldAll}
            slimRepeats={slimRepeats === "on"}
            onSlimRepeats={repeats.cards.length ? () => setSlimRepeats(slimRepeats === "on" ? "off" : "on") : undefined}
            tripIsOn={today !== null}
            timesFolded={layout.isOnlyPartOpen(partNow(trip))}
            // Which part it is now is read at the click, since the page can have been open since the morning.
            onFoldTimes={listsTimes ? () => layout.toggleAllPartsBut(partNow(trip)) : undefined}
          />
        </div>
      )}
      <SaveViewDialog open={savingView} here={everyTrip} filters={{ ...viewFilters, times: layout.timesHidden ? "hidden" : "shown" }} onClose={() => setSavingView(false)} />
      {tickedDays.question}
      {joining ? (
        <JoinQuestion
          cards={joining}
          onClose={() => setJoining(null)}
          onJoined={() => {
            setJoining(null)
            setSelected(new Set())
          }}
        />
      ) : null}
      <BinDropdown open={windowOpen === "bin"} onClose={() => setWindowOpen(null)} onPutBack={showLanded} />
      <PasteBooking
        open={windowOpen === "paste"}
        onClose={() => setWindowOpen(null)}
        tripId={trip.id}
        days={trip.days}
        startDate={trip.startDate}
        today={today}
        types={page.types}
        currency={trip.currency}
        onCreated={(id, day) => {
          void refresh().then(() => {
            void openActivity(id)
            showLanded(day)
          })
        }}
      />
      <PasteLinks
        open={windowOpen === "links"}
        tripId={trip.id}
        onClose={() => setWindowOpen(null)}
        onLanded={showInIdeas}
        onOpenActivity={openActivity}
      />
      <SuggestIdeas
        open={windowOpen === "ideas"}
        tripId={trip.id}
        types={page.types}
        onClose={() => setWindowOpen(null)}
        onMade={showInIdeas}
      />
      <DraftPlan
        open={windowOpen === "draft"}
        tripId={trip.id}
        startDate={trip.startDate}
        today={today}
        types={page.types}
        onClose={() => setWindowOpen(null)}
        onMade={refresh}
      />
      <DraftPlan
        open={windowOpen === "gaps"}
        tripId={trip.id}
        startDate={trip.startDate}
        today={today}
        types={page.types}
        gaps
        onClose={() => setWindowOpen(null)}
        onMade={refresh}
      />
      {filling.each.map(({ key, what: day }) => (
        <DraftPlan
          key={key}
          open={filling.now === key}
          tripId={trip.id}
          startDate={trip.startDate}
          today={today}
          types={page.types}
          day={day}
          onClose={filling.close}
          onMade={refresh}
        />
      ))}
      {suggesting.each.map(({ key, what: at }) => (
        <SuggestTime
          key={key}
          open={suggesting.now === key}
          at={at}
          onClose={suggesting.close}
          onAdded={(id) => {
            void openActivity(id)
            showLanded(at.day, true)
          }}
        />
      ))}
      <CalendarLinkDropdown open={windowOpen === "calendar"} onClose={() => setWindowOpen(null)} />
    </>
  )
}

/** A dropdown each for what it was opened on, such as two days being filled at once, so opening one never drops what another still waits for. */
function useOnePer<T>(keyOf: (what: T) => string) {
  const [each, setEach] = React.useState<readonly { key: string; what: T }[]>([])
  const [now, setNow] = React.useState<string | null>(null)
  return {
    each,
    now,
    open: (what: T) => {
      const key = keyOf(what)
      setEach((was) => (was.some((one) => one.key === key) ? was : [...was, { key, what }]))
      setNow(key)
    },
    close: () => setNow(null),
  }
}
