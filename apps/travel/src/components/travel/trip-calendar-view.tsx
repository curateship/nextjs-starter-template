import * as React from "react"
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import { CalendarDaysIcon, CheckIcon, PlusIcon } from "lucide-react"

import { MustDoMark } from "@/components/travel/activity-card"
import { CardMenu } from "@/components/travel/card-menu"
import { useBoardActions } from "@/components/travel/board-actions"
import { useRepeatMenu } from "@/components/travel/repeat-menu"
import { typeOf, useTrip } from "@/components/travel/trip-context"
import { useSaveTrip } from "@/components/travel/trip-budget-card"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { useDayLabel } from "@/components/travel/use-day-label"
import { useDayPlan } from "@/components/travel/use-day-plan"
import { useDropped } from "@/components/travel/use-dropped"
import { useLongPress } from "@/components/travel/use-long-press"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { Activity } from "@/lib/api/travel/trips"
import { readTypeColor, TYPE_COLOR_SOFT } from "@/lib/travel/activity-types"
import { boardColumns, dayOfColumn, formatMinutes, formatTime, placeCards } from "@/lib/travel/board"
import { landingColumn, scrollBoxTo, type DayJump } from "@/lib/travel/landing"
import { repeatBars, type RepeatBar } from "@/lib/travel/repeat-bars"
import type { RepeatCard } from "@/lib/travel/repeat-cards"
import { DAY_PART_LABEL } from "@/lib/travel/rules"
import { descriptionRuns } from "@/lib/travel/trip-days"
import { addDays, dateOfDay, daysBetween, lastDate, localDateToIso, todayIn, todaysDay, weekday } from "@/lib/travel/dates"
import { cn } from "@/lib/utils"

const NO_REPEATS: readonly RepeatCard[] = []
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/**
 * The Calendar tab (task part 18): the trip's dates as weeks, each day
 * holding its activities by time. It needs a start date; a trip with none
 * says so, with a date picker right there that saves the start date (the
 * Trip settings window it used to open became the trip's ⋮ menu).
 *
 * A card drags onto another day of the trip (More Travel features part 10;
 * Tyler: "Keep time and part"): it keeps its start time and part of the day,
 * through the board's own move. Days outside the trip take no drop. A right-click,
 * or a press and hold, opens the board card's menu (Travel polish 5, part 23).
 *
 * The week is never narrower than 720px and scrolls sideways in a narrow
 * panel, as the Year widget's months do. There a card's name takes its own
 * line under the time, or the time would leave it no room.
 *
 * The weekday names stay at the top while the weeks scroll under them, and the
 * first square of each week names its month (Travel polish 6, part 8).
 *
 * A day of the trip has a "+" at the right of its number, as a List heading
 * does: New activity set to that day (Travel polish 7, part 3).
 *
 * A repeat is a bar across the days it runs, over the week's cards, and breaks
 * where a day is left out (Travel features 9, part 26). Each week is a grid of
 * its own, so its bars sit on the same lines in every square.
 *
 * Under a day's cards is what is still free in its hours, "5h free" (part 139).
 */
export function TripCalendarView({
  activities: shown,
  repeats = NO_REPEATS,
  jump,
  newActivity,
}: {
  activities: Activity[]
  repeats?: readonly RepeatCard[]
  jump: DayJump
  /** The New activity dropdown, opened from a day's "+" already set to it. */
  newActivity: (key: string, day: number | null, trigger: React.ReactNode) => React.ReactNode
}) {
  const { page, typesById, openActivity, landOn, readOnly } = useTrip()
  const { trip } = page
  const saveTrip = useSaveTrip()
  const actions = useBoardActions()
  const plan = useDayPlan()
  const { openMenu: openRepeatMenu, menu: repeatMenu } = useRepeatMenu()
  const [held, setHeld] = React.useState<Activity | null>(null)
  const [menu, setMenu] = React.useState<{ id: string; at: { x: number; y: number } } | null>(null)
  // Every card on the trip, the ones just dropped already in their new places, as on the board (Travel polish 5, part 2).
  const { activities: all, dayInfo, hold } = useDropped(page)
  const activities = React.useMemo(() => {
    const ids = new Set(shown.map((activity) => activity.id))
    return all.filter((activity) => ids.has(activity.id))
  }, [all, shown])
  // A drag starts after 8px, so a click still opens the card. It listens to the mouse alone, so a finger
  // always scrolls the week (Travel polish 3, part 7).
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 8 } }))
  const dndId = React.useId()
  // The Calendar opens on the open activity's date, or today's, read once so a click or a drag never moves it
  // (Travel polish 5, part 22). It has no Ideas, so an open idea leaves it on today.
  const area = React.useRef<HTMLDivElement>(null)
  const [opensOn] = React.useState(() => {
    const today = todaysDay(trip)
    const key = landingColumn(landOn, page.activities, trip.days, today)
    return dateOfDay(trip.startDate, (key && dayOfColumn(key)) || (today ?? 1))
  })
  const weekdays = React.useRef<HTMLDivElement>(null)
  // A week already in view stays where it is.
  const showDate = React.useCallback((date: string | null) => {
    const box = area.current?.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]") ?? null
    scrollBoxTo(box, box?.querySelector<HTMLElement>(`[data-date="${date}"]`) ?? null, {
      onlyIfCut: true,
      under: weekdays.current?.offsetHeight ?? 0,
    })
  }, [])
  React.useEffect(() => showDate(opensOn), [opensOn, showDate])
  // Jump to a day (Travel polish 6, part 31). One asked for before this tab opened is over.
  const seenJump = React.useRef(jump)
  React.useEffect(() => {
    if (!jump || jump === seenJump.current) return
    seenJump.current = jump
    showDate(dateOfDay(trip.startDate, jump.day))
  }, [jump, showDate, trip.startDate])

  if (!trip.startDate) {
    return (
      <div className="grid flex-1 content-center justify-items-center gap-3 p-6 text-center">
        <CalendarDaysIcon className="size-5 text-muted-foreground" aria-hidden />
        <p className="max-w-64 text-sm text-muted-foreground">Add a start date to see the calendar.</p>
        {readOnly ? null : <DatePicker
          value={undefined}
          placeholder="Add a start date"
          onChange={(date) => (date ? void saveTrip({ startDate: localDateToIso(date) }) : undefined)}
        />}
      </div>
    )
  }

  const start = trip.startDate
  const end = lastDate(start, trip.days)!
  const gridStart = addDays(start, -weekday(start))
  const gridEnd = addDays(end, 6 - weekday(end))
  const cells = daysBetween(gridStart, gridEnd) + 1
  const columns = boardColumns(trip.days, activities)
  // What each day really holds while the search or Filter hides some.
  const whole = boardColumns(trip.days, all)
  const menuActivity = menu ? activities.find((activity) => activity.id === menu.id) : undefined
  const today = todayIn(trip.timeZone)

  function handleDragEnd({ active, over }: DragEndEvent) {
    setHeld(null)
    const activity = activities.find((item) => item.id === active.id)
    const day = over ? Number(String(over.id).replace(DROP_PREFIX, "")) : NaN
    if (!activity || !Number.isInteger(day) || day < 1 || day > trip.days || day === activity.day) return
    const cards = placeCards(all, activity.id, day, [])
    if (cards) hold({ cards }, () => actions.moveTo(activity, day))
  }

  return (
    <DndContext
      id={dndId}
      sensors={sensors}
      onDragStart={({ active }) => setHeld(activities.find((item) => item.id === active.id) ?? null)}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setHeld(null)}
    >
    <ScrollArea ref={area} className="@container min-h-0 flex-1" viewportClassName="h-full">
      <div className="grid min-w-[720px] gap-px px-3 pb-3">
        <div ref={weekdays} className="sticky top-0 z-10 grid grid-cols-7 gap-px bg-card pt-3">
          {WEEKDAYS.map((name) => (
            <div key={name} className="px-2 pb-1 text-xs font-medium text-muted-foreground">
              {name}
            </div>
          ))}
        </div>
        <div className="grid gap-px overflow-hidden rounded-lg border bg-border">
          {Array.from({ length: cells / 7 }, (_, week) => {
            const firstDay = daysBetween(start, addDays(gridStart, week * 7)) + 1
            const { bars, lanes } = repeatBars(repeats, firstDay, firstDay + 6)
            // The days' descriptions have the line under the dates, over the repeats (Travel features 9, part 106).
            const descriptions = descriptionRuns(dayInfo, firstDay, firstDay + 6)
            const rows = ["auto", ...descriptions.slice(0, 1).map(() => "1.25rem"), ...Array.from({ length: lanes }, () => "1.375rem"), "minmax(0, 1fr)"]
            return (
              <div
                key={week}
                className="grid min-h-28 grid-cols-7 gap-x-px"
                style={{ gridTemplateRows: rows.join(" ") }}
              >
                {Array.from({ length: 7 }, (_, column) => {
                  const index = week * 7 + column
                  const date = addDays(gridStart, index)
                  const day = daysBetween(start, date) + 1
                  const inTrip = day >= 1 && day <= trip.days
                  const cards = inTrip ? (columns.get(`day-${day}`) ?? []) : []
                  const hidden = inTrip ? (whole.get(`day-${day}`)?.length ?? 0) - cards.length : 0
                  const [, month, dayOfMonth] = date.split("-").map(Number)
                  return (
                    <CalendarDay key={date} date={date} column={column + 1} day={inTrip && !readOnly ? day : null} outside={!inTrip}>
                      {/* While the "+" shows, "Day 12" gives way to it in a narrow week and the date never does. With no
                          pointer it always shows, on a line of its own where it doesn't fit. */}
                      <div className="relative flex items-baseline gap-1.5 px-0.5 text-xs group-hover/calendar-day:pr-6 focus-within:pr-6 has-aria-expanded:pr-6 [@media(hover:none)]:flex-wrap [@media(hover:none)]:pr-0!">
                        <span className={cn("shrink-0 font-medium", date === today && "rounded bg-foreground px-1 text-background")}>
                          {dayOfMonth === 1 || index % 7 === 0 ? `${dayOfMonth} ${MONTHS[month - 1]}` : dayOfMonth}
                        </span>
                        {inTrip ? <span className="min-w-0 truncate text-muted-foreground">Day {day}</span> : null}
                        {inTrip && !readOnly
                          ? newActivity(
                              `calendar-${day}`,
                              day,
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                aria-label={`Add an activity to Day ${day}`}
                                className="absolute top-1/2 right-0 -translate-y-1/2 opacity-0 group-hover/calendar-day:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100 [@media(hover:none)]:static [@media(hover:none)]:-my-1 [@media(hover:none)]:ml-auto [@media(hover:none)]:translate-y-0 [@media(hover:none)]:opacity-100"
                              >
                                <PlusIcon className="size-3.5" />
                              </Button>
                            )
                          : null}
                      </div>
                      <div className="-row-start-2 grid min-w-0 content-start gap-1 pt-1">
                      {cards.map((activity) => (
                        <CalendarCard
                          key={activity.id}
                          activity={activity}
                          locked={readOnly}
                          onMenu={readOnly ? undefined : (at) => setMenu({ id: activity.id, at })}
                        />
                      ))}
                      {hidden ? <p className="px-1 text-xs text-muted-foreground">{hidden} hidden by the filter</p> : null}
                      {inTrip ? <FreeOnDay minutes={plan.freeMinutes(day)} /> : null}
                      </div>
                    </CalendarDay>
                  )
                })}
                {descriptions.map((run) => (
                  <WeekDescription key={run.from} {...run} column={run.from - firstDay + 1} />
                ))}
                {bars.map((bar) => (
                  <RepeatWeekBar
                    key={bar.cards[0].id}
                    bar={bar}
                    column={bar.from - firstDay + 1}
                    row={bar.lane + (descriptions.length ? 3 : 2)}
                    onMenu={openRepeatMenu}
                  />
                ))}
              </div>
            )
          })}
        </div>
      </div>
      <ScrollBar orientation="horizontal" />
    </ScrollArea>
      <DragOverlay>
        {held ? (
          <div aria-hidden className="flex max-w-48 items-center gap-1 rounded border bg-card px-1.5 py-0.5 text-xs shadow-lg">
            <ActivityTypeIcon type={typeOf(held, typesById)} className="size-3" />
            <span className="truncate">{held.title}</span>
          </div>
        ) : null}
      </DragOverlay>
      {repeatMenu}
      {menu && menuActivity ? (
        <CardMenu
          key={menu.id + menu.at.x + menu.at.y}
          at={menu.at}
          activity={menuActivity}
          days={trip.days}
          startDate={trip.startDate}
          actions={actions}
          onOpen={() => openActivity(menuActivity.id)}
          onClose={() => setMenu(null)}
        />
      ) : null}
    </DndContext>
  )
}

/** "5h free" under a day's cards (Travel features 9, part 139). A full day says nothing, and a narrow week has no room for it. */
function FreeOnDay({ minutes }: { minutes: number }) {
  return minutes ? <p className="px-1 text-xs text-muted-foreground tabular-nums @max-3xl:hidden">{formatMinutes(minutes)} free</p> : null
}

/** A day cell's drop id is the trip day after this, so it never meets a card's id. */
const DROP_PREFIX = "calendar-day|"

/** One date in the grid. A day of the trip takes a dropped card; a date outside it doesn't. */
function CalendarDay({
  date,
  column,
  day,
  outside,
  children,
}: {
  date: string
  /** Its place in the week, from 1. */
  column: number
  /** The trip day a card dropped here moves to, or null when nothing may land here. */
  day: number | null
  outside: boolean
  children: React.ReactNode
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `${DROP_PREFIX}${day ?? date}`, disabled: day === null })
  return (
    <div
      ref={setNodeRef}
      data-date={date}
      style={{ gridColumn: column }}
      className={cn("group/calendar-day row-span-full grid min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-subgrid bg-card p-1.5", outside && "bg-muted/40", isOver && "bg-accent/60")}
    >
      {children}
    </div>
  )
}

/** A description on one line: a thin bar over the days that share it, and plain words on a day with its own. Pointing at it shows all of it. */
function WeekDescription({ note, shared, from, to, column }: { note: string; shared?: string; from: number; to: number; column: number }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <p
          tabIndex={0}
          style={{ gridColumn: `${column} / span ${to - from + 1}`, gridRow: 2 }}
          className={cn(
            "mx-1 mt-0.5 min-w-0 truncate rounded px-1 text-xs text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
            shared && "bg-muted"
          )}
        >
          {note}
        </p>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">{note}</TooltipContent>
    </Tooltip>
  )
}

/**
 * A repeat's bar over the days of a week it runs in a row. Each day of it is a button of its own, so a click opens that
 * day's, and a done day has a green tick.
 */
function RepeatWeekBar({
  bar,
  column,
  row,
  onMenu,
}: {
  bar: RepeatBar
  /** Where its first day is in the week, from 1. */
  column: number
  row: number
  onMenu?: (card: RepeatCard, at: { x: number; y: number }) => void
}) {
  const dayLabel = useDayLabel()
  const { page, typesById, openActivity, openActivityId } = useTrip()
  const [first] = bar.cards
  // The words stop before the first tick, which stands at the end of its own day.
  const done = bar.cards.findIndex((card) => card.done)
  const wordsEnd = done < 0 ? 0 : `calc(${((bar.cards.length - done - 1) / bar.cards.length) * 100}% + 1rem)`
  return (
    <div
      style={{ gridColumn: `${column} / span ${bar.cards.length}`, gridRow: row }}
      className={cn(
        "relative mx-1 mt-0.5 flex min-w-0 overflow-hidden rounded text-xs",
        first.repeat.color ? TYPE_COLOR_SOFT[readTypeColor(first.repeat.color)] : "bg-muted"
      )}
    >
      <span className="pointer-events-none absolute inset-0 z-[1] flex items-center gap-1 px-1" style={{ right: wordsEnd }}>
        <ActivityTypeIcon type={typeOf(first, typesById)} className="size-3" />
        {first.startTime ? <span className="shrink-0 text-muted-foreground tabular-nums">{formatTime(first.startTime)}</span> : null}
        <span className="truncate">{first.title}</span>
      </span>
      {bar.cards.map((card) => (
        <button
          key={card.id}
          type="button"
          aria-label={`${card.title}, ${dayLabel(card.day!, page.trip.startDate)}${card.done ? ", done" : ""}`}
          aria-current={card.id === openActivityId || undefined}
          onClick={() => openActivity(card.id)}
          onContextMenu={(event) => {
            event.preventDefault()
            onMenu?.(card, { x: event.clientX, y: event.clientY })
          }}
          className={cn(
            "flex min-w-0 flex-1 items-center justify-end px-0.5 hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset",
            card.id === openActivityId && "bg-foreground/15"
          )}
        >
          {card.done ? <CheckIcon className="size-3 shrink-0 text-green-600" aria-hidden /> : null}
        </button>
      ))}
    </div>
  )
}

/** One activity in a day: opens on a click, drags to another day, and has the card's menu on a right-click. */
function CalendarCard({
  activity,
  locked,
  onMenu,
}: {
  activity: Activity
  locked: boolean
  /** Left off with no signal, when nothing in the menu could be saved. */
  onMenu?: (at: { x: number; y: number }) => void
}) {
  const { typesById, openActivity, openActivityId } = useTrip()
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: activity.id, disabled: locked })
  const longPress = useLongPress(onMenu)
  return (
    <button
      ref={setNodeRef}
      type="button"
      onClick={() => openActivity(activity.id)}
      {...listeners}
      {...attributes}
      {...longPress}
      onContextMenu={(event) => {
        event.preventDefault()
        onMenu?.({ x: event.clientX, y: event.clientY })
      }}
      aria-roledescription={locked ? undefined : "draggable activity"}
      aria-current={activity.id === openActivityId || undefined}
      className={cn(
        "flex min-w-0 items-center gap-x-1 rounded px-1 py-0.5 text-left [@media(hover:none)]:select-none [@media(hover:none)]:[-webkit-touch-callout:none] @max-3xl:flex-wrap text-xs hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        activity.id === openActivityId && "bg-accent",
        activity.done && "text-muted-foreground line-through",
        isDragging && "opacity-40"
      )}
    >
      <ActivityTypeIcon type={typeOf(activity, typesById)} className="size-3" />
      {activity.startTime ? (
        <span className="shrink-0 text-muted-foreground tabular-nums">{formatTime(activity.startTime)}</span>
      ) : activity.dayPart ? (
        <span className="shrink-0 text-muted-foreground">{DAY_PART_LABEL[activity.dayPart]}</span>
      ) : null}
      {/* The flag stays on the name's line where a narrow week gives the name a line of its own. */}
      <span className="flex min-w-0 items-center gap-1 @max-3xl:basis-full">
        <span className="truncate">{activity.title}</span>
        {activity.mustDo ? <MustDoMark className="size-3" /> : null}
      </span>
    </button>
  )
}
