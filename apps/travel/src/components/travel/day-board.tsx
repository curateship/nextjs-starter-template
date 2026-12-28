import * as React from "react"
import {
  closestCenter,
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragMoveEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core"
import { horizontalListSortingStrategy, SortableContext } from "@dnd-kit/sortable"

import { ActivityCardContent, CARD_CLASS, RenameBox, restOf } from "@/components/travel/activity-card"
import type { BoardActions } from "@/components/travel/board-actions"
import { AddDayButton, AddToDayMenu, ClosedDayMove, GapLine, PhoneDayPager, PinIdeasButton } from "@/components/travel/day-board-parts"
import type { SuggestAt } from "@/components/travel/suggest-time-dialog"
import { useSharedDescriptions } from "@/components/travel/use-shared-descriptions"
import { useSaveDayHours } from "@/components/travel/day-hours-view"
import type { BoardLayout } from "@/components/travel/use-board-layout"
import type { TickedDays } from "@/components/travel/use-selected-days"
import { useDropped } from "@/components/travel/use-dropped"
import { TimeBlockCards, type BlockPlace } from "@/components/travel/time-blocks"
import { useNearDays } from "@/components/travel/use-near-days"
import { BoardCard, DragCount } from "@/components/travel/board-card"
import { CardMenu } from "@/components/travel/card-menu"
import { COLUMN_DRAG, COLUMN_GAP, DayColumn, FarDay } from "@/components/travel/day-column"
import { FROM_TIME, type NewActivity } from "@/components/travel/new-activity"
import { PartHeading, partWords, readPartDrag, usePartMenu, type PartOfDay } from "@/components/travel/day-parts"
import { DayEdgeGrip, PickedTime, TimeRun } from "@/components/travel/day-times"
import { useMovedRepeat } from "@/components/travel/repeat-actions"
import { useRepeatMenu } from "@/components/travel/repeat-menu"
import { DoneRepeats } from "@/components/travel/done-repeats"
import { OverlapLine } from "@/components/travel/overlap-line"
import { NOT_EMPTY, useBoardPress } from "@/components/travel/use-board-press"
import { useDayPlan } from "@/components/travel/use-day-plan"
import { useCardEdges } from "@/components/travel/use-card-edges"
import { useDayEdges } from "@/components/travel/use-day-edges"
import { timeUnder, useDayTimes, type DayTime } from "@/components/travel/use-day-times"
import { useNearPointer } from "@/components/travel/use-near-pointer"
import { typeOf, useTrip } from "@/components/travel/trip-context"
import { TimeMenu, TypeOnTime } from "@/components/travel/type-on-time"
import { useDayLabel } from "@/components/travel/use-day-label"
import { useTripAction } from "@/components/travel/use-trip-action"
import { WeekMark } from "@/components/travel/week-mark"
import { WeeklyCards } from "@/components/travel/weekly-cards"
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area"
import { moveTripDay, swapTripDays } from "@/lib/api/travel/days"
import type { Activity } from "@/lib/api/travel/trips"
import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"
import { useBlankSpaceDoubleClick } from "@/lib/layout/panel-collapse"
import type { CardPart } from "@/lib/travel/card-parts"
import { boardColumns, columnKey, dayOfColumn, draggedCards, formatTime, gapsOf, minutesOf, placeCards, withRepeats } from "@/lib/travel/board"
import { dayBar } from "@/lib/travel/day-bar"
import { timeOfMinutes } from "@/lib/travel/day-hours"
import { boardRows, type BoardRow } from "@/lib/travel/day-parts"
import { cardsOfRow, clashes, dayRows, freeTimes, hoursOfTrip, savedOrder, takenSpan, type DayEdge, type DayHours } from "@/lib/travel/day-times"
import { dropTimes, fineOverlap, isFine, keepsTime, leftLine, overlapFixes } from "@/lib/travel/move-times"
import { landingColumn } from "@/lib/travel/landing"
import { foundRepeats, isRepeatCard, readRunId, type DrawnCard, type RepeatCard } from "@/lib/travel/repeat-cards"
import { boardMayRun, columnAt, IDEAS_PINNED, PIN_MIN_WIDTH, pinnedIdeas, targetsBesidePin } from "@/lib/travel/pinned-ideas"
import { useSwipe } from "@/lib/travel/swipe"
import { dateOfDay, todaysDay, weekday } from "@/lib/travel/dates"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { DAY_PARTS, PART_STARTS } from "@/lib/travel/rules"
import { hoursWarning, nearestOpenDay } from "@/lib/travel/hours"
import { mustDoWarning } from "@/lib/travel/must-do"
import { cardRainLine, rainyDayMove } from "@/lib/travel/rainy-day"
import type { OwnTime } from "@/lib/travel/repeat-rules"
import { nthWords } from "@/lib/travel/repeat-words"
import { HOLIDAY_WARNING } from "@/lib/travel/weather"
import { areasOf, spotsByDay } from "@/lib/travel/day-area"
import { dayAfterMove, dayInfoAfterMove, dayInfoAfterSwap, daysShowing, placeSwap, staysOnItsDay, weekAway } from "@/lib/travel/trip-days"
import { usePhone } from "@/lib/travel/use-phone"
import { weekMarks } from "@/lib/travel/week-marks"
import { beenHereText } from "@/lib/travel/been-here"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/**
 * The card held, every card the drag moves, the column it is over and the free time there, in minutes. `order` is that
 * column with the card where the pointer has it, or null when letting go would leave it as it is.
 */
type Held = { id: string; group: string[]; over: string | null; order: string[] | null; time: number | null }
/**
 * The repeat held, the day it would land on and the free time there it is over, in minutes (Travel features 9, part
 * 13). One of so many times a week goes to any day; any other stays on its own.
 */
type HeldRepeat = { card: RepeatCard; day: number | null; over: number | null }
/** The part of a day held by its heading, and its words (Travel features 9, part 65). */
type HeldPart = PartOfDay & { words: string }
/** A day's lines, and every card among them, the ones in a folded part too. */
type Lines = { rows: readonly BoardRow<Activity | RepeatCard>[]; cards: readonly (Activity | RepeatCard)[] }
const NO_REPEATS: readonly RepeatCard[] = []

const NONE_TICKED: ReadonlySet<string> = new Set()

/** The board lists this many days, and this many more each time its end comes near. */
const DAYS_AT_A_TIME = 7
/** How many of the days showing to list so this column is among them. */
const listedWith = (showing: readonly number[], key: string) => {
  const upTo = showing.filter((day) => day <= (dayOfColumn(key) ?? 1)).length
  return Math.ceil(Math.max(1, upTo) / DAYS_AT_A_TIME) * DAYS_AT_A_TIME
}

const NO_IDS: readonly string[] = []

/**
 * The room between a day's lines. Two cards in a row have the 9px that is at a card's sides, the day's padding and its
 * border (Tyler, 27 Dec 2026: "gap should be the size spacing as the left and right panel inner padding").
 */
const LINE_GAPS = {
  compact: "gap-1 [&>:is([data-blocks],[data-activity-id])+:is([data-blocks],[data-activity-id])]:mt-[5px]",
  full: "gap-2 [&>:is([data-blocks],[data-activity-id])+:is([data-blocks],[data-activity-id])]:mt-px",
}

/** A card let go between two others, on no time. */
const NO_TIMES = { times: undefined, line: null }
const spansOf = (cards: readonly DrawnCard[]) => cards.flatMap((card) => takenSpan(card) ?? [])
const freeOn = (cards: readonly DrawnCard[], hours: DayHours) => freeTimes(spansOf(cards), hours)

const isActivity = (card: Activity | RepeatCard): card is Activity => !isRepeatCard(card)

const isColumnDrag = (id: UniqueIdentifier) => String(id).startsWith(COLUMN_DRAG)

/**
 * The trip's days as a board (Tyler, 2 Nov 2026: "Col 1 is day 1, col 2 is
 * day 2 etc.. and each day cards is activities for each day"), with an Ideas
 * column before Day 1 for places not on a day yet. Cards drag between columns
 * and up and down inside one, the way Project's board does
 * (`task-board.tsx`); each move saves the column's new order in one go. The day
 * a card is held over lists its times, and letting go on one gives the card
 * that time (Travel features 9, parts 49 and 50). A day drags by its heading. A stay of several nights is one
 * card on its check-in day (Tyler, 2 Nov 2026). Dragging a ticked card moves
 * every ticked card, in one save (Travel features 6, part 6). It lists seven
 * days, and seven more as it is scrolled across (Tyler, 19 Dec 2026), and
 * leaves out empty days when Filter says so (Travel features 8, part 8), and
 * past ones when the header's ⋮ does. Each day lists its free half hours, and
 * clicking one adds an activity there, until Hide times in the same ⋮ (Travel
 * features 9, part 1), under a heading for each part of the day, which folds
 * it and drags its activities to another day (parts 65 and 87). A repeat is drawn on every day it runs, among the cards
 * and never one of them: it isn't counted, ticked or dragged to another day,
 * and a day with only repeats is still empty (Travel features 9, part 11).
 */
export function DayBoard({
  activities: shown,
  repeats: shownRepeats = NO_REPEATS,
  weekly = NO_REPEATS,
  slimRepeats = true,
  newActivity,
  actions,
  compact,
  hiddenParts,
  selecting,
  selected,
  onToggleSelected,
  tickedDays,
  onMassSelect,
  layout,
  showGaps,
  hideEmpty = false,
  foundDays,
  pickedDays,
  between,
  ideasButton,
  onFillDay,
  onSuggest,
  onDayAdded,
  holidayOn,
  forecast = [],
}: {
  /** The activities shown, after any filter. */
  activities: Activity[]
  /** The repeats shown, on each day they run, after any filter. */
  repeats?: readonly RepeatCard[]
  /** The repeats of so many times a week, which wait in Ideas (Travel features 9, part 117). */
  weekly?: readonly RepeatCard[]
  /** Repeats take one line each (Travel features 9, part 21). */
  slimRepeats?: boolean
  /** The New activity dropdown, opened from a column's "+" already set to its day, or from one of its times. */
  newActivity: NewActivity
  actions: BoardActions
  compact: boolean
  /** What the cards leave out (Travel features 9, part 99). */
  hiddenParts?: ReadonlySet<CardPart>
  selecting: boolean
  selected: ReadonlySet<string>
  onToggleSelected: (id: string) => void
  /** The days ticked under Select (Travel features 9, part 149). They let go when a day moves or swaps, being ticked by number. */
  tickedDays?: TickedDays
  /** Mass select on or off from a card's right-click, that card ticked as it comes on. */
  onMassSelect?: (tickId?: string) => void
  /** Folded days and the hidden Ideas column, shared with the header's buttons. */
  layout: BoardLayout
  /** Off while a filter hides cards, since the time between two shown cards isn't free (task part 17). */
  showGaps: boolean
  /** Filter's Empty days is on Hide (Travel features 8, part 8). */
  hideEmpty?: boolean
  /** The days a search found by their description alone (Travel features 9, part 107). */
  foundDays?: ReadonlySet<number>
  /** The days Free time and Weekday in Filter leave, or null with neither set (Travel features 9, parts 141 and 142). */
  pickedDays?: ReadonlySet<number> | null
  /** Something more for the line between two cards, such as the travel time (task part 43), handed to `line` to draw. */
  between?: (first: Activity, next: Activity, line: (extra: React.ReactNode) => React.ReactNode) => React.ReactNode
  /** Beside the Ideas column's "+": add from saved places (task part 41). */
  ideasButton?: React.ReactNode
  /** A day's Fill this day (More Travel features part 6). */
  onFillDay: (day: number) => void
  /** Suggest something, from a time's right-click (Travel features 9, part 152). */
  onSuggest?: (at: SuggestAt) => void
  /** Shows the day Add a day after just made (Travel polish 8, part 4). */
  onDayAdded: (day: number) => void
  /** Whether a day is a public holiday at the destination (More Travel features part 8). */
  holidayOn?: (day: number) => boolean
  /** Each day's chance of rain, for moving outdoor cards off a rainy day (More Travel features part 9). */
  forecast?: readonly { day: number; area?: number; rain: number | null; hourlyRain?: readonly (number | null)[] }[]
}) {
  const dayLabel = useDayLabel()
  const { page, repeats, typesById, refresh, openActivity, openActivityId, landOn, readOnly } = useTrip()
  const { trip } = page
  const [run] = useTripAction(getTravelErrorMessage)
  const { folded, ideasHidden, ideasPinned } = layout
  const [menu, setMenu] = React.useState<{ id: string; at: { x: number; y: number } } | null>(null)
  const [renaming, setRenaming] = React.useState<string | null>(null)
  const phone = usePhone()
  // Every card on the trip, the ones just dropped already in their new places.
  const { activities: placed, dayInfo, hold } = useDropped(page)
  const { pulled: pulledCard, grab: grabCard, asPulled } = useCardEdges()
  const all = React.useMemo(() => placed.map(asPulled), [asPulled, placed])
  const shared = useSharedDescriptions(dayInfo, hold)
  const activities = React.useMemo(() => {
    const ids = new Set(shown.map((activity) => activity.id))
    return all.filter((activity) => ids.has(activity.id))
  }, [all, shown])
  const columns = React.useMemo(() => boardColumns(trip.days, activities), [activities, trip.days])
  // What a day really holds while the search or Filter hides some.
  const whole = React.useMemo(() => boardColumns(trip.days, all), [all, trip.days])
  /** Whether a column lists its times: the header's ⋮ says so for every day, and a day's own for that one. */
  const { showsTimes } = layout
  const timesOn = React.useCallback((key: string) => key !== "ideas" && showsTimes(dayOfColumn(key)!), [showsTimes])
  // Each day's free times, from every card on it, so a card the search or Filter hides still holds its time.
  const plan = useDayPlan()
  // The hours go with a day the moment it is dragged, as its description does.
  const hours = React.useMemo(() => hoursOfTrip({ ...trip, dayInfo }), [dayInfo, trip])
  const [saveHours] = useSaveDayHours()
  const { pulled, grab: grabEdge } = useDayEdges(({ day, edge, minutes }) =>
    saveHours(day, day, { [edge === "start" ? "from" : "to"]: timeOfMinutes(minutes % (24 * 60)) })
  )
  /** The hours a day lists its times in: its own, with the end of them being pulled. */
  const listedHours = React.useCallback(
    (key: string): DayHours => {
      const day = dayOfColumn(key)
      const own = hours.on(day)
      return pulled && pulled.day === day ? { ...own, [pulled.edge]: pulled.minutes } : own
    },
    [hours, pulled]
  )
  const { actions: repeatActions, openMenu: openRepeatMenu, menu: repeatMenu } = useRepeatMenu()
  const [heldRepeat, setHeldRepeat] = React.useState<HeldRepeat | null>(null)
  const { asMoved: asDropped, move: moveRepeat } = useMovedRepeat(repeatActions)
  const asMoved = React.useCallback((card: RepeatCard) => asPulled(asDropped(card)), [asDropped, asPulled])
  const drawnRepeats = React.useMemo(() => {
    const byDay = new Map<number, RepeatCard[]>()
    for (const card of shownRepeats) byDay.set(card.day!, [...(byDay.get(card.day!) ?? []), asMoved(card)])
    return byDay
  }, [asMoved, shownRepeats])
  // The repeats whose time isn't free on a day, the ones a filter hides too. One that can be booked over takes none.
  const busyRepeats = React.useCallback(
    (key: string) => {
      const day = dayOfColumn(key)
      if (day === null) return NO_REPEATS
      return repeats
        .on(day)
        .filter((card) => !card.repeat.bookOver && card.id !== heldRepeat?.card.id)
        .map(asMoved)
    },
    [asMoved, heldRepeat?.card.id, repeats]
  )
  /** The free times of a day that a repeat could give up, with its name (Travel features 9, part 129). */
  const besideOn = (day: number, times: readonly number[]) => {
    const open = repeats.on(day).filter((card) => card.repeat.bookOver && card.id !== heldRepeat?.card.id)
    return times
      .flatMap((minutes) => {
        const card = open.find((each) => clashes({ start: minutes, end: minutes + 1 }, spansOf([asMoved(each)])))
        return card ? `${minutes} ${card.title}` : []
      })
      .join("\n")
  }
  const free = React.useMemo(
    () => new Map([...whole].flatMap(([key, cards]) => (timesOn(key) ? [[key, freeOn([...cards, ...busyRepeats(key)], listedHours(key))]] : []))),
    [busyRepeats, listedHours, timesOn, whole]
  )
  /** With the times hidden, only the day something is held over lists them (Travel features 9, part 50). */
  const listsTimes = (key: string) =>
    key !== "ideas" && (timesOn(key) || held?.over === key || (heldRepeat !== null && columnKey(heldRepeat.day) === key))
  /** The time taken on a day by what isn't being dragged. */
  const takenBeside = (key: string, moving: readonly string[]) =>
    spansOf([...(whole.get(key) ?? []), ...busyRepeats(key)].filter((card) => !moving.includes(card.id)))
  /** On a day that lists its times a card is as tall as the ones it takes, which a repeat that can be booked over leaves listed. */
  const fills = (card: Activity | RepeatCard) => !isRepeatCard(card) || !card.repeat.bookOver
  /** A column from the top: its cards, with its free times between them while they show. */
  const linesOf = (key: string, columnCards: readonly Activity[]): Lines => {
    const day = dayOfColumn(key) ?? 0
    // Done today, they are one line at the day's foot. A search shows them where they are.
    const own = (drawnRepeats.get(day) ?? NO_REPEATS).filter((card) => !foldsAway(card))
    if (!listsTimes(key)) {
      const cards = withRepeats(columnCards, own)
      return { cards, rows: cards.map((card) => ({ kind: "card", part: -1, card })) }
    }
    // The cards held leave their times free on every day, so one can go to the half hour after its own.
    const moving = held?.group ?? NO_IDS
    const cached = free.get(key)
    const untouched = cached && !(whole.get(key) ?? []).some((card) => moving.includes(card.id))
    const inHours = listedHours(key)
    const showing = timesOn(key)
    const rows = dayRows<Activity | RepeatCard>(
      [...columnCards, ...own],
      untouched ? cached : freeTimes(takenBeside(key, moving), inHours),
      // The day a card is held over lists its times alone.
      showing ? { edges: readOnly ? undefined : inHours, byPart: true, fills } : {}
    )
    const cards = rows.flatMap((row) => cardsOfRow(row))
    if (!showing) return { cards, rows }
    return {
      cards,
      rows: boardRows(rows, {
        hours: inHours,
        taken: takenBeside(key, moving),
        // An end of the day is being pulled, so what it adds shows.
        isFolded: (part) => pulled?.day !== day && layout.isPartFolded(day, part),
        keep: dayTimes.boxes.flatMap((box) => (box.day === day ? box.minutes : [])),
      }),
    }
  }
  /** Today's repeats fold away as they are ticked Done (Travel features 9, part 133). */
  const foldsAway = (card: RepeatCard) => card.done && card.day === today && card.onDays === undefined
  const dayTimes = useDayTimes((day, startTime, more) => newActivity.open(FROM_TIME, day, startTime, more))
  const gapFrom = (card: Activity | RepeatCard) => (readOnly ? null : (takenSpan(card)?.end ?? null))
  const byId = React.useMemo(() => new Map(activities.map((activity) => [activity.id, activity])), [activities])
  const beenHereById = React.useMemo(
    () => new Map(page.beenHere.map((visit) => [visit.activityId, beenHereText(visit)])),
    [page.beenHere]
  )
  const today = todaysDay(trip)
  // The days there are columns for. A card held still counts on the day it came from, so that day hides once the
  // card is let go and not during the drag.
  const showing = daysShowing(trip.days, [...activities, ...foundRepeats(shownRepeats)], { hideEmpty, hidePast: layout.pastHidden, today, foundDays, picked: pickedDays })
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
  const [heldPart, setHeldPart] = React.useState<HeldPart | null>(null)
  const partMenu = usePartMenu(layout)
  function setHeld(next: Held | null) {
    heldRef.current = next
    setHeldState(next)
  }
  // A drag starts after 8px, so a click still opens the card. With no signal each card and day is set not to drag.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }))
  const dndId = React.useId()
  const nearPointer = useNearPointer()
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
  /** A phone's day goes on by seven, from Ideas too, which is before Day 1. */
  const stepWeek = (by: -1 | 1) => {
    const to = weekAway(showing, (shownPhoneKey && dayOfColumn(shownPhoneKey)) || 0, by)
    if (to !== undefined) setPhoneKey(columnKey(to))
  }
  const marks = weekMarks(phone ? [] : showing, trip.startDate)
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
  const press = useBoardPress(panArea, {
    endOf: ({ day, minutes }: DayTime) => {
      const next = spansOf([...(whole.get(columnKey(day)) ?? []), ...busyRepeats(columnKey(day))]).filter((span) => span.start > minutes)
      const { end, gap } = listedHours(columnKey(day))
      const folded = DAY_PARTS.filter((part) => PART_STARTS[part] > minutes && layout.isPartFolded(day, part))
      return Math.min(end, ...next.map((span) => span.start - gap), ...folded.map((part) => PART_STARTS[part]))
    },
    onPulled: ({ day, minutes, to }, row) =>
      dayTimes.form({ day, minutes, row, box: row.getBoundingClientRect() }, { durationMinutes: to - minutes }),
  })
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
  const pointer = React.useRef<{ x: number; y: number } | null>(null)
  const collisionDetection = React.useCallback<CollisionDetection>((args) => {
    pointer.current = args.pointerCoordinates
    // A repeat lands on a time of its own day, which is read off the page and never off what it is over.
    if (readRunId(String(args.active.id))) return []
    const isPart = readPartDrag(args.active.id) !== null
    if (isColumnDrag(args.active.id)) {
      return closestCenter({
        ...args,
        droppableContainers: args.droppableContainers.filter((container) => isColumnDrag(container.id)),
      })
    }
    const cards = {
      ...args,
      droppableContainers: args.droppableContainers.filter(
        (container) =>
          !isColumnDrag(container.id) &&
          !String(container.id).endsWith("-fixed") &&
          // Half a day goes to another day, and never to Ideas.
          !(isPart && container.id === "ideas")
      ),
    }
    const ideas = pinnedIdeas(panArea.current)
    const targets = ideas ? targetsBesidePin(cards, ideas) : cards
    // The day a card is held over lists its times and grows, so it is the day under the pointer that counts, and
    // never the nearest corner, which is often the day beside it.
    return columnAt(targets)
  }, [])
  const [autoScroll] = React.useState(() => ({
    canScroll: (box: Element) => !(box instanceof HTMLElement) || heldRef.current === null || boardMayRun(box, pointer.current?.x ?? null),
  }))

  function handleDragStart(event: DragStartEvent) {
    near.setDragging(true)
    nearPointer.grab(event)
    if (isColumnDrag(event.active.id)) return
    const part = readPartDrag(event.active.id)
    if (part) {
      const moving = movingWith(part)
      setHeldPart({ ...part, words: partWords({ part: part.part, folded: true, count: moving.length, free: 0 }) })
      return
    }
    const repeat = [...shownRepeats, ...weekly].find((card) => card.id === event.active.id)
    if (repeat) {
      setHeldRepeat({ card: repeat, day: repeat.day, over: null })
      return
    }
    setHeld({
      id: String(event.active.id),
      group: draggedCards(columns, selecting ? selected : NONE_TICKED, String(event.active.id)),
      over: null,
      order: null,
      time: null,
    })
  }

  /**
   * A card held over a day is over one of its free times, or goes under the last card above the pointer. The day keeps
   * its lines as they are, or the time under the pointer would move out from under it.
   */
  function handleDragMove({ active, over }: DragMoveEvent) {
    if (heldPart) return
    if (heldRepeat) {
      const day = heldRepeat.card.run ? heldRepeat.card.day : over && dayOfColumn(String(over.id))
      const column = panArea.current?.querySelector(`[data-day-column="${columnKey(day)}"]`)
      const time = pointer.current && day !== null ? timeUnder(column, pointer.current) : null
      if (time !== heldRepeat.over || day !== heldRepeat.day) setHeldRepeat({ ...heldRepeat, day, over: time })
      return
    }
    const current = heldRef.current
    const to = over && String(over.id)
    if (!current || !to || !columns.has(to)) return
    const column = panArea.current?.querySelector(`[data-day-column="${to}"]`)
    const time = pointer.current && timeUnder(column, pointer.current)
    const drawn = [...(column?.querySelectorAll<HTMLElement>("li[data-activity-id]:not([data-repeat])") ?? [])]
    const were = idsIn(to)
    const ids = were.filter((id) => id !== active.id)
    const others = drawn.filter((card) => card.dataset.activityId !== active.id)
    const above = others.filter((card) => middleOf(card) < (pointer.current?.y ?? 0)).at(-1)?.dataset.activityId
    // A folded day draws no cards, so a card let go there goes last.
    const at = others.length === 0 ? ids.length : above ? ids.indexOf(above) + 1 : 0
    const next = [...ids.slice(0, at), String(active.id), ...ids.slice(at)]
    const order = ids.length < were.length && landingOrder(next, to) === landingOrder(were, to) ? null : next
    if (to === current.over && time === current.time && order?.join() === current.order?.join()) return
    setHeld({ ...current, over: to, order, time })
  }

  const idsIn = (key: string) => (columns.get(key) ?? []).map((card) => card.id)
  /** The order a column's cards are saved in. */
  const orderIn = (ids: readonly string[], key: string) => savedOrder(ids.flatMap((id) => byId.get(id) ?? []), dayOfColumn(key))
  const landingOrder = (ids: readonly string[], key: string) => orderIn(ids, key).join()

  /** The cards a part of a day takes to another one with it: what shows under its heading, but for the ones that stay on their day. */
  const movingWith = ({ day, part }: PartOfDay) =>
    dayRows<Activity | RepeatCard>([...(columns.get(columnKey(day)) ?? []), ...(drawnRepeats.get(day) ?? NO_REPEATS)], [], { fills })
      .flatMap((row) => (DAY_PARTS[row.part] === part ? cardsOfRow(row) : []))
      .filter(isActivity)
      .filter((card) => !staysOnItsDay({ nights: card.nights, builtin: typeOf(card, typesById)?.builtin ?? null }))

  /** Half a day let go on another one: its cards keep their times, and one that lands on another sits beside it. */
  function dropPart(from: PartOfDay, day: number | null) {
    const group = movingWith(from).map((card) => card.id)
    const first = byId.get(group[0])
    if (day === null || day === from.day || !first) return
    const key = columnKey(day)
    const ids = orderIn([...idsIn(key), ...group], key)
    const cards = placeCards(all, first.id, day, ids, group)
    if (cards) hold({ cards }, () => actions.moveTo(first, day, ids, group))
  }

  /** Moves a whole day, from a drag of its heading or its ⋮: the cards go at once, and come back if the save is refused. */
  function moveDay(from: number, to: number) {
    tickedDays?.clear()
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
    tickedDays?.clear()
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

  /**
   * A repeat let go on a free time of its day has that time on that day alone, and nothing is asked (Travel features
   * 9, part 13). One from Ideas is put on the day it was let go on.
   */
  function dropRepeat({ card, day, over }: HeldRepeat) {
    setHeldRepeat(null)
    if (!card.run) {
      if (day !== null) void repeatActions.addTo(card.repeat, day, over === null ? null : timeOfMinutes(over))
      return
    }
    if (over === null || timeOfMinutes(over) === card.startTime) return
    if (keepsTime(card)) showErrorToast(leftLine([card], new Map())!)
    else moveRepeat(card, { startTime: timeOfMinutes(over), durationMinutes: card.durationMinutes })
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
    if (heldRepeat) {
      dropRepeat(heldRepeat)
      return
    }
    if (heldPart) {
      setHeldPart(null)
      dropPart(heldPart, over && dayOfColumn(String(over.id)))
      return
    }
    const state = heldRef.current
    setHeld(null)
    const activity = byId.get(String(active.id))
    if (!state?.over || !activity || !over) return
    const key = state.over
    const day = dayOfColumn(key)
    const ids = orderIn(state.order ?? idsIn(key), key)
    const dropped = state.group.flatMap((id) => byId.get(id) ?? [])
    const { times, line } = state.time === null ? NO_TIMES : dropTimes(dropped, state.time, takenBeside(key, state.group), hours.on(day).end)
    const cards = placeCards(all, activity.id, day, ids, state.group, times)
    if (cards) hold({ cards }, () => actions.moveTo(activity, day, ids, state.group, times))
    if (line) showErrorToast(line)
  }

  /** "Overlaps by 30m" under the earlier of two, unless it was said to be fine. The time of a locked one stays as it is. */
  function overlapBetween(key: string, earlier: Activity | RepeatCard, later: Activity | RepeatCard, minutes: number) {
    const [first, second] = [takenSpan(earlier), takenSpan(later)]
    if (isFine(later, earlier) || !first || !second) return null
    const fixes = overlapFixes(first, second, takenBeside(key, [earlier.id, later.id]), hours.on(dayOfColumn(key)))
    const overlapOk = fineOverlap(later, earlier)
    return (
      <OverlapLine
        minutes={minutes}
        earlier={earlier.title}
        later={later.title}
        moveTo={later.locked ? null : fixes.moveTo}
        endAt={earlier.locked ? null : fixes.endAt}
        onMove={(to) => retime(later, { startTime: timeOfMinutes(to) })}
        onEnd={(at) => retime(earlier, { durationMinutes: at - first.start })}
        onFine={
          readOnly
            ? undefined
            : () =>
                void (isRepeatCard(later)
                  ? repeatActions.setDays(later.repeat.id, [later.run!], { overlapOk })
                  : actions.setField(later, { overlapOk }))
        }
      />
    )
  }

  const renameProps = (card: DrawnCard) => ({
    renaming: renaming === card.id,
    onRename: readOnly ? undefined : () => setRenaming(card.id),
  })
  /** The box over a name that was double-clicked. A repeat's name is the same on every day. */
  const nameBoxOf = (card: Activity | RepeatCard) =>
    renaming === card.id ? (
      <RenameBox
        title={card.title}
        onSave={(title) =>
          isRepeatCard(card)
            ? repeatActions.save({ repeatId: card.repeat.id, fromDay: null, patch: { title } })
            : actions.setField(card, { title })
        }
        onClose={() => setRenaming(null)}
      />
    ) : undefined

  /** New times for one card or one day of a repeat, drawn at once. */
  function retime(card: Activity | RepeatCard, time: Partial<OwnTime>) {
    if (isRepeatCard(card)) moveRepeat(card, { startTime: card.startTime, durationMinutes: card.durationMinutes, ...time })
    else hold({ cards: new Map([[card.id, time]]) }, () => actions.setField(card, time))
  }

  const dragging = Boolean(held || heldRepeat || heldPart)
  const menuActivity = menu ? byId.get(menu.id) : undefined
  const heldActivity = held ? byId.get(held.id) : undefined
  // The times the place of what is held is shut on a day are faint (Travel features 9, part 51).
  const inHand = heldRepeat?.card ?? heldActivity
  const shutOn = (times: readonly number[], date: string | null) =>
    inHand?.openingHours && date
      ? times.filter((minutes) => hoursWarning(inHand.openingHours, weekday(date), timeOfMinutes(minutes))).join()
      : undefined
  // The time letting go would give: the one under the pointer, or a card's own when it is over none.
  const ownTime = held?.group.length === 1 && heldActivity?.startTime && !heldActivity.nights ? minutesOf(heldActivity.startTime) : null
  const overOn = (day: number | null) =>
    heldRepeat ? (heldRepeat.day === day ? heldRepeat.over : null) : held?.over === columnKey(day) ? (held.time ?? ownTime) : null
  /** Which card a held one with no time goes beside in a column, and on which side. Null when it goes by its time, or beside none. */
  function dropLine(key: string) {
    if (!held?.order || !heldActivity) return null
    const cards = orderIn(held.order, key).flatMap((id) => byId.get(id) ?? [])
    const drawn = key === "ideas" ? cards : dayRows(cards, []).flatMap((row) => (row.kind === "card" ? row.card : []))
    const at = drawn.indexOf(heldActivity)
    const alike = (card: Activity | undefined) =>
      card && (key === "ideas" || (!card.startTime && !heldActivity.startTime && card.dayPart === heldActivity.dayPart)) ? card.id : null
    const [above, below] = [alike(drawn[at - 1]), alike(drawn[at + 1])]
    return above ? { id: above, side: "after" as const } : below ? { id: below, side: "before" as const } : null
  }

  return (
    <DndContext
      id={dndId}
      sensors={sensors}
      collisionDetection={collisionDetection}
      autoScroll={autoScroll}
      onDragStart={handleDragStart}
      onDragMove={handleDragMove}
      onDragEnd={handleDragEnd}
      onDragCancel={() => {
        near.setDragging(false)
        setHeld(null)
        setHeldRepeat(null)
        setHeldPart(null)
      }}
    >
      {phone && shownPhoneKey ? (
        <PhoneDayPager
          label={shownPhoneKey === "ideas" ? "Ideas" : dayLabel(dayOfColumn(shownPhoneKey)!, trip.startDate, today)}
          first={phoneAt === 0}
          last={phoneAt === allKeys.length - 1}
          onStep={step}
          onStepWeek={stepWeek}
        />
      ) : null}
      {/* The whole board area, empty space under the columns included, drags sideways. */}
      <div
        ref={panArea}
        // An open hand over empty space says it drags; a closed one while it does (Tyler, 3 Nov 2026).
        className={cn("flex min-h-0 flex-1 flex-col", phone ? undefined : press.panning ? "cursor-grabbing select-none" : "cursor-grab")}
        onPointerDown={phone ? undefined : press.onPointerDown}
        onDoubleClick={phone ? undefined : onDoubleClick}
        {...dayTimes.boardProps}
      >
      {/* The room above is a day's heading, which stays over the cards, so one reached with the keyboard is never under it. */}
      <ScrollArea className="min-h-0 flex-1" viewportClassName="h-full scroll-pt-20">
        <div
          // Isolated, so the pinned Ideas is over the days and still under the scroll bar and the corner's buttons.
          className={cn("relative isolate", phone ? "w-full" : "w-max min-w-full")}
          {...(phone ? swipe : {})}
        >
          <SortableContext
            items={keys.filter((key) => key !== "ideas").map((key) => COLUMN_DRAG + key)}
            strategy={horizontalListSortingStrategy}
          >
            {/* On a phone the last line can be scrolled clear of the corner's buttons. */}
            <div className={cn("flex min-h-0 items-start p-3", phone && "pb-16")} style={{ gap: COLUMN_GAP }}>
              {keys.map((key) => {
                const day = dayOfColumn(key)
                const heldOpen = near.heldOpen(key)
                const week = day === null ? undefined : marks.get(day)
                const mark = week ? <WeekMark key={`week-${key}`} words={week} /> : null
                // A folded day's strip stays in view down a long board, so its slot is as tall as the board.
                const slot = cn("flex shrink-0 items-start", folded.has(key) && "self-stretch")
                if (heldOpen !== null && day !== null) {
                  return (
                    <React.Fragment key={key}>
                      {mark}
                      <div data-day-slot={key} className={slot}>
                        <FarDay
                          id={key}
                          day={day}
                          date={dateOfDay(trip.startDate, day)}
                          folded={folded.has(key)}
                          minHeight={folded.has(key) ? 0 : heldOpen}
                        />
                      </div>
                    </React.Fragment>
                  )
                }
                const { rows, cards: drawn } = linesOf(key, columns.get(key) ?? [])
                const line = held?.over === key && held.time === null ? dropLine(key) : null
                const firstRun = rows.findIndex((row) => row.kind === "times")
                // Every card on the day, whatever the search or Filter hides.
                const wholeDay = whole.get(key) ?? []
                const total = wholeDay.length
                const dayDone = total > 0 && wholeDay.every((card) => card.done)
                const hidden = total - (columns.get(key)?.length ?? 0)
                const label = day === null ? "Ideas" : `Day ${day}`
                const date = day === null ? null : dateOfDay(trip.startDate, day)
                // The times say what is free already, and two cards at once are side by side.
                const gaps = held || !showGaps || day === null || timesOn(key) ? [] : gapsOf(drawn)
                /** One card, in its `block` when it is as tall as its time. `close` when another is right above or below it. */
                const drawCard = (card: Activity | RepeatCard, close: boolean, block?: BlockPlace) => {
                  const shared = block?.shared === true
                  const pulledTo = pulledCard?.id === card.id ? takenSpan(card)?.[pulledCard.edge] : undefined
                  const edges =
                    // One a search found stands for every day it is on, so its time isn't changed from there.
                    block && !readOnly && !dragging && !(isRepeatCard(card) && card.onDays !== undefined)
                      ? {
                          locked: card.locked,
                          pulled: pulledTo === undefined ? null : { edge: pulledCard!.edge, to: formatTime(timeOfMinutes(pulledTo % (24 * 60))) },
                          onGrab: (event: React.PointerEvent, edge: DayEdge) => grabCard(event, card, edge, hours.on(day), retime),
                        }
                      : undefined
                  // Beside another there is no room for more than its name and its start, as on the Day tab.
                  const short = compact || shared
                  // A sight or meal on a public holiday may find it shut (More Travel features part 8), and a
                  // Must do card left in Ideas once the trip is on says so (part 4).
                  const builtin = typeOf(card, typesById)?.builtin
                  const warning =
                    hoursWarning(card.openingHours, date ? weekday(date) : null, card.startTime) ??
                    (day !== null && holidayOn?.(day) && (builtin === "sight" || builtin === "food")
                      ? HOLIDAY_WARNING
                      : null) ??
                    mustDoWarning(card, trip)
                  if (isRepeatCard(card)) {
                    // One a search found says how many days it is on, which leaves its name no room on one line.
                    const found = card.onDays !== undefined
                    return (
                      <BoardCard
                        key={card.id}
                        activity={card}
                        slim={slimRepeats && !found}
                        block={block}
                        edges={edges}
                        close={close}
                        rest={shared || ((compact || slimRepeats) && !found) ? restOf(card, trip.currency) : null}
                        quiet={dragging}
                        // One with no time has nothing to drop.
                        still={readOnly || !card.startTime}
                        open={card.id === openActivityId}
                        onOpen={() => openActivity(card.id)}
                        onMenu={openRepeatMenu && ((at) => openRepeatMenu(card, at))}
                        onDone={readOnly ? undefined : () => repeatActions.setDays(card.repeat.id, [card.run!], { done: !card.done })}
                        {...renameProps(card)}
                      >
                        <ActivityCardContent
                          activity={card}
                          type={typeOf(card, typesById)}
                          currency={trip.currency}
                          compact={(compact || slimRepeats) && !found}
                          block={block}
                          hidden={hiddenParts}
                          roomForMenu
                          warning={warning}
                          rain={cardRainLine(card, forecast)}
                          count={nthWords(card)}
                          nameBox={nameBoxOf(card)}
                        />
                      </BoardCard>
                    )
                  }
                  const isFree = (other: number) => !plan.isTaken(other, card)
                  // A place shut all day offers the nearest open day (Travel features part 1); a card cut short has no room to.
                  const openDay = short || held || readOnly ? null : nearestOpenDay(card.openingHours, trip, day, isFree)
                  // An outdoor place on a very rainy day offers the driest day (More Travel features part 9).
                  const rainy = short || held || readOnly || openDay !== null ? null : rainyDayMove(card, trip, forecast, isFree)
                  const moveTo = openDay !== null ? (warning ? openDay : null) : (rainy?.toDay ?? null)
                  const takenThere = moveTo !== null && !isFree(moveTo)
                  return (
                    <BoardCard
                      key={card.id}
                      activity={card}
                      block={block}
                      edges={edges}
                      close={close}
                      rest={short ? restOf(card, trip.currency) : null}
                      quiet={dragging}
                      still={readOnly}
                      dragged={held?.group.includes(card.id)}
                      dropLine={line?.id === card.id ? line.side : undefined}
                      open={card.id === openActivityId}
                      selecting={selecting}
                      selected={selected.has(card.id)}
                      onToggleSelected={() => onToggleSelected(card.id)}
                      onOpen={() => openActivity(card.id)}
                      onMenu={readOnly ? undefined : (at) => setMenu({ id: card.id, at })}
                      onDone={readOnly ? undefined : () => actions.setField(card, { done: !card.done })}
                      {...renameProps(card)}
                      tallFooter={takenThere}
                      footer={
                        moveTo && (
                          <ClosedDayMove
                            warning={openDay !== null ? warning! : rainy!.warning}
                            title={card.title}
                            toDay={moveTo}
                            startDate={trip.startDate}
                            taken={takenThere ? card.startTime : null}
                            onMove={() => void actions.moveTo(card, moveTo)}
                          />
                        )
                      }
                    >
                      <ActivityCardContent
                        activity={card}
                        type={typeOf(card, typesById)}
                        currency={trip.currency}
                        compact={compact}
                        block={block}
                        hidden={hiddenParts}
                        roomForMenu
                        warning={openDay !== null ? null : (warning ?? (rainy && !rainy.toDay ? rainy.warning : null))}
                        // Rain at the card's own hour (Travel features 4, part 3); a place shut that day says that instead.
                        rain={openDay !== null || held ? null : cardRainLine(card, forecast)}
                        beenHere={beenHereById.get(card.id) ?? null}
                        nameBox={nameBoxOf(card)}
                      />
                    </BoardCard>
                  )
                }
                const pinButton =
                  day === null && !phone ? <PinIdeasButton pinned={ideasPinned} onPin={layout.setIdeasPinned} /> : null
                const column = (
                  <DayColumn
                    key={key}
                    id={key}
                    day={day}
                    date={date}
                    note={day === null ? "" : shared.info[day - 1].note}
                    descriptions={shared.descriptions}
                    foundByNote={day !== null && foundDays?.has(day)}
                    isToday={day !== null && day === today}
                    folded={!phone && folded.has(key)}
                    readOnly={readOnly}
                    // Every card on the day counts, whatever Filter is showing.
                    bar={day === null ? null : dayBar(
                            [...wholeDay, ...repeats.on(day).filter((card) => card.repeat.inBar)],
                            hours.on(day),
                            repeats.on(day).filter((card) => !card.repeat.inBar),
                            takenBeside(key, NO_IDS)
                          )
                    }
                    ownHours={day === null ? null : hours.own(day)}
                    fullWidth={phone}
                    count={total}
                    onFold={() => layout.toggleFolded(key)}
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
                      // The Board moves to the first day copied to, so the copies are in view (Travel polish 6, part 4).
                      void actions.copyDay(day, to).then((ok) => (ok ? layout.jumpTo(to[0]) : undefined))
                    }}
                    // "No repeats on this day" while one runs on it, and the way back once they were skipped.
                    repeats={day === null ? null : repeats.on(day).length ? "on" : repeats.skipped.has(day) ? "skipped" : null}
                    onSkipRepeats={(skip) => (day === null ? undefined : void repeatActions.skipAll(day, skip))}
                    timed={{
                      count: wholeDay.filter((card) => card.startTime).length,
                      locked: wholeDay.filter((card) => card.startTime && card.locked).length,
                    }}
                    timesShown={timesOn(key)}
                    onToggleTimes={() => (day === null ? undefined : layout.toggleTimes(day))}
                    onLockTimes={(lock) => (day === null ? undefined : void actions.lockDay(day, lock))}
                    onClearTimes={() => (day === null ? Promise.resolve(true) : actions.clearDay(day))}
                    dayDone={dayDone}
                    onMarkDone={() => void actions.markDone(wholeDay.map((card) => card.id), !dayDone)}
                    onBestOrder={() => (day === null ? undefined : void actions.bestOrder(day))}
                    onFillDay={() => (day === null ? undefined : onFillDay(day))}
                    onDayAdded={() => (day === null ? undefined : onDayAdded(day + 1))}
                    tick={selecting && tickedDays && day !== null ? { ticked: tickedDays.days.includes(day), onToggle: () => tickedDays.toggle(day) } : undefined}
                    addButton={(onDescribe) =>
                      readOnly ? pinButton : <>
                        {day === null ? ideasButton : null}
                        {pinButton}
                        <AddToDayMenu
                          columnKey={key}
                          day={day}
                          label={label}
                          newActivity={newActivity}
                          described={day !== null && shared.info[day - 1].note !== ""}
                          onDescribe={onDescribe}
                        />
                      </>
                    }
                  >
                    {day === null && weekly.length ? <WeeklyCards cards={weekly} quiet={dragging} onMenu={openRepeatMenu} /> : null}
                    {rows.length === 0 ? (
                      <p className="px-1 py-2 text-xs text-muted-foreground">
                        {hidden
                          ? `${hidden} hidden by the filter`
                          : day === null
                            ? "Places you might go. Drag them onto a day."
                            : "Nothing planned"}
                      </p>
                    ) : (
                      <>
                        <ul className={cn("flex flex-col", compact ? LINE_GAPS.compact : LINE_GAPS.full)}>
                          {rows.map((row, index) => {
                            if (row.kind === "times") {
                              const boxes = dayTimes.boxes.filter((box) => box.day === day && row.times.includes(box.minutes))
                              return (
                                <TimeRun
                                  key={`time-${row.times[0]}`}
                                  day={day!}
                                  times={row.times.join()}
                                  readOnly={readOnly}
                                  tabStop={index === firstRun}
                                  hidden={layout.reading}
                                  boxes={boxes.map((box) => box.minutes).join()}
                                  box={
                                    boxes.length
                                      ? (minutes) => <TypeOnTime day={day!} minutes={minutes} times={dayTimes} quick={newActivity.quick} />
                                      : undefined
                                  }
                                  under={row.times.includes(overOn(day) ?? -1) ? overOn(day) : null}
                                  shut={shutOn(row.times, date)}
                                  beside={besideOn(day!, row.times)}
                                  pulled={
                                    // It can go on into the next part of the day, whose times are a run of their own.
                                    press.pulled?.day === day &&
                                    row.times.some((minutes) => minutes >= press.pulled!.minutes && minutes < press.pulled!.to)
                                      ? `${press.pulled.minutes}-${press.pulled.to}`
                                      : null
                                  }
                                />
                              )
                            }
                            if (row.kind === "part") {
                              const { part } = row
                              return (
                                <li key={part} className={cn(layout.reading && "invisible")}>
                                  <PartHeading
                                    day={day!}
                                    row={row}
                                    under={row.folded && row.firstTime !== null && overOn(day) === row.firstTime}
                                    movable={!readOnly && !phone && movingWith({ day: day!, part }).length > 0}
                                    onToggle={() => layout.togglePart(day!, part)}
                                    onMenu={(at) => partMenu.open(at, { day: day!, part })}
                                  />
                                </li>
                              )
                            }
                            if (row.kind === "edge") {
                              const { edge } = row
                              const inHours = listedHours(key)
                              return (
                                // The top one takes no room of its own: it lies in the space over the first time.
                                <li
                                  key={edge}
                                  className={cn("relative", edge === "start" && (compact ? "-mb-1" : "-mb-2"), layout.reading && "invisible")}
                                >
                                  <DayEdgeGrip
                                    edge={edge}
                                    pulledTo={pulled?.day === day && pulled.edge === edge ? formatTime(timeOfMinutes(inHours[edge])) : null}
                                    onGrab={(event) => grabEdge(event, day!, edge, inHours)}
                                  />
                                </li>
                              )
                            }
                            const cards = cardsOfRow(row)
                            const close = [rows[index - 1], rows[index + 1]].some((beside) => beside && cardsOfRow(beside).length > 0)
                            // What comes after the last of them, on the way to the next card.
                            const card = cards.at(-1)!
                            const gap = gaps.find((item) => item.afterId === card.id)
                            // The way there is from card to card. A repeat between two of them is no stop on it.
                            const at = drawn.indexOf(card)
                            const next = drawn[at + 1]
                            const from = drawn.slice(0, at + 1).filter(isActivity).at(-1)
                            const free = gap?.kind === "free" ? gap.minutes : null
                            // Only with something to say on it (Tyler, 27 Dec 2026, of an empty one: "remove border").
                            const gapLine = (extra: React.ReactNode) =>
                              free !== null || extra ? <GapLine free={free} from={gapFrom(card)} extra={extra} /> : null
                            const after = (
                              <>
                                {gap?.kind === "overlap" && next ? overlapBetween(key, card, next, gap.minutes) : null}
                                {next && isActivity(next) && from && between && showGaps && !held ? between(from, next, gapLine) : gapLine(null)}
                              </>
                            )
                            if (row.kind === "blocks") {
                              return (
                                <React.Fragment key={cards[0].id}>
                                  <TimeBlockCards
                                    cards={cards}
                                    hours={hours.on(day)}
                                    held={cards.some((each) => each.id === heldRepeat?.card.id || held?.group.includes(each.id))}
                                    draw={(each, block) => drawCard(each, close || block.shared, block)}
                                  />
                                  {after}
                                </React.Fragment>
                              )
                            }
                            return (
                              <React.Fragment key={card.id}>
                                {drawCard(card, close)}
                                {after}
                              </React.Fragment>
                            )
                          })}
                        </ul>
                      {hidden ? <p className="px-1 text-xs text-muted-foreground">{hidden} hidden by the filter</p> : null}
                      </>
                    )}
                    {day !== null && day === today ? (
                      <DoneRepeats
                        cards={(drawnRepeats.get(day) ?? NO_REPEATS).filter(foldsAway)}
                        onMenu={openRepeatMenu}
                        onUndo={readOnly ? undefined : (card) => repeatActions.setDays(card.repeat.id, [card.run!], { done: false })}
                      />
                    ) : null}
                  </DayColumn>
                )
                if (day === null && !phone) {
                  // Pinned, it stays at the board's left edge (Tyler, 27 Dec 2026: "so that when i drag the board, the
                  // sticky panel stays"), over a strip as tall as the board and as wide as the gaps beside it, so no
                  // day shows around it. On its right the strip fades out (Tyler, 27 Dec 2026: "add a gradient shadow
                  // effect here so that it the edge of the idea panel is not sharp"). It does most of its fading in the
                  // gap, so a day standing beside Ideas keeps its own edge. Ideas is as tall as the board too, so its
                  // heading stays in view and a card can be dropped on it from any day's foot (Travel features 9, part 93).
                  return (
                    <div
                      key={key}
                      data-day-slot={near.on ? key : undefined}
                      {...(holdIdeas ? { [IDEAS_PINNED]: "" } : {})}
                      className={cn(
                        "flex shrink-0 items-start",
                        holdIdeas && "sticky left-0 z-10 -m-3 items-stretch self-stretch p-3"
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
                return (
                  <React.Fragment key={key}>
                    {mark}
                    {near.on ? (
                      <div data-day-slot={key} className={slot}>
                        {column}
                      </div>
                    ) : (
                      column
                    )}
                  </React.Fragment>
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
      {/* One New activity for every time on the Board, moved to the one that was clicked. */}
      {dayTimes.picked ? newActivity(FROM_TIME, dayTimes.picked.day, <PickedTime picked={dayTimes.picked} />) : null}
      <TimeMenu times={dayTimes} onSuggest={onSuggest} />
      {partMenu.menu}
      <DragOverlay modifiers={nearPointer.modifiers}>
        {heldRepeat ? (
          <div aria-hidden className={cn(CARD_CLASS, "w-60 cursor-grabbing shadow-lg", slimRepeats && "py-1.5")}>
            <ActivityCardContent
              // It covers the time under it, so it says that time itself.
              activity={heldRepeat.over === null ? heldRepeat.card : { ...heldRepeat.card, startTime: timeOfMinutes(heldRepeat.over) }}
              type={typeOf(heldRepeat.card, typesById)}
              currency={trip.currency}
              compact={compact || slimRepeats}
              hidden={hiddenParts}
            />
          </div>
        ) : heldPart ? (
          <div aria-hidden className={cn(CARD_CLASS, "w-fit cursor-grabbing px-2.5 py-1.5 text-xs font-medium shadow-lg")}>
            {heldPart.words}
          </div>
        ) : heldActivity ? (
          <div aria-hidden className={cn(CARD_CLASS, "relative w-64 cursor-grabbing shadow-lg")}>
            {held && held.group.length > 1 ? <DragCount count={held.group.length} className="absolute -top-2 -right-2" /> : null}
            <ActivityCardContent
              // It covers the time under it, so it says that time itself.
              activity={
                held && held.time !== null && held.group.length === 1 && !keepsTime(heldActivity)
                  ? { ...heldActivity, startTime: timeOfMinutes(held.time), dayPart: null }
                  : heldActivity
              }
              type={typeOf(heldActivity, typesById)}
              currency={trip.currency}
              compact={compact}
              hidden={hiddenParts}
            />
          </div>
        ) : null}
      </DragOverlay>
      {shared.dialog}
      {repeatMenu}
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

/** How far down the screen the middle of a card is. */
function middleOf(card: HTMLElement) {
  const { top, height } = card.getBoundingClientRect()
  return top + height / 2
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
