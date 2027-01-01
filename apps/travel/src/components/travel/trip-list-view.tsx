import * as React from "react"
import {
  closestCenter,
  DndContext,
  DragOverlay,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core"
import { arrayMove, SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { ChevronDownIcon } from "lucide-react"

import type { BoardActions } from "@/components/travel/board-actions"
import { DragCount } from "@/components/travel/board-card"
import { useCardMenu } from "@/components/travel/card-menu"
import { AddToDayMenu } from "@/components/travel/day-board-parts"
import { DescribeDay } from "@/components/travel/describe-day"
import { DayTick } from "@/components/travel/day-column"
import { PickedTime } from "@/components/travel/day-times"
import { FROM_TIME, type NewActivity } from "@/components/travel/new-activity"
import { useRepeatMenu } from "@/components/travel/repeat-menu"
import { typeOf, useTrip } from "@/components/travel/trip-context"
import { ActivityRow, FreeTimeRow, type ListCell, readFreeDrop, RepeatsRow } from "@/components/travel/trip-list-rows"
import { useRememberedFolds } from "@/components/travel/use-remembered-folds"
import { TimeChoices } from "@/components/travel/time-choices"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { useDayLabel } from "@/components/travel/use-day-label"
import { useDayPlan } from "@/components/travel/use-day-plan"
import type { PickedTimeRow } from "@/components/travel/use-day-times"
import type { TickedDays } from "@/components/travel/use-selected-days"
import { useDropped } from "@/components/travel/use-dropped"
import { useSharedDescriptions } from "@/components/travel/use-shared-descriptions"
import { useMinute } from "@/components/travel/use-minute"
import {
  SelectAllTableHead,
  SortableTableHeader,
  type SortableColumn,
} from "@/components/shared/sortable-table-header"
import { TableColumnsMenu, useTableColumns } from "@/components/shared/table-columns"
import { Button } from "@/components/ui/button"
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area"
import { Table, TableBody, TableCell, TableGroupRow, TableHead, TableRow } from "@/components/ui/table"
import type { Activity } from "@/lib/api/travel/trips"
import { boardColumns, columnKey, dayOfColumn, draggedCards, placeCards, withRepeats } from "@/lib/travel/board"
import { minutesInto, todaysDay } from "@/lib/travel/dates"
import { timeOfMinutes } from "@/lib/travel/day-hours"
import { freeStretches, withFreeTime, type Span } from "@/lib/travel/day-times"
import { landingColumn, scrollBoxTo, type DayJump } from "@/lib/travel/landing"
import { dropTimes } from "@/lib/travel/move-times"
import { foundRepeats, isRepeatCard, type RepeatCard } from "@/lib/travel/repeat-cards"
import { daysShowing } from "@/lib/travel/trip-days"
import { listFoldsKey } from "@/lib/travel/panel-keys"
import type { ListOrder } from "@/lib/travel/trip-search"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** "order" is the day's own order, the board's; the rest are columns. */
type Column = "order" | ListOrder

// A phone scrolls the table sideways with every column in it, so each keeps its heading there.
const SHOWN = "table-cell"
const COLUMNS: SortableColumn<Column>[] = [
  { key: "title", label: "Activity", column: "main" as const, className: "min-w-44" },
  { key: "order", label: "Time", column: "preview", className: SHOWN },
  { key: "type", label: "Type", column: "preview", className: SHOWN },
  { key: "cost", label: "Cost", column: "preview", className: SHOWN },
]

const HEADING_DROP = "heading:"
const NO_REPEATS: readonly RepeatCard[] = []
/** What its columns are saved under. Never renamed. */
const TABLE = "travel-trip-list"

/** The up and down arrows step through the rows, as in every table of the shell, and Enter opens the one they are on. */
function stepRows(event: React.KeyboardEvent<HTMLTableSectionElement>) {
  const { target, currentTarget } = event
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
  // In a cell's own dropdown, which is drawn elsewhere on the page.
  if (!(target instanceof HTMLElement) || !currentTarget.contains(target)) return
  if (event.key === "Enter" && target.matches(ROWS)) {
    event.preventDefault()
    target.click()
    return
  }
  const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0
  // A held row is moved by the arrows itself.
  if (!step || target.closest("input, textarea, [data-drag-grip]")) return
  const rows = [...currentTarget.querySelectorAll<HTMLElement>(ROWS)]
  event.preventDefault()
  rows[rows.findIndex((row) => row.contains(target)) + step]?.focus()
}
const ROWS = "tr[data-activity-id]"

/**
 * One day's rows as shown, its repeats and its free time among them in `drawn`, and how many more the search or a
 * filter hides. Two repeats or more are in `repeats` instead, in a row of their own.
 */
type Group = {
  key: string
  day: number | null
  label: string
  rows: Activity[]
  drawn: (Activity | RepeatCard | Span)[]
  repeats: RepeatCard[]
  hidden: number
}

/**
 * The List tab (task part 18): every activity as a row, grouped under its
 * day, Ideas last. Since 6 Nov 2026 it is drawn as Project's list is (Tyler:
 * "The list view should match that of the list view of the project app. Add
 * what make sense and ignore what doesnt"; `apps/project/src/components/project/task-list.tsx`):
 *
 * - a day's heading folds its rows, pressed anywhere or with the arrow that
 *   shows on pointing, remembered per trip in this browser; its "+" is the one
 *   a day on the Board has (Travel trips 4, part 22);
 * - rows sit tighter, each with a Done circle before the name, a Type that
 *   value that changes from its cell, a repeat's asking which days first
 *   (Travel trips 4, part 9; `activity-cells.tsx`). The ⋮ after the headings
 *   hides and moves the columns, and the arrow keys step through the rows;
 * - Activity, Type and Cost sort within each day; Time is the day's own order.
 *   The sort stays through another tab or a reload (Travel polish 7, part 4);
 * - Mass select, from the ⋮ or a row's right-click, shows tick boxes and, in
 *   the day's order, drag handles: a row dropped under another day moves there,
 *   and dragging a ticked row moves every ticked row (Travel features 6, part 6);
 * - a row's right-click is the board card's menu;
 * - a repeat is a row on each day it runs, which isn't ticked or dragged
 *   (Travel features 9, part 11), and two or more on a day are one row that
 *   opens (part 138);
 * - while the times show, each stretch of a day with nothing on is a row too,
 *   which adds an activity then and takes a dropped row (parts 136 and 137).
 *
 * Project's status, priority, person and due columns have no trip
 * counterpart, so they are left out. The count after a day's name stays out
 * (Tyler, 3 Nov 2026: "What is the 3 for?" ... "remove it").
 */
export function TripListView({
  activities: shown,
  repeats: shownRepeats = NO_REPEATS,
  newActivity,
  actions,
  selecting,
  selected,
  onToggleSelected,
  tickedDays,
  onSelectMany,
  onMassSelect,
  hideEmpty = false,
  foundDays,
  hidePast = false,
  pickedDays,
  showsTimes,
  showsFound = false,
  jump,
  sort,
  direction,
  onSort,
}: {
  activities: Activity[]
  repeats?: readonly RepeatCard[]
  /** Filter's Empty days is on Hide (Travel features 8, part 8). */
  hideEmpty?: boolean
  /** The days a search found by their description alone (Travel features 9, part 107). */
  foundDays?: ReadonlySet<number>
  /** The header's ⋮ hides the days that have passed. */
  hidePast?: boolean
  /** The days Free time and Weekday in Filter leave, or null with neither set. */
  pickedDays?: ReadonlySet<number> | null
  /** Whether a day lists its free time, as on the Board. Left off while a search or a filter is on. */
  showsTimes?: (day: number) => boolean
  /** A search or a filter is on, so a day's repeats start open: what it found is never folded out of sight. */
  showsFound?: boolean
  jump: DayJump
  /** The column sorted by, and which way. The trip page's address holds them (Travel polish 7, part 4). */
  sort: Column
  direction: "asc" | "desc"
  onSort: (sort: Column, direction: "asc" | "desc") => void
  /** The New activity dropdown, from a heading's "+" or from free time at its start. */
  newActivity: NewActivity
  actions: BoardActions
  selecting: boolean
  selected: ReadonlySet<string>
  onToggleSelected: (id: string) => void
  /** The days ticked by their headings (Travel features 9, part 149). */
  tickedDays?: TickedDays
  /** Ticks every id given, or clears them when every one is already ticked. */
  onSelectMany: (ids: string[]) => void
  /** Mass select on or off from a row's right-click, that row ticked as it comes on. */
  onMassSelect?: (tickId?: string) => void
}) {
  const dayLabel = useDayLabel()
  const { page, typesById, openActivity, openActivityId, landOn, readOnly } = useTrip()
  const { trip } = page
  const today = todaysDay(trip)
  // The sorted column turns round; another one starts from its first.
  const toggleSort = (column: Column) => onSort(column, column === sort && direction === "asc" ? "desc" : "asc")
  const folds = useRememberedFolds(listFoldsKey(trip.id))
  const cardMenu = useCardMenu(onMassSelect && { on: selecting, onToggle: onMassSelect })
  const { actions: repeatActions, openMenu: openRepeatMenu, menu: repeatMenu } = useRepeatMenu()
  const [held, setHeld] = React.useState<{ activity: Activity; group: string[] } | null>(null)
  // Every card on the trip, the rows just dropped already in their new places, as on the board.
  const { activities: all, dayInfo, hold } = useDropped(page)
  const shared = useSharedDescriptions(dayInfo, hold)
  const [describing, setDescribing] = React.useState<number | null>(null)
  const activities = React.useMemo(() => {
    const ids = new Set(shown.map((activity) => activity.id))
    return all.filter((activity) => ids.has(activity.id))
  }, [all, shown])
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }))
  const dndId = React.useId()
  const canSelect = selecting && !readOnly
  const canDrag = canSelect && sort === "order" && direction === "asc" && !actions.busy

  const plan = useDayPlan()
  const now = useMinute()
  const inOrder = sort === "order" && direction === "asc"
  /** A day's free stretches, today's from now on, while the List is in the days' order. */
  const freeOn = React.useCallback(
    (day: number): Span[] => {
      if (!inOrder || !showsTimes?.(day)) return []
      const hours = plan.hoursOn(day)
      const gone = now && minutesInto(trip, day, hours.end, now)
      const start = gone === null || gone <= hours.start ? hours.start : hours.start + Math.ceil((gone - hours.start) / hours.step) * hours.step
      return freeStretches(plan.taken(day), { ...hours, start })
    },
    [inOrder, now, plan, showsTimes, trip]
  )
  const [picked, setPicked] = React.useState<PickedTimeRow | null>(null)
  // The free time whose two choices are open (Travel features 11, part 5).
  const [choosing, setChoosing] = React.useState<PickedTimeRow | null>(null)
  // The days whose repeats do the other thing than the rest: open, or shut while a search or a filter has found some.
  const [flipped, setFlipped] = React.useState<ReadonlySet<string>>(new Set())
  const repeatsKey = (key: string) => `${showsFound ? "found" : "all"} ${key}`
  const repeatsOpen = (key: string) => flipped.has(repeatsKey(key)) !== showsFound
  const toggleRepeats = (key: string) =>
    setFlipped((was) => {
      const next = new Set(was)
      if (!next.delete(repeatsKey(key))) next.add(repeatsKey(key))
      return next
    })

  const groups = React.useMemo<Group[]>(() => {
    const columns = boardColumns(trip.days, activities)
    const whole = boardColumns(trip.days, all)
    const rowsOf = (key: string) => {
      const rows = columns.get(key) ?? []
      const drawn = sorted(withRepeats(rows, shownRepeats.filter((card) => columnKey(card.day) === key)))
      const own = drawn.filter((row): row is Activity => !isRepeatCard(row))
      const repeats = drawn.filter(isRepeatCard)
      // Two times a day is one repeat, so by itself it shows as it is.
      const folds = new Set(repeats.map((card) => card.repeat.seriesId)).size > 1
      const day = dayOfColumn(key)
      return {
        rows: own,
        drawn: withFreeTime<Activity | RepeatCard>(folds ? own : drawn, day === null ? [] : freeOn(day)),
        repeats: folds ? repeats : [],
        hidden: (whole.get(key)?.length ?? 0) - rows.length,
      }
    }
    const sign = direction === "asc" ? 1 : -1
    const sorted = (rows: (Activity | RepeatCard)[]) =>
      sort === "order"
        ? direction === "asc"
          ? rows
          : [...rows].reverse()
        : [...rows].sort((a, b) => {
            if (sort === "title") return a.title.localeCompare(b.title) * sign
            // A row with no type or no cost goes last, whichever way the column runs (Travel polish 8, part 10).
            const [left, right] =
              sort === "type" ? [a, b].map((row) => typeOf(row, typesById)?.name ?? null) : [a.costCents, b.costCents]
            if (left === null || right === null) {
              return Number(left === null) - Number(right === null) || a.title.localeCompare(b.title)
            }
            const order = typeof left === "string" ? left.localeCompare(String(right)) : left - Number(right)
            return order * sign || a.title.localeCompare(b.title)
          })
    const days = daysShowing(trip.days, [...activities, ...foundRepeats(shownRepeats)], { hideEmpty, hidePast, today, foundDays, picked: pickedDays }).map((day) => ({
      key: columnKey(day),
      day,
      label: dayLabel(day, trip.startDate, today),
      ...rowsOf(columnKey(day)),
    }))
    return [...days, { key: columnKey(null), day: null, label: "Ideas", ...rowsOf(columnKey(null)) }]
  }, [activities, all, dayLabel, direction, foundDays, freeOn, hideEmpty, hidePast, pickedDays, shownRepeats, sort, today, trip.days, trip.startDate, typesById])

  // The List opens on the open activity's day, or today's, read once so a click or a drag never moves it
  // (Travel polish 5, part 22). A frame later, once the folded days are read, so the rows above are their real height.
  const area = React.useRef<HTMLDivElement>(null)
  const [opensOn] = React.useState(() => landingColumn(landOn, page.activities, trip.days, today))
  const showHeading = React.useCallback((key: string) => {
    const frame = window.requestAnimationFrame(() => {
      const box = area.current?.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]") ?? null
      scrollBoxTo(box, box?.querySelector<HTMLElement>(`[data-day-heading="${key}"]`) ?? null)
    })
    return () => window.cancelAnimationFrame(frame)
  }, [])
  React.useEffect(() => (opensOn ? showHeading(opensOn) : undefined), [opensOn, showHeading])

  // Jump to a day (Travel polish 6, part 31): a folded day opens and its heading goes to the top. One asked for
  // before this tab opened is over.
  const seenJump = React.useRef(jump)
  const { unfold } = folds
  React.useEffect(() => {
    if (!jump || jump === seenJump.current) return
    seenJump.current = jump
    const key = columnKey(jump.day)
    unfold(key)
    showHeading(key)
  }, [jump, showHeading, unfold])

  const byId = React.useMemo(() => new Map(activities.map((activity) => [activity.id, activity])), [activities])
  // Select all ticks only the rows in view, never those under a folded day.
  const shownIds = groups.flatMap((group) => (folds.folded(group.key) ? [] : group.rows.map((row) => row.id)))
  const allTicked = shownIds.length > 0 && shownIds.every((id) => selected.has(id))
  const someTicked = shownIds.some((id) => selected.has(id))
  // A row's right-click menu holds Delete, as the Trips table's does (Travel polish part 16), so the last column holds the ⋮ alone.
  const arranged = useTableColumns(TABLE, COLUMNS)
  const columns = arranged.shown.map((index) => COLUMNS[index])
  const cells = columns.slice(1).map((column) => column.key as ListCell)
  const colSpan = columns.length + 1 + (canSelect ? 1 : 0)

  function onDragStart(event: DragStartEvent) {
    const activity = byId.get(String(event.active.id).split("|")[1])
    setHeld(activity ? { activity, group: draggedCards(boardColumns(trip.days, activities), selected, activity.id) } : null)
  }

  /** A row let go: under its own day it takes its new place; under another day, it moves there. */
  function onDragEnd(event: DragEndEvent) {
    const group = held?.group
    setHeld(null)
    const [fromKey, activityId] = String(event.active.id).split("|")
    const over = event.over ? String(event.over.id) : null
    const activity = byId.get(activityId)
    if (!over || !activity) return
    const free = readFreeDrop(over)
    if (free) {
      const ids = held ? held.group : [activityId]
      const { times, line } = dropTimes(
        ids.flatMap((id) => byId.get(id) ?? []),
        free.start,
        plan.taken(free.day).filter((other) => !ids.includes(other.id)),
        plan.hoursOn(free.day).end
      )
      const order = [...all.filter((card) => card.day === free.day && !ids.includes(card.id)).map((card) => card.id), ...ids]
      const cards = placeCards(all, activityId, free.day, order, ids, times)
      if (cards) hold({ cards }, () => actions.moveTo(activity, free.day, order, ids, times))
      if (line) showErrorToast(line)
      return
    }
    const toKey = over.startsWith(HEADING_DROP) ? over.slice(HEADING_DROP.length) : over.split("|")[0]
    const target = groups.find((group) => group.key === toKey)
    if (!target) return
    const rows = target.rows.map((row) => row.id)
    const at = rows.indexOf(over.split("|")[1])
    let order: string[]
    if (at >= 0 && fromKey === toKey) {
      order = arrayMove(rows, rows.indexOf(activityId), at)
    } else {
      // Under another day it goes above the row it was let go on, or below it from that row's lower half.
      const rest = rows.filter((id) => id !== activityId)
      const top = event.active.rect.current.translated?.top ?? 0
      const below = event.over ? top > event.over.rect.top + event.over.rect.height / 2 : false
      const place = at < 0 ? rest.length : at + (below ? 1 : 0)
      order = [...rest.slice(0, place), activityId, ...rest.slice(place)]
    }
    const cards = placeCards(all, activityId, target.day, order, group)
    if (cards) hold({ cards }, () => actions.moveTo(activity, target.day, order, group))
  }

  const repeatRow = (card: RepeatCard, key: string, inset = false) => (
    <ActivityRow
      key={card.id}
      cells={cells}
      dragId={`${key}|${card.id}`}
      activity={card}
      inset={inset}
      open={card.id === openActivityId}
      canSelect={canSelect}
      onOpen={() => openActivity(card.id)}
      onDone={() => repeatActions.setDays(card.repeat.id, [card.run!], { done: !card.done })}
      onMenu={openRepeatMenu && ((at) => openRepeatMenu(card, at))}
    />
  )

  return (
    <ScrollArea ref={area} className="min-h-0 flex-1" viewportClassName="h-full">
      {canSelect && (sort !== "order" || direction !== "asc") ? (
        <div className="flex items-center gap-2 border-b px-4 py-2 text-sm text-muted-foreground">
          Sorted by a column, so rows can't be dragged.
          {/* Back to the day's own order, first to last: from another column, or from the order turned round. */}
          <Button type="button" variant="ghost" size="sm" onClick={() => toggleSort("order")}>
            Use the day's order
          </Button>
        </div>
      ) : null}
      <DndContext id={dndId} sensors={sensors} collisionDetection={closestCenter} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setHeld(null)}>
        {/* The first column 16px in, where the List tab's word starts, and the last 12px in, the header's own
            padding, as Project's list lines up with its header. With Mass select on, the tick box column is only as
            wide as the box and the drag handle sits close to it. */}
        <Table
          containerClassName="overflow-visible"
          className="[&_td:first-child]:pl-4 [&_td:last-child]:pr-3 [&_th:first-child]:pl-4 [&_th:last-child]:pr-3 [&_[data-column=select]]:w-8 [&_[data-column=select]]:min-w-8 [&_[data-column=select]+*]:pl-2"
        >
          <SortableTableHeader
            columns={columns}
            sort={sort}
            direction={direction}
            onSort={toggleSort}
            leading={
              canSelect ? (
                <SelectAllTableHead
                  noun="activities"
                  disabled={shownIds.length === 0}
                  checked={allTicked ? true : someTicked ? "indeterminate" : false}
                  onCheckedChange={() => onSelectMany(shownIds)}
                />
              ) : null
            }
            trailing={
              <TableHead column="meta" className="w-8 p-0 text-right">
                <TableColumnsMenu
                  name={TABLE}
                  columns={COLUMNS}
                  arranged={arranged}
                  onHide={(key) => {
                    if (key === sort) onSort("order", "asc")
                  }}
                />
              </TableHead>
            }
          />
          <TableBody onKeyDown={stepRows}>
            {groups.map((group) => {
              const folded = folds.folded(group.key)
              return (
                <React.Fragment key={group.key}>
                  <DayHeading
                    groupKey={group.key}
                    label={group.label}
                    colSpan={colSpan}
                    dropZone={Boolean(held)}
                    onToggle={() => folds.toggle(group.key)}
                    tick={
                      selecting && tickedDays && group.day !== null ? (
                        <DayTick day={group.day} ticked={tickedDays.days.includes(group.day)} onToggle={() => tickedDays.toggle(group.day!)} />
                      ) : null
                    }
                  >
                    {readOnly ? null : (
                      <AddToDayMenu
                        columnKey={`list-${group.key}`}
                        day={group.day}
                        label={group.label}
                        size="icon-xs"
                        className="opacity-0 group-hover/table-group:opacity-100 focus-within:opacity-100 has-aria-expanded:opacity-100 [@media(hover:none)]:opacity-100"
                        newActivity={newActivity}
                        described={group.day !== null && dayInfo[group.day - 1].note !== ""}
                        onDescribe={() => setDescribing(group.day)}
                      />
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label={folded ? `Unfold ${group.label}` : `Fold ${group.label}`}
                      aria-expanded={!folded}
                      className="opacity-0 group-hover/table-group:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
                      onClick={() => folds.toggle(group.key)}
                    >
                      <ChevronDownIcon className={cn("size-3.5 transition-transform", folded && "-rotate-90")} />
                    </Button>
                  </DayHeading>
                  {!folded && group.day !== null && foundDays?.has(group.day) ? (
                    <TableRow>
                      <TableCell colSpan={colSpan} className="py-1.5 text-xs text-muted-foreground">
                        Found by its description
                      </TableCell>
                    </TableRow>
                  ) : null}
                  {!folded && group.repeats.length ? (
                    <RepeatsRow
                      label={group.label}
                      count={new Set(group.repeats.map((card) => card.repeat.seriesId)).size}
                      open={repeatsOpen(group.key)}
                      colSpan={colSpan}
                      onToggle={() => toggleRepeats(group.key)}
                    />
                  ) : null}
                  {!folded && repeatsOpen(group.key) ? group.repeats.map((card) => repeatRow(card, group.key, true)) : null}
                  {folded || (group.repeats.length && !group.drawn.length && !group.hidden) ? null : group.drawn.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={colSpan} className="py-1.5 text-xs text-muted-foreground">
                        {group.hidden ? `${group.hidden} hidden by the filter` : "Nothing planned"}
                      </TableCell>
                    </TableRow>
                  ) : (
                    <SortableContext items={group.rows.map((row) => `${group.key}|${row.id}`)} strategy={verticalListSortingStrategy}>
                      {group.drawn.map((activity) =>
                        "start" in activity ? (
                          <FreeTimeRow
                            key={`free ${activity.start}`}
                            day={group.day!}
                            label={group.label}
                            stretch={activity}
                            colSpan={colSpan}
                            dropZone={Boolean(held)}
                            onPick={(row) => {
                              setChoosing({ day: group.day!, minutes: activity.start, row, box: row.getBoundingClientRect() })
                            }}
                          />
                        ) : isRepeatCard(activity) ? (
                          repeatRow(activity, group.key)
                        ) : (
                          <ActivityRow
                            key={activity.id}
                            cells={cells}
                            dragId={`${group.key}|${activity.id}`}
                            activity={activity}
                            open={activity.id === openActivityId}
                            canSelect={canSelect}
                            canDrag={canDrag}
                            dragged={held?.group.includes(activity.id)}
                            ticked={selected.has(activity.id)}
                            onTick={() => onToggleSelected(activity.id)}
                            onOpen={() => openActivity(activity.id)}
                            onDone={() => actions.setField(activity, { done: !activity.done })}
                            onMenu={cardMenu.openMenu && ((at) => cardMenu.openMenu!(activity.id, at))}
                          />
                        )
                      )}
                      {group.hidden ? (
                        <TableRow>
                          <TableCell colSpan={colSpan} className="py-1.5 text-xs text-muted-foreground">
                            {group.hidden} hidden by the filter
                          </TableCell>
                        </TableRow>
                      ) : null}
                    </SortableContext>
                  )}
                </React.Fragment>
              )
            })}
          </TableBody>
        </Table>
        <DragOverlay dropAnimation={null}>
          {held ? (
            <div className="flex items-center gap-2 rounded-md border bg-background px-3 py-2 text-sm font-medium shadow-md">
              <ActivityTypeIcon type={typeOf(held.activity, typesById)} />
              {held.activity.title}
              {held.group.length > 1 ? <DragCount count={held.group.length} /> : null}
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
      <ScrollBar orientation="horizontal" />
      {picked ? newActivity(FROM_TIME, picked.day, <PickedTime picked={picked} />) : null}
      {choosing ? (
        <TimeChoices
          key={`${choosing.day}-${choosing.minutes}`}
          picked={choosing}
          quick={newActivity.quick}
          onForm={(time, more) => {
            setPicked(time)
            newActivity.open(FROM_TIME, time.day, timeOfMinutes(time.minutes), more)
          }}
          onClose={() => setChoosing(null)}
        />
      ) : null}
      {repeatMenu}
      {cardMenu.menu}
      {describing === null ? null : (
        <DescribeDay key={describing} day={describing} note={dayInfo[describing - 1].note} descriptions={shared.descriptions} onClose={() => setDescribing(null)} />
      )}
      {shared.question}
    </ScrollArea>
  )
}

/**
 * A day's heading, its name 16px in like the first column, at 14px and grey
 * with 10px above and below (Tyler, 3 Nov 2026: "this font should be bigger and
 * have more spacing", "make it gray color"). Pressed anywhere but a button, it
 * folds. While a row is held it takes a drop too, so an empty day can take one.
 */
function DayHeading({
  groupKey,
  label,
  colSpan,
  dropZone,
  onToggle,
  tick,
  children,
}: {
  groupKey: string
  label: string
  colSpan: number
  dropZone: boolean
  onToggle: () => void
  /** The day's tick box, before its name. */
  tick: React.ReactNode
  children: React.ReactNode
}) {
  const { setNodeRef } = useDroppable({ id: `${HEADING_DROP}${groupKey}`, disabled: !dropZone })
  return (
    <TableGroupRow
      ref={setNodeRef}
      data-day-heading={groupKey}
      colSpan={colSpan}
      inset="1rem"
      label={
        tick ? (
          <span className="flex items-center gap-2">
            {tick}
            {label}
          </span>
        ) : (
          label
        )
      }
      className="cursor-pointer select-none [&>td]:py-2.5 [&>td]:text-sm [&>td]:text-muted-foreground"
      onClick={(event) => {
        const target = event.target
        if (target instanceof Element && target.closest("button, a, input, [role=menu]")) return
        onToggle()
      }}
    >
      {children}
    </TableGroupRow>
  )
}
