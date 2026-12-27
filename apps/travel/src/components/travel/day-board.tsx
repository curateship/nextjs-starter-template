import * as React from "react"
import {
  closestCenter,
  closestCorners,
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core"
import {
  arrayMove,
  horizontalListSortingStrategy,
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { ChevronLeftIcon, ChevronRightIcon, Loader2Icon, PinIcon, PinOffIcon, PlusIcon } from "lucide-react"

import { ActivityCardContent, CARD_CLASS } from "@/components/travel/activity-card"
import type { BoardActions } from "@/components/travel/board-actions"
import type { BoardLayout } from "@/components/travel/use-board-layout"
import { useDropped } from "@/components/travel/use-dropped"
import { useNearDays } from "@/components/travel/use-near-days"
import { BoardCard, CardMenu, DragCount } from "@/components/travel/board-card"
import { COLUMN_DRAG, COLUMN_GAP, DayColumn, FarDay } from "@/components/travel/day-column"
import { dayLabel } from "@/components/travel/new-activity"
import { typeOf, useTrip } from "@/components/travel/trip-context"
import { useTripAction } from "@/components/travel/use-trip-action"
import { Button } from "@/components/ui/button"
import { DisabledReason } from "@/components/ui/disabled-reason"
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { addTripDay, moveTripDay, swapTripDays } from "@/lib/api/travel/days"
import type { Activity } from "@/lib/api/travel/trips"
import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"
import { useBlankSpaceDoubleClick } from "@/lib/layout/panel-collapse"
import { boardColumns, columnKey, dayOfColumn, formatMinutes, draggedCards, gapsOf, placeCards, dayMinutes } from "@/lib/travel/board"
import { landingColumn } from "@/lib/travel/landing"
import { boardMayRun, IDEAS_PINNED, PIN_MIN_WIDTH, pinnedIdeas, targetsBesidePin } from "@/lib/travel/pinned-ideas"
import { useSwipe } from "@/lib/travel/swipe"
import { dateOfDay, formatDayDate, todaysDay, weekday } from "@/lib/travel/dates"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { MAX_TRIP_DAYS } from "@/lib/travel/rules"
import { hoursWarning, nearestOpenDay } from "@/lib/travel/hours"
import { mustDoWarning } from "@/lib/travel/must-do"
import { cardRainLine, rainyDayMove } from "@/lib/travel/rainy-day"
import { HOLIDAY_WARNING } from "@/lib/travel/weather"
import { areasOf, spotsByDay } from "@/lib/travel/day-area"
import { dayAfterMove, dayInfoAfterMove, dayInfoAfterSwap, daysShowing, placeSwap } from "@/lib/travel/trip-days"
import { usePhone } from "@/lib/travel/use-phone"
import { beenHereText } from "@/lib/travel/been-here"
import { cn } from "@/lib/utils"

/** The card held, every card the drag moves, and the columns as the drag has them so far. */
type Held = { id: string; group: string[]; columns: Record<string, string[]> }

const NONE_TICKED: ReadonlySet<string> = new Set()

/** The board lists this many days, and this many more each time its end comes near. */
const DAYS_AT_A_TIME = 7
/** How many of the days showing to list so this column is among them. */
const listedWith = (showing: readonly number[], key: string) => {
  const upTo = showing.filter((day) => day <= (dayOfColumn(key) ?? 1)).length
  return Math.ceil(Math.max(1, upTo) / DAYS_AT_A_TIME) * DAYS_AT_A_TIME
}

const isColumnDrag = (id: UniqueIdentifier) => String(id).startsWith(COLUMN_DRAG)

/**
 * The trip's days as a board (Tyler, 2 Nov 2026: "Col 1 is day 1, col 2 is
 * day 2 etc.. and each day cards is activities for each day"), with an Ideas
 * column before Day 1 for places not on a day yet. Cards drag between columns
 * and up and down inside one, the way Project's board does
 * (`task-board.tsx`); each move saves the column's new order in one go and
 * can be undone. A day drags by its heading. A stay of several nights is one
 * card on its check-in day (Tyler, 2 Nov 2026). Dragging a ticked card moves
 * every ticked card, in one save (Travel features 6, part 6). It lists seven
 * days, and seven more as it is scrolled across (Tyler, 19 Dec 2026), and
 * leaves out empty days when Filter says so (Travel features 8, part 8), and
 * past ones when the header's ⋮ does.
 */
export function DayBoard({
  activities: shown,
  newActivity,
  actions,
  compact,
  selecting,
  selected,
  onToggleSelected,
  onMassSelect,
  layout,
  showGaps,
  hideEmpty = false,
  between,
  ideasButton,
  onFillDay,
  onDayAdded,
  holidayOn,
  forecast = [],
}: {
  /** The activities shown, after any filter. */
  activities: Activity[]
  /** The New activity dropdown, opened from a column's "+" already set to its day. */
  newActivity: (key: string, day: number | null, trigger: React.ReactNode) => React.ReactNode
  actions: BoardActions
  compact: boolean
  selecting: boolean
  selected: ReadonlySet<string>
  onToggleSelected: (id: string) => void
  /** Mass select on or off from a card's right-click, that card ticked as it comes on. */
  onMassSelect?: (tickId?: string) => void
  /** Folded days and the hidden Ideas column, shared with the header's buttons. */
  layout: BoardLayout
  /** Off while a filter hides cards, since the time between two shown cards isn't free (task part 17). */
  showGaps: boolean
  /** Filter's Empty days is on Hide (Travel features 8, part 8). */
  hideEmpty?: boolean
  /** Something more for the line between two cards, such as the travel time (task part 43). */
  between?: (first: Activity, next: Activity) => React.ReactNode
  /** Beside the Ideas column's "+": add from saved places (task part 41). */
  ideasButton?: React.ReactNode
  /** A day's Fill this day (More Travel features part 6). */
  onFillDay: (day: number) => void
  /** Shows the day Add a day after just made (Travel polish 8, part 4). */
  onDayAdded: (day: number) => void
  /** Whether a day is a public holiday at the destination (More Travel features part 8). */
  holidayOn?: (day: number) => boolean
  /** Each day's chance of rain, for moving outdoor cards off a rainy day (More Travel features part 9). */
  forecast?: readonly { day: number; area?: number; rain: number | null; hourlyRain?: readonly (number | null)[] }[]
}) {
  const { page, typesById, refresh, openActivity, openActivityId, landOn, readOnly } = useTrip()
  const { trip } = page
  const [run] = useTripAction(getTravelErrorMessage)
  const { folded, toggleFold, ideasHidden, ideasPinned } = layout
  const [menu, setMenu] = React.useState<{ id: string; at: { x: number; y: number } } | null>(null)
  const phone = usePhone()
  // Every card on the trip, the ones just dropped already in their new places.
  const { activities: all, dayInfo, hold } = useDropped(page)
  const activities = React.useMemo(() => {
    const ids = new Set(shown.map((activity) => activity.id))
    return all.filter((activity) => ids.has(activity.id))
  }, [all, shown])
  const columns = React.useMemo(() => boardColumns(trip.days, activities), [activities, trip.days])
  // What a day really holds while the search or Filter hides some.
  const whole = React.useMemo(() => boardColumns(trip.days, all), [all, trip.days])
  const byId = React.useMemo(() => new Map(activities.map((activity) => [activity.id, activity])), [activities])
  const beenHereById = React.useMemo(
    () => new Map(page.beenHere.map((visit) => [visit.activityId, beenHereText(visit)])),
    [page.beenHere]
  )
  const today = todaysDay(trip)
  // The days there are columns for. A card held still counts on the day it came from, so that day hides once the
  // card is let go and not during the drag.
  const showing = daysShowing(trip.days, activities, { hideEmpty, hidePast: layout.pastHidden, today })
  // The column of the activity in the address as the trip page loaded, after a click on the Trips dashboard or a
  // reload (Travel polish 4, part 11; Tyler, 22 Dec 2026: "Day 12" over today), of one clicked open since, on
  // another tab, or the day of Open day plan (`landing.ts`). It is read once as the Board opens, so a card
  // clicked or dragged later never moves it. An idea while Ideas is hidden has no column to open on.
  const openOn = () => {
    const key = landingColumn(landOn, all, trip.days, null)
    return { tripId: trip.id, startDate: trip.startDate, key: key === columnKey(null) && ideasHidden ? null : key, today }
  }
  const [arrival, setArrival] = React.useState(openOn)
  if (arrival.tripId !== trip.id) setArrival(openOn())
  // A new start date makes today another day. Midnight does too, but a trip left open overnight only marks it (Travel
  // polish 8, part 17).
  else if (arrival.startDate !== trip.startDate) setArrival({ ...arrival, startDate: trip.startDate, today })
  // Where the Board opens: on that activity's column, otherwise on today's while the trip is on.
  const opensOn = arrival.key ?? (arrival.today !== null ? `day-${arrival.today}` : null)
  const [held, setHeldState] = React.useState<Held | null>(null)
  const heldRef = React.useRef<Held | null>(null)
  function setHeld(next: Held | null) {
    heldRef.current = next
    setHeldState(next)
  }
  // A drag starts after 8px, so a click still opens the card. With no signal each card and day is set not to drag.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }))
  const dndId = React.useId()
  const allKeys = [...(ideasHidden ? [] : [null]), ...showing].map(columnKey)
  // On a phone, one day at a time (task part 46): the open activity's, today's on a trip that's on, otherwise Day 1.
  const [phoneKey, setPhoneKey] = React.useState(() => opensOn ?? "day-1")
  // A day no longer there gives way to the next one that is, or to the last. None at all when every day is hidden.
  const shownPhoneKey =
    allKeys.find((key) => key === phoneKey) ??
    allKeys.find((key) => (dayOfColumn(key) ?? 0) >= (dayOfColumn(phoneKey) ?? 1)) ??
    allKeys.at(-1)
  // Seven days at a time, and as many as it takes to reach the day the board opens on or is sent to.
  const [asked, setAsked] = React.useState(DAYS_AT_A_TIME)
  const listed = Math.max(asked, ...[columnKey(today ?? 1), opensOn, layout.jump?.key].map((key) => (key ? listedWith(showing, key) : 0)))
  const listedDays = new Set(showing.slice(0, listed))
  const listedKeys = allKeys.filter((key) => key === "ideas" || listedDays.has(dayOfColumn(key)!))
  const keys = phone ? (shownPhoneKey ? [shownPhoneKey] : []) : listedKeys
  const phoneAt = shownPhoneKey ? allKeys.indexOf(shownPhoneKey) : -1
  const step = (by: -1 | 1) => {
    const at = phoneAt
    const next = allKeys[Math.min(allKeys.length - 1, Math.max(0, at + by))]
    if (next) setPhoneKey(next)
  }
  const swipe = useSwipe(step)
  // Jump to a day (Travel features 3, part 7): a phone switches to that day, a wider screen scrolls to it.
  const [seenJump, setSeenJump] = React.useState(layout.jump)
  if (layout.jump !== seenJump) {
    setSeenJump(layout.jump)
    if (layout.jump && phone) setPhoneKey(layout.jump.key)
    // What the last jump listed stays listed, so the board doesn't shrink under a scroll back.
    setAsked(listed)
  }

  // The board opens on the open activity's column, or during the trip on today's (task part 6).
  const panArea = React.useRef<HTMLDivElement>(null)
  const pan = useDragToPan(panArea)
  const near = useNearDays(panArea, listedKeys, trip.days, phone)
  // A board too narrow for Ideas and a day side by side lets it scroll. Measured here and not by a container query,
  // which made Safari lose the board's place as more days were listed. Null until then, and the board goes to no day
  // before it, or the day would end up under Ideas.
  const [wideEnough, setWideEnough] = React.useState<boolean | null>(null)
  useEffectBeforePaint(() => {
    const board = panArea.current
    if (!board) return
    const measure = () => setWideEnough(board.clientWidth >= PIN_MIN_WIDTH)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(board)
    return () => observer.disconnect()
  }, [])
  const measured = wideEnough !== null
  const holdIdeas = ideasPinned && wideEnough === true
  React.useEffect(() => {
    if (opensOn && measured && !layout.reading) scrollBoardTo(panArea.current, opensOn)
  }, [layout.reading, measured, opensOn, trip.id])

  // A jump goes once its column is there: a day hidden for being empty comes back a moment after the card that fills it.
  const jumpShows = layout.jump !== null && listedKeys.includes(layout.jump.key)
  const jumped = React.useRef<number | null>(null)
  React.useEffect(() => {
    if (!layout.jump || !jumpShows || !measured || phone || jumped.current === layout.jump.at) return
    jumped.current = layout.jump.at
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    scrollBoardTo(panArea.current, layout.jump.key, still || layout.jump.atOnce ? "auto" : "smooth", layout.jump.onlyIfCut)
  }, [jumpShows, layout.jump, measured, phone])

  // A double-click on empty board space goes to today while the trip is on (Tyler, 27 Dec 2026: "Double tapping on
  // board goes to the currant day and not the begining"). Before and after it, to the board's start, Ideas or Day 1.
  const firstKey = allKeys[0]
  const jumpFromBlank = useBlankSpaceDoubleClick(() => {
    if (today !== null) {
      layout.jumpTo(today)
      return
    }
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    scrollBoardTo(panArea.current, firstKey, still ? "auto" : "smooth")
  })
  const onDoubleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target
    // A menu opened from the board reports its clicks here too, though it isn't in it.
    if (!(target instanceof Element) || !event.currentTarget.contains(target) || target.closest(NOT_EMPTY)) return
    jumpFromBlank(event)
  }

  // Cards land on cards and columns; a day only on another day.
  const pointerX = React.useRef<number | null>(null)
  const collisionDetection = React.useCallback<CollisionDetection>((args) => {
    pointerX.current = args.pointerCoordinates?.x ?? null
    if (isColumnDrag(args.active.id)) {
      return closestCenter({
        ...args,
        droppableContainers: args.droppableContainers.filter((container) => isColumnDrag(container.id)),
      })
    }
    const cards = {
      ...args,
      droppableContainers: args.droppableContainers.filter(
        (container) => !isColumnDrag(container.id) && !String(container.id).endsWith("-fixed")
      ),
    }
    const ideas = pinnedIdeas(panArea.current)
    return closestCorners(ideas ? targetsBesidePin(cards, ideas) : cards)
  }, [])
  const [autoScroll] = React.useState(() => ({
    canScroll: (box: Element) => !(box instanceof HTMLElement) || heldRef.current === null || boardMayRun(box, pointerX.current),
  }))

  function handleDragStart(event: DragStartEvent) {
    near.setDragging(true)
    if (isColumnDrag(event.active.id)) return
    setHeld({
      id: String(event.active.id),
      group: draggedCards(columns, selecting ? selected : NONE_TICKED, String(event.active.id)),
      columns: Object.fromEntries([...columns].map(([key, cards]) => [key, cards.map((card) => card.id)])),
    })
  }

  function handleDragOver({ active, over }: DragOverEvent) {
    const current = heldRef.current
    if (!over || !current || isColumnDrag(active.id)) return
    const from = columnOf(current.columns, active.id)
    const to = columnOf(current.columns, over.id)
    if (!from || !to || from === to) return
    const target = current.columns[to]
    const overIndex = target.indexOf(String(over.id))
    const translated = active.rect.current.translated
    const below = translated ? translated.top > over.rect.top + over.rect.height / 2 : false
    const at = overIndex >= 0 ? overIndex + (below ? 1 : 0) : target.length
    setHeld({
      ...current,
      columns: {
        ...current.columns,
        [from]: current.columns[from].filter((id) => id !== active.id),
        [to]: [...target.slice(0, at), String(active.id), ...target.slice(at)],
      },
    })
  }

  /** Moves a whole day, from a drag of its heading or its ⋮: the cards go at once, and come back if the save is refused. */
  function moveDay(from: number, to: number) {
    return new Promise<boolean>((resolve) =>
      hold(
        {
          cards: new Map(all.flatMap(({ id, day }) => (day === null ? [] : [[id, { day: dayAfterMove(day, from, to) }]]))),
          dayInfo: dayInfoAfterMove(dayInfo, from, to),
        },
        async () =>
          resolve(
            await run(async () => {
              await moveTripDay(trip.id, from, to)
              await refresh()
            })
          )
      )
    )
  }

  /** Swap with (Travel features 8, part 7), drawn at once by the rule the server saves with. */
  function swapDay(from: number, to: number) {
    const cards = placeSwap(
      all.map((card) => ({ ...card, builtin: typeOf(card, typesById)?.builtin ?? null })),
      from,
      to
    )
    hold({ cards, dayInfo: dayInfoAfterSwap(dayInfo, from, to) }, () =>
      run(async () => {
        await swapTripDays(trip.id, from, to)
        await refresh()
      })
    )
  }

  // Which days are in one place, for a day the forecast doesn't reach yet.
  const { areaOfDay } = React.useMemo(() => areasOf(spotsByDay(trip.days, all), null), [all, trip.days])
  /**
   * The chance of rain on `other`, for a day thinking of swapping with it. Null
   * when that day is spent somewhere else, since its forecast is for there.
   */
  function rainFor(day: number, other: number) {
    const here = forecast.find((each) => each.day === day) ?? forecast.find((each) => areaOfDay[each.day - 1] === areaOfDay[day - 1])
    const there = forecast.find((each) => each.day === other)
    return here && there && here.area === there.area ? there.rain : null
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    near.setDragging(false)
    if (isColumnDrag(active.id)) {
      if (!over || !isColumnDrag(over.id)) return
      const from = dayOfColumn(String(active.id).slice(COLUMN_DRAG.length))
      const to = dayOfColumn(String(over.id).slice(COLUMN_DRAG.length))
      if (from === null || to === null || from === to) return
      void moveDay(from, to)
      return
    }
    const state = heldRef.current
    setHeld(null)
    const activity = byId.get(String(active.id))
    if (!state || !activity || !over) return
    const key = columnOf(state.columns, active.id)
    if (!key) return
    let ids = state.columns[key]
    const from = ids.indexOf(activity.id)
    const to = ids.indexOf(String(over.id))
    if (to >= 0 && to !== from) ids = arrayMove(ids, from, to)
    const day = dayOfColumn(key)
    const cards = placeCards(all, activity.id, day, ids, state.group)
    if (cards) hold({ cards }, () => actions.moveTo(activity, day, ids, state.group))
  }

  const menuActivity = menu ? byId.get(menu.id) : undefined
  const heldActivity = held ? byId.get(held.id) : undefined

  return (
    <DndContext
      id={dndId}
      sensors={sensors}
      collisionDetection={collisionDetection}
      autoScroll={autoScroll}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={() => {
        near.setDragging(false)
        setHeld(null)
      }}
    >
      {phone && shownPhoneKey ? (
        <PhoneDayPager
          label={shownPhoneKey === "ideas" ? "Ideas" : dayLabel(dayOfColumn(shownPhoneKey)!, trip.startDate, today)}
          first={phoneAt === 0}
          last={phoneAt === allKeys.length - 1}
          onStep={step}
        />
      ) : null}
      {/* The whole board area, empty space under the columns included, drags sideways. */}
      <div
        ref={panArea}
        // An open hand over empty space says it drags; a closed one while it does (Tyler, 3 Nov 2026).
        className={cn("flex min-h-0 flex-1 flex-col", phone ? undefined : pan.panning ? "cursor-grabbing select-none" : "cursor-grab")}
        onPointerDown={phone ? undefined : pan.onPointerDown}
        onDoubleClick={phone ? undefined : onDoubleClick}
      >
      <ScrollArea className="min-h-0 flex-1" viewportClassName="h-full">
        <div
          // Isolated, so the pinned Ideas is over the days and still under the scroll bar and the corner's buttons.
          className={cn("relative isolate", phone ? "w-full" : "w-max min-w-full")}
          {...(phone ? swipe : {})}
        >
          <SortableContext
            items={keys.filter((key) => key !== "ideas").map((key) => COLUMN_DRAG + key)}
            strategy={horizontalListSortingStrategy}
          >
            <div className="flex min-h-0 items-start p-3" style={{ gap: COLUMN_GAP }}>
              {keys.map((key) => {
                const day = dayOfColumn(key)
                const heldOpen = near.heldOpen(key)
                if (heldOpen !== null && day !== null) {
                  return (
                    <div key={key} data-day-slot={key} className="flex shrink-0 items-start">
                      <FarDay id={key} day={day} date={dateOfDay(trip.startDate, day)} folded={folded.has(key)} minHeight={heldOpen} />
                    </div>
                  )
                }
                const cards = held
                  ? held.columns[key].flatMap((id) => byId.get(id) ?? [])
                  : (columns.get(key) ?? [])
                // Every card on the day, whatever the search or Filter hides.
                const wholeDay = whole.get(key) ?? []
                const total = wholeDay.length
                const dayDone = total > 0 && wholeDay.every((card) => card.done)
                const hidden = total - (columns.get(key)?.length ?? 0)
                const label = day === null ? "Ideas" : `Day ${day}`
                const date = day === null ? null : dateOfDay(trip.startDate, day)
                const gaps = held || !showGaps ? [] : gapsOf(cards)
                const pinButton =
                  day === null && !phone ? <PinIdeasButton pinned={ideasPinned} onPin={layout.setIdeasPinned} /> : null
                const column = (
                  <DayColumn
                    key={key}
                    id={key}
                    day={day}
                    date={date}
                    info={day === null ? null : dayInfo[day - 1]}
                    isToday={day !== null && day === today}
                    folded={!phone && folded.has(key)}
                    readOnly={readOnly}
                    // Every card on the day counts, whatever Filter is showing.
                    planned={day === null ? null : dayMinutes(all.filter((activity) => activity.day === day))}
                    fullWidth={phone}
                    count={total}
                    onFold={() => toggleFold(key)}
                    onMoveDay={(to) => {
                      if (day === null) return
                      // The Board, or a phone's one day, goes with the day to its new place, and back if it's refused.
                      layout.jumpTo(to)
                      void moveDay(day, to).then((ok) => (ok ? undefined : layout.jumpTo(day)))
                    }}
                    onSwapDay={(to) => (day === null ? undefined : swapDay(day, to))}
                    rainOn={(other) => (day === null ? null : rainFor(day, other))}
                    onCopyDay={(to) => {
                      if (day === null) return
                      // The Board moves to the day copied to, so the copies are in view (Travel polish 6, part 4).
                      void actions.copyDay(day, to).then((ok) => (ok ? layout.jumpTo(to) : undefined))
                    }}
                    dayDone={dayDone}
                    onMarkDone={() => void actions.markDone(wholeDay.map((card) => card.id), !dayDone)}
                    onBestOrder={() => (day === null ? undefined : void actions.bestOrder(day))}
                    onFillDay={() => (day === null ? undefined : onFillDay(day))}
                    onDayAdded={() => (day === null ? undefined : onDayAdded(day + 1))}
                    addButton={
                      readOnly ? pinButton : <>
                        {day === null ? ideasButton : null}
                        {pinButton}
                        {/* The tooltip and the New activity dropdown both hang from the one button. */}
                        <Tooltip>
                          {newActivity(
                            key,
                            day,
                            <TooltipTrigger asChild>
                              <Button type="button" variant="ghost" size="icon-sm" aria-label={`Add an activity to ${label}`}>
                                <PlusIcon className="size-4" />
                              </Button>
                            </TooltipTrigger>
                          )}
                          <TooltipContent>Add an activity to {label}</TooltipContent>
                        </Tooltip>
                      </>
                    }
                  >
                    {cards.length === 0 ? (
                      <p className="px-1 py-2 text-xs text-muted-foreground">
                        {hidden
                          ? `${hidden} hidden by the filter`
                          : day === null
                            ? "Places you might go. Drag them onto a day."
                            : "Nothing planned"}
                      </p>
                    ) : (
                      <>
                      <SortableContext items={cards.map((card) => card.id)} strategy={verticalListSortingStrategy}>
                        <ul className={cn("flex flex-col", compact ? "gap-1" : "gap-2")}>
                          {cards.map((card, index) => {
                            const gap = gaps.find((item) => item.afterId === card.id)
                            const next = cards[index + 1]
                            const extra = next && between && showGaps && !held ? between(card, next) : null
                            // A sight or meal on a public holiday may find it shut (More Travel features part 8), and a
                            // Must do card left in Ideas once the trip is on says so (part 4).
                            const builtin = typeOf(card, typesById)?.builtin
                            const warning =
                              hoursWarning(card.openingHours, date ? weekday(date) : null, card.startTime) ??
                              (day !== null && holidayOn?.(day) && (builtin === "sight" || builtin === "food")
                                ? HOLIDAY_WARNING
                                : null) ??
                              mustDoWarning(card, trip)
                            // A place shut all day offers the nearest open day (Travel features part 1); compact cards stay one line.
                            const openDay = compact || held || readOnly ? null : nearestOpenDay(card.openingHours, trip, day)
                            // An outdoor place on a very rainy day offers the driest day (More Travel features part 9).
                            const rainy = compact || held || readOnly || openDay !== null ? null : rainyDayMove(card, trip, forecast)
                            return (
                              <React.Fragment key={card.id}>
                                <BoardCard
                                  activity={card}
                                  locked={readOnly}
                                  dragged={held?.group.includes(card.id)}
                                  open={card.id === openActivityId}
                                  selecting={selecting}
                                  selected={selected.has(card.id)}
                                  onToggleSelected={() => onToggleSelected(card.id)}
                                  onOpen={() => openActivity(card.id)}
                                  onMenu={readOnly ? undefined : (at) => setMenu({ id: card.id, at })}
                                  onDone={readOnly ? undefined : () => actions.setField(card, { done: !card.done })}
                                  footer={
                                    openDay !== null && warning ? (
                                      <ClosedDayMove
                                        warning={warning}
                                        title={card.title}
                                        toDay={openDay}
                                        startDate={trip.startDate}
                                        onMove={() => void actions.moveTo(card, openDay)}
                                      />
                                    ) : rainy?.toDay ? (
                                      <ClosedDayMove
                                        warning={rainy.warning}
                                        title={card.title}
                                        toDay={rainy.toDay}
                                        startDate={trip.startDate}
                                        onMove={() => void actions.moveTo(card, rainy.toDay)}
                                      />
                                    ) : undefined
                                  }
                                >
                                  <ActivityCardContent
                                    activity={card}
                                    type={typeOf(card, typesById)}
                                    currency={trip.currency}
                                    compact={compact}
                                    roomForMenu
                                    warning={openDay !== null ? null : (warning ?? (rainy && !rainy.toDay ? rainy.warning : null))}
                                    // Rain at the card's own hour (Travel features 4, part 3); a place shut that day says that instead.
                                    rain={openDay !== null || held ? null : cardRainLine(card, forecast)}
                                    beenHere={beenHereById.get(card.id) ?? null}
                                  />
                                </BoardCard>
                                {gap || extra ? <GapLine gap={gap} extra={extra} /> : null}
                              </React.Fragment>
                            )
                          })}
                        </ul>
                      </SortableContext>
                      {hidden ? <p className="px-1 text-xs text-muted-foreground">{hidden} hidden by the filter</p> : null}
                      </>
                    )}
                  </DayColumn>
                )
                if (day === null && !phone) {
                  // Pinned, it stays at the board's left edge (Tyler, 27 Dec 2026: "so that when i drag the board, the
                  // sticky panel stays"), over a strip as tall as the board and as wide as the gaps beside it, so no
                  // day shows around it. On its right the strip fades out (Tyler, 27 Dec 2026: "add a gradient shadow
                  // effect here so that it the edge of the idea panel is not sharp"). It does most of its fading in the
                  // gap, so a day standing beside Ideas keeps its own edge.
                  return (
                    <div
                      key={key}
                      data-day-slot={near.on ? key : undefined}
                      {...(holdIdeas ? { [IDEAS_PINNED]: "" } : {})}
                      className={cn(
                        "flex shrink-0 items-start",
                        holdIdeas && "sticky left-0 z-10 -m-3 self-stretch p-3"
                      )}
                    >
                      {holdIdeas ? (
                        <div
                          aria-hidden
                          className="pointer-events-none absolute inset-y-0 -right-7 left-0 -z-10 bg-[linear-gradient(to_right,var(--card)_calc(100%-2.5rem),color-mix(in_oklab,var(--card)_45%,transparent)_calc(100%-1.75rem),color-mix(in_oklab,var(--card)_12%,transparent)_calc(100%-0.875rem),transparent)]"
                        />
                      ) : null}
                      {column}
                    </div>
                  )
                }
                return near.on ? (
                  <div key={key} data-day-slot={key} className="flex shrink-0 items-start">
                    {column}
                  </div>
                ) : (
                  column
                )
              })}
              {/* After the last day, a "+" that adds one more (Tyler, 3 Nov 2026: "Add an + icon here to add a day").
                  Not while empty days are hidden, since the new day would be one of them. */}
              {phone ? null : listed < showing.length ? (
                <MoreDays key={listed} listed={listed} setAsked={setAsked} />
              ) : readOnly || hideEmpty ? null : (
                <AddDayButton />
              )}
            </div>
          </SortableContext>
        </div>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
      </div>
      <DragOverlay>
        {heldActivity ? (
          <div aria-hidden className={cn(CARD_CLASS, "relative w-64 cursor-grabbing shadow-lg")}>
            {held && held.group.length > 1 ? <DragCount count={held.group.length} className="absolute -top-2 -right-2" /> : null}
            <ActivityCardContent
              activity={heldActivity}
              type={typeOf(heldActivity, typesById)}
              currency={trip.currency}
              compact={compact}
            />
          </div>
        ) : null}
      </DragOverlay>
      {menu && menuActivity ? (
        <CardMenu
          key={menu.id + menu.at.x + menu.at.y}
          at={menu.at}
          activity={menuActivity}
          days={trip.days}
          startDate={trip.startDate}
          actions={actions}
          massSelect={onMassSelect ? { on: selecting, onToggle: () => onMassSelect(menuActivity.id) } : undefined}
          onOpen={() => openActivity(menuActivity.id)}
          onClose={() => setMenu(null)}
        />
      ) : null}
    </DndContext>
  )
}

/**
 * Scrolls the board, and only the board, to a day's column, with the gap
 * between columns left before it so its outline shows whole. The browser's own
 * `scrollIntoView` scrolls everything around the board too, and pushed the
 * whole page left under the left menu (Tyler, 18 Dec 2026: "The trip page is
 * broken"). With `onlyIfCut`, a column already in view leaves the board where
 * it is. A day stops beside the pinned Ideas, never under it.
 */
function scrollBoardTo(area: HTMLElement | null, key: string, behavior: ScrollBehavior = "auto", onlyIfCut = false) {
  const viewport = area?.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]")
  const column = viewport?.querySelector<HTMLElement>(`[data-day-column="${key}"]`)
  if (!viewport || !column) return
  const box = viewport.getBoundingClientRect()
  const at = column.getBoundingClientRect()
  const pinned = pinnedIdeas(viewport)
  const isPinned = pinned?.contains(column)
  // The pinned Ideas ends with the gap that belongs before the day.
  const from = pinned && !isPinned ? pinned.getBoundingClientRect().right : box.left + COLUMN_GAP
  if (onlyIfCut && at.left >= from - COLUMN_GAP && at.right <= box.right && at.bottom > box.top) return
  viewport.scrollTo({
    // Pinned, Ideas is always at the edge, so going to it means the board's start.
    left: isPinned ? 0 : viewport.scrollLeft + at.left - from,
    // A short day scrolled off the top, after reading down a long one, comes back into view.
    top: at.bottom <= box.top ? 0 : viewport.scrollTop,
    behavior,
  })
}

/** The column a card is in, or the column itself when the pointer is over its empty space. */
function columnOf(columns: Record<string, string[]>, id: UniqueIdentifier) {
  const key = String(id)
  if (key in columns) return key
  return Object.keys(columns).find((column) => columns[column].includes(key)) ?? null
}

/**
 * "Closed on Mondays" with "Move to Tue", along the foot of a card whose
 * place is shut all day (Tyler, 3 Nov 2026: "Warning + Move button"), or
 * "Rain on Tue" with "Move to Thu" on an outdoor card on a very rainy day
 * (More Travel features part 9). The move is the board's usual one, with Undo.
 */
export function ClosedDayMove({
  warning,
  title,
  toDay,
  startDate,
  onMove,
}: {
  warning: string
  title: string
  toDay: number
  startDate: string | null
  onMove: () => void
}) {
  const date = dateOfDay(startDate, toDay)
  return (
    <>
      <span className="min-w-0 truncate text-xs text-destructive">{warning}</span>
      <Button
        type="button"
        variant="outline"
        size="xs"
        className="ml-auto shrink-0"
        aria-label={`Move ${title} to ${dayLabel(toDay, startDate)}`}
        onClick={onMove}
      >
        Move to {date ? formatDayDate(date).split(" ")[0] : `Day ${toDay}`}
      </Button>
    </>
  )
}

/** The thin line between two timed cards (task part 8): "1h 30m free", or how much they overlap. */
function GapLine({ gap, extra }: { gap: ReturnType<typeof gapsOf>[number] | undefined; extra: React.ReactNode }) {
  return (
    <li
      aria-hidden={!gap && !extra}
      className={cn(
        "flex items-center gap-2 px-1 text-xs",
        gap?.kind === "overlap" ? "text-destructive" : "text-muted-foreground"
      )}
    >
      <span className="h-px flex-1 bg-border" />
      {gap ? (gap.kind === "overlap" ? `Overlaps by ${formatMinutes(gap.minutes)}` : `${formatMinutes(gap.minutes)} free`) : null}
      {extra}
      <span className="h-px flex-1 bg-border" />
    </li>
  )
}

/** The pin between the bookmark and the "+" in Ideas' heading (Travel polish 8, part 3). It works with no signal too. */
function PinIdeasButton({ pinned, onPin }: { pinned: boolean; onPin: (pinned: boolean) => void }) {
  const label = pinned ? "Unpin Ideas" : "Pin Ideas"
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={label} onClick={() => onPin(!pinned)}>
          {pinned ? <PinOffIcon className="size-4" /> : <PinIcon className="size-4" />}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/** The day picker over a phone's one-day board: back and forward a day, with the day's name between. */
function PhoneDayPager({
  label,
  first,
  last,
  onStep,
}: {
  label: string
  first: boolean
  last: boolean
  onStep: (by: -1 | 1) => void
}) {
  return (
    <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button type="button" variant="outline" size="icon" aria-label="Day before" disabled={first} onClick={() => onStep(-1)}>
            <ChevronLeftIcon className="size-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Day before</TooltipContent>
      </Tooltip>
      <span className="text-sm font-medium" aria-live="polite">
        {label}
      </span>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button type="button" variant="outline" size="icon" aria-label="Day after" disabled={last} onClick={() => onStep(1)}>
            <ChevronRightIcon className="size-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Day after</TooltipContent>
      </Tooltip>
    </div>
  )
}

/** What a press on the board lands on that keeps its own meaning, so it never starts a pan. */
const NOT_EMPTY =
  "[data-activity-id], button, input, textarea, a, [role=button], [contenteditable], [aria-roledescription], [data-slot=scroll-area-scrollbar]"

/**
 * Dragging the board's empty space scrolls it sideways (task "Misc": "I want
 * to be able to drag empty space to go horizontal scroll"), the way a map
 * pans. Cards, buttons and a day's heading keep their own drag.
 */
function useDragToPan(area: React.RefObject<HTMLDivElement | null>) {
  const [panning, setPanning] = React.useState(false)
  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || event.pointerType === "touch") return
    const target = event.target
    if (!(target instanceof Element) || target.closest(NOT_EMPTY)) return
    const viewport = area.current?.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]")
    if (!viewport) return
    const startX = event.clientX
    const startLeft = viewport.scrollLeft
    let moved = false
    const move = (next: PointerEvent) => {
      const by = next.clientX - startX
      if (!moved && Math.abs(by) < 4) return
      if (!moved) {
        moved = true
        setPanning(true)
      }
      viewport.scrollLeft = startLeft - by
    }
    const stop = () => {
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", stop)
      window.removeEventListener("pointercancel", stop)
      setPanning(false)
    }
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", stop)
    window.addEventListener("pointercancel", stop)
  }
  return { panning, onPointerDown }
}

/** Marks the end of the days listed so far, and asks for more just before it comes into view. Made anew for each lot, so it asks again if it's still in view. */
function MoreDays({ listed, setAsked }: { listed: number; setAsked: (days: number) => void }) {
  const mark = React.useRef<HTMLSpanElement>(null)
  React.useEffect(() => {
    const onSeen = (entries: IntersectionObserverEntry[]) => {
      if (entries.some((entry) => entry.isIntersecting)) setAsked(listed + DAYS_AT_A_TIME)
    }
    const observer = new IntersectionObserver(onSeen, {
      root: mark.current!.closest("[data-radix-scroll-area-viewport]"),
      // Two days early, and however far down the board is scrolled.
      rootMargin: "100000px 536px",
    })
    observer.observe(mark.current!)
    return () => observer.disconnect()
  }, [listed, setAsked])
  return <span ref={mark} data-more-days="" aria-hidden className="h-px w-px shrink-0" />
}

/** The "+" after the last day's column: adds a day at the end of the trip, up to 365, when it says why it's off. */
function AddDayButton() {
  const { page, refresh } = useTrip()
  const { trip } = page
  const [run, busy] = useTripAction(getTravelErrorMessage)
  if (trip.days >= MAX_TRIP_DAYS) {
    return (
      <DisabledReason disabled reason={`A trip can have at most ${MAX_TRIP_DAYS} days`} className="h-fit shrink-0">
        <Button type="button" variant="ghost" size="icon" aria-label="Add a day" disabled>
          <PlusIcon className="size-4" />
        </Button>
      </DisabledReason>
    )
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Add Day ${trip.days + 1}`}
          disabled={busy}
          className="shrink-0"
          onClick={() =>
            void run(async () => {
              await addTripDay(trip.id, trip.days)
              await refresh()
            })
          }
        >
          {busy ? <Loader2Icon className="size-4 animate-spin" /> : <PlusIcon className="size-4" />}
        </Button>
      </TooltipTrigger>
      <TooltipContent>Add a day</TooltipContent>
    </Tooltip>
  )
}
