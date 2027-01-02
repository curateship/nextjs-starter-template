import * as React from "react"
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, FeatherIcon, PlusIcon } from "lucide-react"

import { useActionsAt } from "@/components/fitness/actions-menu"
import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { HoldRows, holdMark } from "@/components/shared/hold-rows"
import { AddToDateView } from "@/components/fitness/program/add-to-date"
import { canMove, moveCalendarDay, SCHEDULE_STATUS, useCalendarActions } from "@/components/fitness/program/calendar-actions"
import { useCalendarVersion } from "@/components/fitness/program/calendar-version"
import { PanelEmpty } from "@/components/fitness/dashboard/panel-parts"
import { StatusDot, type DotKind } from "@/components/fitness/status-dot"
import { ViewDropdown } from "@/components/shared/clicked-dropdown"
import { ChoiceDropdown } from "@/components/shared/property-rows"
import { Button } from "@/components/ui/button"
import { DisabledReason } from "@/components/ui/disabled-reason"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { loadProgramCalendar, type CalendarDay } from "@/lib/api/fitness/programs"
import { addDays, daysBetween, formatDay, formatMonth, weekStart, WEEKDAY_LABELS, type Day } from "@/lib/fitness/dates"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import { programEndDay } from "@/lib/fitness/schedule"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/** Where Add a workout stands over the narrow list. On the button, or on the box round it that says why it is off. */
const ADD_PLACE = "mb-2 self-start @lg:hidden"

/** Monday-first weekday names for the grid's heading row: MON to SUN. */
const GRID_WEEKDAYS = [1, 2, 3, 4, 5, 6, 0].map((index) => WEEKDAY_LABELS[index])

/**
 * The Calendar view in a program's middle panel, as Tyler drew it on 18 Oct
 * 2026: the month's name large with its arrows and Today, a key to the dots,
 * and the program's week repeated on every week of the month, each workout a
 * small card with its dot. A planned date can be
 * dragged to another date; a click picks it, and the right panel shows it to
 * start, open or move. A click on an empty date puts one workout on it (1 Jan
 * 2027, pick 72), and the month's name is a list of months. Only the weeks the
 * month needs are drawn. The grid becomes a list when the panel is narrow,
 * whatever the window's width.
 */
export function ProgramCalendar({ page, search, go }: ProgramViewProps) {
  const { today } = page
  const programId = page.program.id
  const pickedId = search.open
  const onPick = (open: string) => go({ open })
  const ends = programEndDay(page.strength.startDay, page.program.weeks)
  const canPlan = !page.program.archived
  // Only the person logs a workout, and a coach plans one too. A pause and the days after the end take none.
  const takes = (day: Day) =>
    canPlan && (day < today ? page.program.mine : !(ends && day > ends) && !(page.pause && day >= page.pause.fromDay && (!page.pause.untilDay || day <= page.pause.untilDay)))
  const actionsOf = useCalendarActions({ page, go })
  const [adding, setAdding] = React.useState<Day | null>(null)
  const [month, setMonth] = React.useState(() => today.slice(0, 7))
  const [loaded, setLoaded] = React.useState<{ key: string; days: CalendarDay[] } | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [retryAt, setRetryAt] = React.useState(0)
  const version = useCalendarVersion()

  const first = `${month}-01`
  const gridStart = weekStart(first)
  const gridEnd = addDays(weekStart(addDays(shiftedMonth(month, 1) + "-01", -1)), 6)
  const key = `${programId}:${gridStart}`

  React.useEffect(() => {
    let live = true
    loadProgramCalendar(programId, gridStart, gridEnd).then(
      (result) => {
        if (!live) return
        setLoaded({ key, days: result.days })
        setError(null)
      },
      (failure: unknown) => {
        if (live) setError(getFitnessErrorMessage(failure))
      }
    )
    return () => {
      live = false
    }
  }, [programId, gridStart, gridEnd, key, version, retryAt])

  // A month or program still loading shows the loading row, not last month's days.
  const days = loaded && loaded.key === key ? loaded.days : null
  const byDay = React.useMemo(() => new Map((days ?? []).map((entry) => [entry.day, entry])), [days])
  const dndId = React.useId()
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } })
  )

  function onDragEnd(event: DragEndEvent) {
    const entry = days?.find((candidate) => candidate.id === event.active.id)
    const target = event.over?.id
    if (!entry || typeof target !== "string") return
    void moveCalendarDay(entry, target)
  }

  const { openAt, menu } = useActionsAt((id) => {
    const entry = days?.find((candidate) => candidate.id === id)
    return entry ? actionsOf(entry) : []
  })

  const monthDays = (days ?? []).filter((entry) => entry.day.startsWith(month))
  const grid = Array.from({ length: daysBetween(gridStart, gridEnd) + 1 }, (_, index) => addDays(gridStart, index))

  const showsPaused = (days ?? []).some((entry) => entry.status === "paused")
  const showsSkipped = (days ?? []).some((entry) => entry.status === "skipped")

  return (
    <>
      {/* Clear of the header's line above; the calendar under it brings its own 12px gap. */}
      <div className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-2 px-3 pt-3">
        <Button type="button" variant="ghost" size="icon" aria-label="Previous month" onClick={() => setMonth(shiftedMonth(month, -1))}>
          <ChevronLeftIcon />
        </Button>
        <h2 className="flex min-w-40 justify-center" aria-live="polite">
          <ChoiceDropdown options={monthChoices(page.strength.startDay, ends, today, month)} selected={month} onPick={setMonth}>
            {() => (
              <Button type="button" variant="ghost" className="text-xl font-semibold tracking-tight">
                {formatMonth(first)}
                <ChevronDownIcon className="text-muted-foreground" />
              </Button>
            )}
          </ChoiceDropdown>
        </h2>
        <Button type="button" variant="ghost" size="icon" aria-label="Next month" onClick={() => setMonth(shiftedMonth(month, 1))}>
          <ChevronRightIcon />
        </Button>
        <Button type="button" variant="outline" className="ml-2" onClick={() => setMonth(today.slice(0, 7))}>
          Today
        </Button>
        <ul className="ml-auto flex items-center gap-4 text-[13px] text-muted-foreground" aria-label="What the dots mean">
          <LegendItem kind="done" label="Done" />
          <LegendItem kind="missed" label="Missed" />
          <LegendItem kind="planned" label="Planned" />
          {showsPaused ? <LegendItem kind="paused" label="Paused" /> : null}
          {showsSkipped ? <LegendItem kind="skipped" label="Skipped" /> : null}
        </ul>
      </div>
      {page.week.length === 0 ? (
        <PanelEmpty>Every day of the week is a rest day. Make a weekday a workout on the Board, and it repeats here every week.</PanelEmpty>
      ) : null}
      {error ? (
        <ErrorRow className="min-h-32" message={error} onRetry={() => setRetryAt(Date.now())} />
      ) : days === null ? (
        <LoadingRow label="Loading the calendar" className="min-h-32" />
      ) : (
        <ScrollArea className="min-h-0 flex-1" viewportClassName="h-full [&>div]:h-full">
          <HoldRows rightClick onHold={openAt}>
          <div className="@container flex min-h-full flex-col p-3">
            <DndContext id={dndId} sensors={sensors} onDragEnd={onDragEnd}>
              <div className="hidden flex-1 flex-col overflow-hidden rounded-xl border @lg:flex">
                <div className="grid grid-cols-[repeat(7,minmax(0,1fr))] border-b bg-muted/40 text-xs font-medium text-muted-foreground">
                  {GRID_WEEKDAYS.map((label) => (
                    <div key={label} className="px-3 py-2">
                      {label}
                    </div>
                  ))}
                </div>
                {/* The weeks share whatever height the panel has over. */}
                <div className="grid flex-1 auto-rows-[minmax(6rem,1fr)] grid-cols-[repeat(7,minmax(0,1fr))]">
                  {grid.map((day) => (
                    <CalendarCell
                      key={day}
                      day={day}
                      today={today}
                      inMonth={day.startsWith(month)}
                      entry={byDay.get(day) ?? null}
                      pickedId={pickedId}
                      onPick={onPick}
                      ends={day === ends}
                      onAdd={takes(day) ? setAdding : undefined}
                    />
                  ))}
                </div>
              </div>
            </DndContext>
            {takes(today) || page.program.mine ? (
              <DisabledReason disabled={!canPlan} reason="This program is archived. Bring it back to plan a workout." className={ADD_PLACE}>
                <Button type="button" variant="outline" className={canPlan ? ADD_PLACE : undefined} disabled={!canPlan} onClick={() => setAdding(today)}>
                  <PlusIcon />
                  Add a workout
                </Button>
              </DisabledReason>
            ) : null}
            <ul className="grid gap-2 @lg:hidden">
              {monthDays.length === 0 ? (
                <li className="p-3 text-sm text-muted-foreground">Nothing planned this month.</li>
              ) : (
                monthDays.map((entry) => (
                  <li key={entry.id}>
                    <button
                      type="button"
                      aria-current={entry.id === pickedId ? "true" : undefined}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-xl border bg-card px-3 py-2.5 text-left text-sm hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                        entry.id === pickedId && "border-foreground"
                      )}
                      onClick={() => onPick(entry.id)}
                    >
                      <StatusDot kind={dotFor(entry, today)} />
                      <span className={cn("w-24 shrink-0 text-xs", entry.day === today && "font-semibold")}>
                        {formatDay(entry.day)}
                      </span>
                      <span className={cn("min-w-0 flex-1 truncate font-medium", entry.status === "missed" && "text-muted-foreground")}>
                        {entry.dayName}
                      </span>
                      <StatusWords entry={entry} />
                    </button>
                  </li>
                ))
              )}
              {ends?.startsWith(month) ? <li className="px-3 py-1 text-[13px] text-muted-foreground">Program ends {formatDay(ends)}</li> : null}
            </ul>
          </div>
          </HoldRows>
        </ScrollArea>
      )}
      {menu}
      {adding ? (
        <ViewDropdown
          key={adding}
          label="Add a workout"
          onClose={() => setAdding(null)}
          view={(dropdown) => <AddToDateView {...dropdown} page={page} go={go} start={adding} />}
        />
      ) : null}
    </>
  )
}

/** "2026-12" and -1 is "2026-11". */
function shiftedMonth(month: string, by: number) {
  const [year, index] = month.split("-").map(Number)
  return new Date(Date.UTC(year, index - 1 + by, 1)).toISOString().slice(0, 7)
}

/** The months to pick from: none before the program began, up to its last, or a year ahead for one with no end. */
function monthChoices(startDay: Day, ends: Day | null, today: Day, shown: string) {
  const last = [ends?.slice(0, 7) ?? shiftedMonth(today.slice(0, 7), 12), today.slice(0, 7), shown].sort().at(-1)!
  const choices = []
  for (let month = startDay.slice(0, 7); month <= last; month = shiftedMonth(month, 1)) {
    choices.push({ value: month, label: formatMonth(`${month}-01`) })
  }
  return choices
}

/** Today's planned workout is dark; otherwise the dot follows how the date went. */
function dotFor(entry: CalendarDay, today: Day): DotKind {
  return entry.day === today && entry.status === "planned" ? "today" : entry.status
}

function LegendItem({ kind, label }: { kind: DotKind; label: string }) {
  return (
    <li className="flex items-center gap-1.5">
      <StatusDot kind={kind} />
      {label}
    </li>
  )
}

function StatusWords({ entry }: { entry: CalendarDay }) {
  const status = SCHEDULE_STATUS[entry.status]
  return (
    <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
      {entry.lightWeek ? (
        <span className="flex items-center gap-0.5">
          <FeatherIcon className="size-3" />
          Light
        </span>
      ) : null}
      {status.label}
    </span>
  )
}

function CalendarCell({
  day,
  today,
  inMonth,
  entry,
  pickedId,
  ends,
  onPick,
  onAdd,
}: {
  day: Day
  today: Day
  inMonth: boolean
  entry: CalendarDay | null
  pickedId: string | undefined
  /** The program's last day. */
  ends: boolean
  onPick: (scheduledId: string) => void
  /** A click on the date while it is empty. Left out when nothing can go there. */
  onAdd?: (day: Day) => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: day })
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "group/cell relative grid min-w-0 content-start gap-1.5 border-r border-b p-1.5 @4xl:p-2 [&:nth-child(7n)]:border-r-0 [&:nth-last-child(-n+7)]:border-b-0",
        !inMonth && "bg-muted/40",
        isOver && "bg-primary/10"
      )}
    >
      <div
        className={cn(
          "flex size-7 items-center justify-center rounded-full text-sm tabular-nums",
          !inMonth && "text-muted-foreground/60",
          day === today && "bg-foreground font-semibold text-background"
        )}
        aria-label={day === today ? "Today" : undefined}
      >
        {Number(day.slice(8))}
      </div>
      {entry ? (
        <CalendarEntry entry={entry} today={today} inMonth={inMonth} picked={entry.id === pickedId} onPick={onPick} />
      ) : onAdd ? (
        <button
          type="button"
          aria-label={`${day < today ? "Log" : "Plan"} a workout on ${formatDay(day)}`}
          className={cn("absolute inset-0 flex cursor-pointer items-center justify-center text-muted-foreground opacity-0 hover:opacity-100 focus-visible:opacity-100", focusRingInset)}
          onClick={() => onAdd(day)}
        >
          <PlusIcon className="size-4" />
        </button>
      ) : null}
      {ends ? <span className="truncate px-1 text-xs text-muted-foreground">Program ends</span> : null}
    </div>
  )
}

function CalendarEntry({
  entry,
  today,
  inMonth,
  picked,
  onPick,
}: {
  entry: CalendarDay
  today: Day
  inMonth: boolean
  picked: boolean
  onPick: (scheduledId: string) => void
}) {
  const movable = canMove(entry)
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: entry.id,
    disabled: !movable,
  })
  const status = SCHEDULE_STATUS[entry.status]
  const isToday = entry.day === today
  return (
    <button
      ref={setNodeRef}
      type="button"
      {...attributes}
      {...listeners}
      {...holdMark(entry.id)}
      aria-pressed={picked}
      aria-current={picked ? "true" : undefined}
      aria-label={`${entry.dayName}, ${formatDay(entry.day)}, ${status.label}${entry.lightWeek ? ", light week" : ""}`}
      onClick={() => onPick(entry.id)}
      style={transform ? { transform: `translate(${transform.x}px, ${transform.y}px)` } : undefined}
      className={cn(
        "relative z-10 flex w-full min-w-0 items-center gap-1.5 rounded-lg border bg-card px-1.5 py-1 text-left text-xs @4xl:px-2 @4xl:text-[13px] hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        (entry.status === "missed" || entry.status === "paused" || entry.status === "skipped" || !inMonth) &&
          "text-muted-foreground",
        isToday && "border-foreground ring-1 ring-foreground",
        picked && !isToday && "border-foreground",
        isDragging && "z-20 opacity-80",
        movable && "cursor-grab"
      )}
    >
      <StatusDot kind={dotFor(entry, today)} />
      <span className="min-w-0 flex-1 truncate">{entry.dayName}</span>
      {entry.lightWeek ? <FeatherIcon className="size-3 shrink-0 text-muted-foreground" aria-hidden /> : null}
    </button>
  )
}
