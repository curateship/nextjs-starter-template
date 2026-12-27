import * as React from "react"
import { Link } from "@tanstack/react-router"
import {
  ArrowLeftIcon,
  BookmarkIcon,
  BookmarkPlusIcon,
  CalendarDaysIcon,
  CalendarPlusIcon,
  ChevronsDownUpIcon,
  EllipsisVerticalIcon,
  EyeIcon,
  EyeOffIcon,
  FoldHorizontalIcon,
  LightbulbIcon,
  LightbulbOffIcon,
  ListChecksIcon,
  UnfoldHorizontalIcon,
  MailOpenIcon,
  MapPinPlusIcon,
  PlusIcon,
  SparklesIcon,
  WandSparklesIcon,
  Trash2Icon,
} from "lucide-react"

import { SectionTabs } from "@/components/travel/section-tabs"
import { BinDialog } from "@/components/travel/bin-dialog"
import { useBoardActions } from "@/components/travel/board-actions"
import { CalendarLinkDialog } from "@/components/travel/calendar-link-dialog"
import { FoldingMenu, MenuAction } from "@/components/shared/folding-menu"
import { PasteBookingDialog } from "@/components/travel/paste-booking-dialog"
import { PasteLinksDialog } from "@/components/travel/paste-links-dialog"
import { NoMatchLine } from "@/components/travel/no-match-line"
import { RouteTime } from "@/components/travel/route-time"
import { SavedPlacesDialog } from "@/components/travel/saved-places-dialog"
import { TripDayView } from "@/components/travel/trip-day-view"
import { TripMapView, type MapPick } from "@/components/travel/trip-map-view"
import { TripPhotosView } from "@/components/travel/trip-photos-view"
import { SuggestIdeasDialog } from "@/components/travel/suggest-ideas-dialog"
import { DayBoard } from "@/components/travel/day-board"
import { useBoardLayout } from "@/components/travel/use-board-layout"
import { dayLabel, FROM_HEADER, useNewActivity } from "@/components/travel/new-activity"
import { TripCalendarView } from "@/components/travel/trip-calendar-view"
import { useTrip, type ShowCosts } from "@/components/travel/trip-context"
import { wantsDraftOnArrival } from "@/components/travel/draft-on-arrival"
import { NoSignalLine } from "@/components/travel/no-signal-line"
import { HeaderSearch } from "@/components/travel/header-search"
import { DraftPlanDialog } from "@/components/travel/draft-plan-dialog"
import { TripListView } from "@/components/travel/trip-list-view"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { DashboardCardHeader } from "@/components/shared/dashboard-card-header"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { SavedViewsControls, SaveViewDialog, type SavedViewsScreen } from "@/components/shared/saved-views"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { COMPACT_CARDS_KEY, TRIP_VIEW_KEY } from "@/lib/travel/panel-keys"
import {
  filterActivities,
  filterCount,
  listsDays,
  OTHER_TYPES,
  OTHER_TYPES_LABEL,
  readTripFilters,
  TRIP_FILTER_KEYS,
  TRIP_VIEWS,
  type TripSearch,
  type TripView,
} from "@/lib/travel/trip-search"
import { DAY_PART_LABEL, DAY_PARTS } from "@/lib/travel/rules"
import { daysShowing } from "@/lib/travel/trip-days"
import {
  ALL_TRIPS_VIEW_SCREEN,
  describeTripView,
  keptTripFilters,
  tripViewScreen,
} from "@/lib/travel/trip-views"
import { dayHasPassed, todaysDay } from "@/lib/travel/dates"
import { dayOfColumn } from "@/lib/travel/board"
import { landingColumn, type DayJump, type LandOn } from "@/lib/travel/landing"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { calendarSlot } from "@/lib/travel/phone-calendar"
import { tickedRowRef } from "@/lib/travel/ticked-row"
import { usePhone } from "@/lib/travel/use-phone"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const ANY = "any"
const ON_OFF = ["on", "off"] as const

/** The row of a list of days that is today: the list opens with it in the middle (Travel polish 7, part 6). */
const showToday = tickedRowRef('[data-slot="scroll-area-viewport"]')

/**
 * The trip's middle panel: the schedule as Board, List, Calendar, Day, Map or Photos, Board
 * first (Tyler, 2 Nov 2026: "board view as default"). The header holds, in
 * the UI standard's order: the "N selected" button while cards are ticked,
 * Mass select, the search, Show or hide Ideas, Filter (by type, task part
 * 17), Views, then "+ Add" (New activity, Paste a booking, Add to calendar).
 * The ⋮ after the tabs holds the bin. Compact cards and Fold every day float
 * at the board's bottom right.
 */
export function SchedulePanel({
  search,
  onSearch,
  costsRef,
}: {
  search: TripSearch
  /** Filled in with how to show what a Budget line adds up (Travel features 6, part 14). */
  costsRef?: React.Ref<ShowCosts>
  onSearch: (patch: Partial<TripSearch>, options?: { history?: boolean }) => void
}) {
  const { page, refresh, openActivity, landOn, readOnly, weather } = useTrip()
  const { trip } = page
  // The trip's day that is today, which every list of days marks (Travel polish 4, part 5).
  const today = todaysDay(trip)
  const layout = useBoardLayout(trip.id, trip.days, today, landOn ?? null)
  const newActivity = useNewActivity(showLanded)
  // A trip just made with "Fill it with a first plan" opens on its drafted plan (Travel features part 7).
  const [windowOpen, setWindowOpen] = React.useState<"bin" | "saved" | "paste" | "links" | "draft" | "gaps" | "ideas" | "calendar" | null>(
    () => (wantsDraftOnArrival(trip.id) ? "draft" : null)
  )
  const actions = useBoardActions()
  // The day Fill this day is filling, from its day's menu (More Travel features part 6).
  // The day stays set while the window closes, so its title doesn't change on the way out.
  const [filling, setFilling] = React.useState<{ day: number; open: boolean }>({ day: 1, open: false })
  // The tab is in the address; with none there, the one this browser used last.
  const [rememberedView, rememberView] = useRememberedChoice<TripView>(TRIP_VIEW_KEY, "board", TRIP_VIEWS)
  const view: TripView = search.view ?? rememberedView
  const viewNow = React.useRef(view)
  React.useEffect(() => {
    viewNow.current = view
  }, [view])
  const [compact, setCompact] = useRememberedChoice(COMPACT_CARDS_KEY, "off", ON_OFF)
  const [selecting, setSelecting] = React.useState(false)
  const [selected, setSelected] = React.useState<ReadonlySet<string>>(new Set())
  const [filterOpen, setFilterOpen] = React.useState(false)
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
  const shown = React.useMemo(() => filterActivities(page.activities, search, page.types), [page.activities, page.types, search])
  const filtering = filterCount(search) > 0 || Boolean(search.q)
  // Empty days (Travel features 8, part 8) is the Board's and the List's; the other tabs never leave a day out.
  const hideEmpty = search.empty === "hide" && listsDays(view)
  // So is Hide past days in the ⋮ (Tyler, 27 Dec 2026: "give me an ability to hide days that have passed").
  const hidePast = layout.pastHidden && listsDays(view)
  const showing = daysShowing(trip.days, shown, { hideEmpty, hidePast, today })
  const pastDays = hidePast && today !== null ? today - 1 : 0
  const emptyDays = trip.days - pastDays - showing.length
  // A card on a hidden day can't be ticked, or Delete would take one nobody sees.
  const inReach = pastDays ? shown.filter((activity) => activity.day === null || activity.day > pastDays) : shown
  const selectedIds = [...selected].filter((id) => inReach.some((activity) => activity.id === id))
  const allDone = selectedIds.length > 0 && selectedIds.every((id) => shown.find((activity) => activity.id === id)?.done)

  // The view last opened is remembered per trip, so one opened on Tokyo doesn't open by itself on Paris.
  const here = React.useMemo<SavedViewsScreen>(
    () => ({
      screen: tripViewScreen(trip.id),
      describe: describeTripView,
      kept: keptTripFilters,
      describeError: getTravelErrorMessage,
    }),
    [trip.id]
  )
  // A new view is kept for every trip (Travel features 6, part 10).
  const everyTrip = React.useMemo<SavedViewsScreen>(() => ({ ...here, screen: ALL_TRIPS_VIEW_SCREEN }), [here])
  const viewFilters = keptTripFilters({ ...search } as Record<string, string>)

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
        ...Object.fromEntries(TRIP_FILTER_KEYS.map((key) => [key, undefined])),
        q: undefined,
        type: own && own.builtin !== "other" ? own.id : OTHER_TYPES,
        cost: "yes",
        view: next,
      })
    },
    day: (day) => {
      if (view !== "board") pickView("board")
      // A day the filters leave empty is there to go to once empty days show again.
      if (search.empty && !shown.some((activity) => activity.day === day)) onSearch({ empty: undefined })
      layout.jumpTo(day)
    },
  }))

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
    if (!ownColumn && viewNow.current === "board") layout.jumpTo(day, { onlyIfCut: true })
  }

  function toggleSelected(id: string) {
    setSelected((was) => {
      const next = new Set(was)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function stopSelecting() {
    setSelecting(false)
    setSelected(new Set())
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
            text beside an arrow, which :has() can't see, and was squeezed into the square too. */}
        <div
          className={cn(
            "flex shrink-0 items-center gap-1.5 [&_button:not(.absolute)]:rounded-lg [&_button[aria-label]:not(.absolute):not(:has(>:not(svg)))]:w-8 [&_button[aria-label]:not(.absolute):not(:has(>:not(svg)))]:px-0 @max-3xl:[&_button[aria-label=Filter]]:w-8 @max-3xl:[&_button[aria-label=Filter]]:px-0 @max-4xl:[&_button:has(>.lucide-bookmark)]:w-8 @max-4xl:[&_button:has(>.lucide-bookmark)]:px-0 [&_[data-variant=ghost]]:border [&_[data-variant=ghost]]:bg-background [&_[data-variant=ghost]:hover]:bg-muted [&_[data-variant=ghost]]:border-zinc-200/60 [&_[data-variant=outline]]:border-zinc-200/60 [&_input]:border-zinc-200/60 dark:[&_[data-variant=ghost]]:border-zinc-700/60 dark:[&_[data-variant=outline]]:border-zinc-700/60 dark:[&_input]:border-zinc-700/60",
            // "N selected" makes the row wider than a phone, so the buttons then fill the first line too.
            selectedIds.length && "max-sm:contents"
          )}
        >
          {selectedIds.length && !readOnly ? (
            <SelectedMenu
              count={selectedIds.length}
              busy={actions.busy}
              onClear={() => setSelected(new Set())}
              main={(menu) => (
                <>
                  {/* The most common change first (UI standard, mass select; More Travel features part 12). It reads
                      Mark not done when every ticked card is already done. */}
                  <SelectedMenuRow
                    onClick={() => {
                      menu.close()
                      void actions
                        .markDone(selectedIds, !allDone)
                        .then((ok) => (ok ? setSelected(new Set()) : undefined))
                    }}
                  >
                    {allDone ? "Mark not done" : "Mark done"}
                  </SelectedMenuRow>
                  <SelectedMenuRow page="move" onClick={() => menu.step("move")}>
                    Move to day
                  </SelectedMenuRow>
                  <SelectedMenuRow
                    onClick={() => {
                      menu.close()
                      void actions.savePlaces(selectedIds).then((ok) => (ok ? setSelected(new Set()) : undefined))
                    }}
                  >
                    Save to saved places
                  </SelectedMenuRow>
                  <SelectedMenuRow
                    className="text-destructive"
                    onClick={() => {
                      menu.close()
                      void actions.remove(selectedIds).then((ok) => (ok ? setSelected(new Set()) : undefined))
                    }}
                  >
                    Delete
                  </SelectedMenuRow>
                </>
              )}
              pages={{
                move: {
                  title: "Move to day",
                  content: (menu) => (
                    // A scroll box of its own, which opens on today; the menu around it doesn't scroll.
                    <ScrollArea viewportClassName="max-h-[min(20rem,50vh)]">
                      {[null, ...Array.from({ length: trip.days }, (_, index) => index + 1)].map((day) => (
                        <SelectedMenuRow
                          key={day ?? "ideas"}
                          onClick={() => {
                            menu.close()
                            void actions
                              .moveMany(selectedIds, day)
                              .then((ok) => (ok ? setSelected(new Set()) : undefined))
                          }}
                        >
                          <span ref={day !== null && day === today ? showToday : undefined}>
                            {day === null ? "Ideas" : dayLabel(day, trip.startDate, today)}
                          </span>
                        </SelectedMenuRow>
                      ))}
                    </ScrollArea>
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
            <JumpToDay
              days={showing}
              startDate={trip.startDate}
              today={today}
              onJump={view === "board" ? layout.jumpTo : (day) => setDayJump({ day })}
            />
          ) : null}
          <FilterPopover
            count={filterCount(search, view)}
            open={filterOpen}
            onOpenChange={setFilterOpen}
            onClear={() => onSearch(Object.fromEntries(TRIP_FILTER_KEYS.map((key) => [key, undefined])))}
            save={
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  if (Object.keys(viewFilters).length === 0) {
                    showErrorToast("Search or pick a filter first, then save it as a view.")
                    return
                  }
                  setFilterOpen(false)
                  setSavingView(true)
                }}
              >
                <BookmarkPlusIcon className="size-4" />
                Save as view
              </Button>
            }
          >
            <div className="grid grid-cols-[5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2">
              <Label htmlFor="trip-filter-type">Type</Label>
              <Select
                value={search.type ?? ANY}
                onValueChange={(value) => onSearch({ type: value === ANY ? undefined : value })}
              >
                <SelectTrigger id="trip-filter-type" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ANY}>Any type</SelectItem>
                  {page.types.map((type) => (
                    <SelectItem key={type.id} value={type.id}>
                      <span className="flex items-center gap-2">
                        <ActivityTypeIcon type={type} />
                        {type.name}
                      </span>
                    </SelectItem>
                  ))}
                  <SelectItem value={OTHER_TYPES}>{OTHER_TYPES_LABEL}</SelectItem>
                </SelectContent>
              </Select>
              {/* More Travel features part 11: Done, Part of the day, No place yet, Cost, and Must do (part 4). */}
              <FilterSelect
                id="trip-filter-done"
                label="Done"
                value={search.done}
                anyLabel="Done or not"
                options={[
                  ["todo", "Not done"],
                  ["done", "Done"],
                ]}
                onChange={(done) => onSearch({ done })}
              />
              <FilterSelect
                id="trip-filter-part"
                label="Part of day"
                value={search.part}
                anyLabel="Any time"
                options={DAY_PARTS.map((part) => [part, DAY_PART_LABEL[part]])}
                onChange={(part) => onSearch({ part })}
              />
              <FilterSelect
                id="trip-filter-place"
                label="Place"
                value={search.place}
                anyLabel="Any place"
                options={[["none", "No place yet"]]}
                onChange={(place) => onSearch({ place })}
              />
              <FilterSelect
                id="trip-filter-cost"
                label="Cost"
                value={search.cost}
                anyLabel="Any cost"
                options={[
                  ["yes", "Has a cost"],
                  ["no", "No cost"],
                ]}
                onChange={(cost) => onSearch({ cost })}
              />
              <FilterSelect
                id="trip-filter-must"
                label="Must do"
                value={search.must}
                anyLabel="Every activity"
                options={[["yes", "Must do only"]]}
                onChange={(must) => onSearch({ must })}
              />
              {listsDays(view) ? (
                <FilterSelect
                  id="trip-filter-empty"
                  label="Empty days"
                  value={search.empty}
                  anyLabel="Show"
                  options={[["hide", "Hide"]]}
                  onChange={(empty) => onSearch({ empty })}
                />
              ) : null}
            </div>
          </FilterPopover>
          <SavedViewsControls
            here={here}
            views={page.views}
            filters={viewFilters}
            saveButton={false}
            buttonVariant="ghost"
            onOpen={(saved) => {
              const type = typeof saved.filters.type === "string" ? saved.filters.type : undefined
              const typeGone = type && type !== OTHER_TYPES && !page.types.some((item) => item.id === type)
              if (typeGone) showErrorToast(`${saved.names.type ?? "A type"} was removed, so the view opens without it.`)
              // Every filter the view holds, and none it doesn't, so it opens exactly as it was saved.
              const kept = readTripFilters(saved.filters)
              onSearch({
                ...Object.fromEntries(TRIP_FILTER_KEYS.map((key) => [key, undefined])),
                q: undefined,
                ...kept,
                type: typeGone ? undefined : kept.type,
              })
            }}
          />
          {readOnly ? null : <AddMenu
            newActivity={newActivity}
            startDay={addDay}
            onLinks={() => setWindowOpen("links")}
            onSaved={() => setWindowOpen("saved")}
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
            pastHidden={layout.pastHidden}
            // Once the trip is over every day has passed, so there is nothing left to hide them for.
            onPastHidden={listsDays(view) && trip.startDate && !dayHasPassed(trip, trip.days) ? hidePastDays : undefined}
          />
        </div>
        <PanelReopenButton side="right" label="Show the activity" />
      </DashboardCardHeader>
      {/* With no signal the trip is the copy kept from the last visit, and every change is off (Travel features part 10). */}
      {readOnly ? <NoSignalLine /> : null}
      {/* A search or filter that hides every card says so, with the way back (the Admin 3 panel design:
          "No tasks match "x"." with Clear filters, never a line telling the person what to do). */}
      {filtering && shown.length === 0 && page.activities.length > 0 ? (
        <div className="border-b px-4 py-2">
          <NoMatchLine
            onClear={() => onSearch({ q: undefined, ...Object.fromEntries(TRIP_FILTER_KEYS.map((key) => [key, undefined])) })}
          >
            {search.q ? `No activities match "${search.q}".` : "No activities match these filters."}
          </NoMatchLine>
        </div>
      ) : null}
      {pastDays || emptyDays ? (
        <div className="flex flex-wrap items-center gap-x-2 border-b px-4 py-2 text-sm text-muted-foreground">
          {pastDays ? (
            <HiddenDays kind="past" onShow={() => hidePastDays(false)}>
              {`${pastDays} past ${pastDays === 1 ? "day" : "days"} hidden`}
            </HiddenDays>
          ) : null}
          {emptyDays ? (
            <HiddenDays kind="empty" onShow={() => onSearch({ empty: undefined })}>
              {emptyDays === trip.days && !filtering
                ? "Every day is empty, so none show."
                : `${emptyDays} empty ${emptyDays === 1 ? "day" : "days"} hidden`}
            </HiddenDays>
          ) : null}
        </div>
      ) : null}
      {view === "list" ? (
        <TripListView
          activities={inReach}
          hideEmpty={hideEmpty}
          hidePast={hidePast}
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
        <TripCalendarView activities={shown} jump={dayJump} newActivity={newActivity} />
      ) : view === "day" ? (
        <TripDayView
          activities={shown}
          day={pickedDay}
          onDay={(day) => {
            setDayPick({ tripId: trip.id, day, landOn })
            setDayShown({ tripId: trip.id, day })
          }}
          actions={actions}
        />
      ) : view === "map" ? (
        <TripMapView activities={shown} day={mapDay} onDay={(day) => setMapPick({ tripId: trip.id, day })} />
      ) : view === "photos" ? (
        <TripPhotosView activities={shown} jump={dayJump} />
      ) : (
        // The board fills the panel; its two fold buttons float at its bottom right.
        <div className="relative flex min-h-0 flex-1 flex-col">
          <DayBoard
            activities={inReach}
            newActivity={newActivity}
            actions={actions}
            compact={compact === "on"}
            selecting={selecting && !readOnly}
            selected={selected}
            onToggleSelected={toggleSelected}
            onMassSelect={readOnly ? undefined : toggleMassSelect}
            layout={layout}
            showGaps={!filtering}
            hideEmpty={hideEmpty}
            onFillDay={(day) => setFilling({ day, open: true })}
            // The new day is empty, so it shows only once empty days do.
            onDayAdded={(day) => {
              if (search.empty) onSearch({ empty: undefined })
              layout.jumpTo(day, { onlyIfCut: true })
            }}
            between={(first, next) => <RouteTime first={first} next={next} mode={trip.travelMode} />}
            ideasButton={
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Add from saved places"
                  onClick={() => setWindowOpen("saved")}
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
            allFolded={layout.allFolded}
            onFoldAll={layout.toggleFoldAll}
          />
        </div>
      )}
      <SaveViewDialog open={savingView} here={everyTrip} filters={viewFilters} onClose={() => setSavingView(false)} />
      <BinDialog open={windowOpen === "bin"} onClose={() => setWindowOpen(null)} onPutBack={showLanded} />
      <SavedPlacesDialog
        open={windowOpen === "saved"}
        tripId={trip.id}
        onClose={() => setWindowOpen(null)}
        // A saved place is always copied into Ideas.
        onAdded={(id) => {
          void refresh().then(() => {
            void openActivity(id)
            showLanded(null)
          })
        }}
      />
      <PasteBookingDialog
        open={windowOpen === "paste"}
        onClose={() => setWindowOpen(null)}
        tripId={trip.id}
        days={trip.days}
        startDate={trip.startDate}
        today={today}
        types={page.types}
        currency={trip.currency}
        onCreated={(id, day) => {
          setWindowOpen(null)
          void refresh().then(() => {
            void openActivity(id)
            showLanded(day)
          })
        }}
      />
      <PasteLinksDialog
        open={windowOpen === "links"}
        tripId={trip.id}
        onClose={() => setWindowOpen(null)}
        onLanded={showInIdeas}
        onOpenActivity={openActivity}
      />
      <SuggestIdeasDialog
        open={windowOpen === "ideas"}
        tripId={trip.id}
        types={page.types}
        onClose={() => setWindowOpen(null)}
        onMade={showInIdeas}
      />
      <DraftPlanDialog
        open={windowOpen === "draft"}
        tripId={trip.id}
        startDate={trip.startDate}
        today={today}
        types={page.types}
        onClose={() => setWindowOpen(null)}
        onMade={refresh}
      />
      <DraftPlanDialog
        open={windowOpen === "gaps"}
        tripId={trip.id}
        startDate={trip.startDate}
        today={today}
        types={page.types}
        gaps
        onClose={() => setWindowOpen(null)}
        onMade={refresh}
      />
      <DraftPlanDialog
        open={filling.open}
        tripId={trip.id}
        startDate={trip.startDate}
        today={today}
        types={page.types}
        day={filling.day}
        onClose={() => setFilling((was) => ({ ...was, open: false }))}
        onMade={refresh}
      />
      <CalendarLinkDialog
        open={windowOpen === "calendar"}
        onClose={() => setWindowOpen(null)}
        tripId={trip.id}
        hasStartDate={trip.startDate !== null}
        eventCount={page.activities.filter((activity) => calendarSlot(trip, activity)).length}
      />
    </>
  )
}

/**
 * One filter's row in Filter: a label, then its Select, with "any" as the
 * first choice, which clears it. The choices are fixed lists, so whatever is
 * picked is one of them.
 */
function FilterSelect<T extends string>({
  id,
  label,
  value,
  anyLabel,
  options,
  onChange,
}: {
  id: string
  label: string
  value: T | undefined
  anyLabel: string
  options: readonly (readonly [T, string])[]
  onChange: (next: T | undefined) => void
}) {
  return (
    <>
      <Label htmlFor={id}>{label}</Label>
      <Select value={value ?? ANY} onValueChange={(next) => onChange(next === ANY ? undefined : (next as T))}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ANY}>{anyLabel}</SelectItem>
          {options.map(([option, text]) => (
            <SelectItem key={option} value={option}>
              {text}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </>
  )
}

/**
 * Compact cards and Fold every day, floating at the board's bottom right
 * (Tyler, 3 Nov 2026: "Move the 2 fold icons to the bottom right of the
 * canvas"), out of the header's way. A phone shows one day at a time and
 * never folds it, so there only Compact cards shows.
 */
function BoardCorner({
  compact,
  onCompact,
  allFolded,
  onFoldAll,
}: {
  compact: boolean
  onCompact: () => void
  allFolded: boolean
  onFoldAll: () => void
}) {
  const phone = usePhone()
  const compactLabel = compact ? "Show full cards" : "Compact cards: one line each"
  const foldLabel = allFolded ? "Unfold every day" : "Fold every day"
  return (
    <div className="absolute right-4 bottom-4 z-10 flex items-center gap-1 rounded-lg border bg-card p-1 shadow-sm">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant={compact ? "secondary" : "ghost"}
            size="icon"
            aria-pressed={compact}
            aria-label="Compact cards"
            onClick={onCompact}
          >
            <ChevronsDownUpIcon className="size-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{compactLabel}</TooltipContent>
      </Tooltip>
      {phone ? null : <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant={allFolded ? "secondary" : "ghost"}
            size="icon"
            aria-pressed={allFolded}
            aria-label={foldLabel}
            onClick={onFoldAll}
          >
            {allFolded ? <UnfoldHorizontalIcon className="size-4" /> : <FoldHorizontalIcon className="size-4" />}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{foldLabel}</TooltipContent>
      </Tooltip>}
    </div>
  )
}

/**
 * "+ Add" at the end of the header (Tyler, 3 Nov 2026: "Rename the "new
 * activity" button to "+ Add" clicking on this opens a dropdown to give me 3
 * options: New activity, Paste a booking, Add to calender"). New activity
 * opens the New activity dropdown in the same place; the others open their
 * windows. Paste Maps links, Saved places, Draft a plan, Fill every gap and
 * Suggest Ideas (Travel features parts 6 and 7, Travel features 4 part 10,
 * Travel features 3 part 9) sit after New activity, as the other ways to add
 * places. Saved places is here as well as on the Ideas column, so hiding
 * Ideas doesn't hide it (Travel polish 4, part 12). New activity starts on
 * the day the Day or Map tab shows (Travel polish 6, part 2), elsewhere on
 * today's day during the trip, otherwise on Day 1 (Travel polish 4, part 3).
 * In a narrow panel the button is the + alone.
 */
function AddMenu({
  newActivity,
  startDay,
  onLinks,
  onSaved,
  onDraft,
  onGaps,
  onIdeas,
  onPaste,
  onCalendar,
}: {
  newActivity: ReturnType<typeof useNewActivity>
  /** The day New activity opens on; null is Ideas. */
  startDay: number | null
  onLinks: () => void
  onSaved: () => void
  onDraft: () => void
  onGaps: () => void
  onIdeas: () => void
  onPaste: () => void
  onCalendar: () => void
}) {
  const [open, setOpen] = React.useState(false)
  // Set while New activity takes over, so focus stays in its Name field rather than going back to "+ Add".
  const handingOff = React.useRef(false)
  return (
    <div className="relative ml-1">
      <FoldingMenu
        label="Add"
        fit
        open={open}
        onOpenChange={setOpen}
        onCloseAutoFocus={(event) => {
          if (handingOff.current) event.preventDefault()
          handingOff.current = false
        }}
        trigger={
          <Button type="button" className="@max-3xl:size-8 @max-3xl:px-0" aria-label="Add">
            <PlusIcon className="size-4" />
            <span className="@max-3xl:hidden">Add</span>
          </Button>
        }
      >
        <MenuAction
          icon={<PlusIcon className="size-4" />}
          onClick={() => {
            handingOff.current = true
            setOpen(false)
            newActivity.open(FROM_HEADER, startDay)
          }}
        >
          New activity
        </MenuAction>
        <MenuAction
          icon={<MapPinPlusIcon className="size-4" />}
          onClick={() => {
            setOpen(false)
            onLinks()
          }}
        >
          Paste Maps links
        </MenuAction>
        <MenuAction
          icon={<BookmarkIcon className="size-4" />}
          onClick={() => {
            setOpen(false)
            onSaved()
          }}
        >
          Saved places
        </MenuAction>
        <MenuAction
          icon={<SparklesIcon className="size-4" />}
          onClick={() => {
            setOpen(false)
            onDraft()
          }}
        >
          Draft a plan
        </MenuAction>
        <MenuAction
          icon={<WandSparklesIcon className="size-4" />}
          onClick={() => {
            setOpen(false)
            onGaps()
          }}
        >
          Fill every gap
        </MenuAction>
        <MenuAction
          icon={<LightbulbIcon className="size-4" />}
          onClick={() => {
            setOpen(false)
            onIdeas()
          }}
        >
          Suggest Ideas
        </MenuAction>
        <MenuAction
          icon={<MailOpenIcon className="size-4" />}
          onClick={() => {
            setOpen(false)
            onPaste()
          }}
        >
          Paste a booking
        </MenuAction>
        <MenuAction
          icon={<CalendarPlusIcon className="size-4" />}
          onClick={() => {
            setOpen(false)
            onCalendar()
          }}
        >
          Add to calendar
        </MenuAction>
      </FoldingMenu>
      {/* The New activity dropdown hangs from "+ Add" too. Its own trigger is this see-through cover, which
          lets clicks through to "+ Add" underneath. */}
      {newActivity(FROM_HEADER, startDay, <span aria-hidden tabIndex={-1} className="pointer-events-none absolute inset-0" />)}
    </div>
  )
}

/**
 * Jump to a day (Travel features 3, part 7; Tyler, 5 Nov 2026: "Day and date
 * only"): every day as "Day 3 · Wed 12 Mar", or "Day 3" on a trip with no
 * dates. Picking one scrolls the board to it and opens it if it was folded; on
 * a phone it switches to that day. List and Calendar have it too, each moving
 * its own box (Travel polish 6, part 31). While the trip is on, the list opens
 * with today in its middle (Travel polish 7, part 6).
 */
function JumpToDay({
  days,
  startDate,
  today,
  onJump,
}: {
  /** The days to list: every one, or the ones showing while empty days are hidden. */
  days: readonly number[]
  startDate: string | null
  today: number | null
  onJump: (day: number) => void
}) {
  const [open, setOpen] = React.useState(false)
  return (
    // The tooltip and the menu both hang from the one button.
    <Tooltip>
      <FoldingMenu
        label="Jump to a day"
        fit
        open={open}
        onOpenChange={setOpen}
        trigger={
          <TooltipTrigger asChild>
            <DashboardToolbarButton type="button" variant="ghost" aria-label="Jump to a day">
              <CalendarDaysIcon className="size-4" />
            </DashboardToolbarButton>
          </TooltipTrigger>
        }
      >
        {days.map((day) => (
          <MenuAction
            key={day}
            icon={null}
            onClick={() => {
              setOpen(false)
              onJump(day)
            }}
          >
            <span ref={day === today ? showToday : undefined}>{dayLabel(day, startDate, today)}</span>
          </MenuAction>
        ))}
      </FoldingMenu>
      <TooltipContent>Jump to a day</TooltipContent>
    </Tooltip>
  )
}

/**
 * The ⋮ at the end of the header, after "+ Add" (Tyler, 6 Nov 2026: "The 3
 * dots icon is supposed to be here"). It took the place of the More dropdown
 * (Tyler, 3 Nov 2026: "Replace the "More" dropdown with a 3 vertical dot").
 * It holds the bin, and Hide past days on the tabs that list the days. Search and Mass select were in it from 6 to 16 Nov 2026
 * and are buttons in the header again (Tyler: "move the mass select and
 * search outside").
 */
function ScheduleMenu({
  binCount,
  onBin,
  pastHidden,
  onPastHidden,
}: {
  binCount: number
  onBin?: () => void
  pastHidden: boolean
  onPastHidden?: (hidden: boolean) => void
}) {
  const [open, setOpen] = React.useState(false)
  if (!onBin && !onPastHidden) return null
  return (
    <Tooltip>
        <FoldingMenu
          label="More for this trip"
          align="end"
          fit
          open={open}
          onOpenChange={setOpen}
          trigger={
            <TooltipTrigger asChild>
              <Button type="button" variant="ghost" size="icon" aria-label="More for this trip" className="size-8">
                <EllipsisVerticalIcon className="size-4" />
              </Button>
            </TooltipTrigger>
          }
        >
          {onPastHidden ? (
            <MenuAction
              icon={pastHidden ? <EyeIcon className="size-4" /> : <EyeOffIcon className="size-4" />}
              onClick={() => {
                setOpen(false)
                onPastHidden(!pastHidden)
              }}
            >
              {pastHidden ? "Show past days" : "Hide past days"}
            </MenuAction>
          ) : null}
          {onBin ? (
            <MenuAction
              icon={<Trash2Icon className="size-4" />}
              onClick={() => {
                setOpen(false)
                onBin()
              }}
            >
              Bin{binCount ? ` (${binCount})` : ""}
            </MenuAction>
          ) : null}
        </FoldingMenu>
        <TooltipContent>More for this trip</TooltipContent>
      </Tooltip>
  )
}

/** How many days are hidden, with the way back, on the line under the header. */
function HiddenDays({ kind, onShow, children }: { kind: "past" | "empty"; onShow: () => void; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      {children}
      <Button type="button" variant="ghost" size="sm" aria-label={`Show ${kind} days`} onClick={onShow}>
        Show
      </Button>
    </div>
  )
}
