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
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { CheckIcon, ChevronDownIcon, CircleCheckIcon, CircleIcon, GripVerticalIcon, PlusIcon } from "lucide-react"

import { MustDoMark } from "@/components/travel/activity-card"
import type { BoardActions } from "@/components/travel/board-actions"
import { CardMenu, DragCount } from "@/components/travel/board-card"
import { dayLabel } from "@/components/travel/new-activity"
import { typeOf, useTrip } from "@/components/travel/trip-context"
import { useRememberedFolds } from "@/components/travel/use-remembered-folds"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { useDoneTick } from "@/components/travel/use-done-tick"
import { useDropped } from "@/components/travel/use-dropped"
import { useLongPress } from "@/components/travel/use-long-press"
import { useSaveActivity } from "@/components/travel/use-save-activity"
import {
  SelectAllTableHead,
  SortableTableHeader,
  type SortableColumn,
} from "@/components/shared/sortable-table-header"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area"
import { Table, TableBody, TableCell, TableGroupRow, TableRow } from "@/components/ui/table"
import type { Activity } from "@/lib/api/travel/trips"
import { boardColumns, columnKey, draggedCards, formatWhen, placeCards } from "@/lib/travel/board"
import { todaysDay } from "@/lib/travel/dates"
import { landingColumn, scrollBoxTo, type DayJump } from "@/lib/travel/landing"
import { daysShowing } from "@/lib/travel/trip-days"
import { listFoldsKey } from "@/lib/travel/panel-keys"
import { formatMoney } from "@/lib/travel/rules"
import type { ListOrder } from "@/lib/travel/trip-search"
import { cn } from "@/lib/utils"

/** "order" is the day's own order, the board's; the rest are columns. */
type Column = "order" | ListOrder

const COLUMNS: SortableColumn<Column>[] = [
  { key: "title", label: "Activity", column: "main", className: "min-w-24" },
  { key: "order", label: "Time", column: "preview" },
  { key: "type", label: "Type", column: "preview" },
  { key: "cost", label: "Cost", column: "preview" },
]

const HEADING_DROP = "heading:"
const NO_TYPE = "none"

/** One day's rows as shown, and how many more the search or a filter hides. */
type Group = { key: string; day: number | null; label: string; rows: Activity[]; hidden: number }

/**
 * The List tab (task part 18): every activity as a row, grouped under its
 * day, Ideas last. Since 6 Nov 2026 it is drawn as Project's list is (Tyler:
 * "The list view should match that of the list view of the project app. Add
 * what make sense and ignore what doesnt"; `apps/project/src/components/project/task-list.tsx`):
 *
 * - a day's heading folds its rows, pressed anywhere or with the arrow that
 *   shows on pointing, remembered per trip in this browser; its "+" opens New
 *   activity set to that day;
 * - rows sit tighter, each with a Done circle before the name, a Type that
 *   changes from its cell, and Delete at the end (a press on the row opens
 *   it, so Project's open cog is left out: it pushed Delete past the panel's
 *   edge at 1440 wide);
 * - Activity, Type and Cost sort within each day; Time is the day's own order.
 *   The sort stays through another tab or a reload (Travel polish 7, part 4);
 * - Mass select, from the ⋮ or a row's right-click, shows tick boxes and, in
 *   the day's order, drag handles: a row dropped under another day moves there,
 *   and dragging a ticked row moves every ticked row (Travel features 6, part 6);
 * - a row's right-click is the board card's menu.
 *
 * Project's status, priority, person and due columns have no trip
 * counterpart, so they are left out. The count after a day's name stays out
 * (Tyler, 3 Nov 2026: "What is the 3 for?" ... "remove it").
 */
export function TripListView({
  activities: shown,
  newActivity,
  actions,
  selecting,
  selected,
  onToggleSelected,
  onSelectMany,
  onMassSelect,
  hideEmpty = false,
  hidePast = false,
  jump,
  sort,
  direction,
  onSort,
}: {
  activities: Activity[]
  /** Filter's Empty days is on Hide (Travel features 8, part 8). */
  hideEmpty?: boolean
  /** The header's ⋮ hides the days that have passed. */
  hidePast?: boolean
  jump: DayJump
  /** The column sorted by, and which way. The trip page's address holds them (Travel polish 7, part 4). */
  sort: Column
  direction: "asc" | "desc"
  onSort: (sort: Column, direction: "asc" | "desc") => void
  /** The New activity dropdown, opened from a heading's "+" already set to its day. */
  newActivity: (key: string, day: number | null, trigger: React.ReactNode) => React.ReactNode
  actions: BoardActions
  selecting: boolean
  selected: ReadonlySet<string>
  onToggleSelected: (id: string) => void
  /** Ticks every id given, or clears them when every one is already ticked. */
  onSelectMany: (ids: string[]) => void
  /** Mass select on or off from a row's right-click, that row ticked as it comes on. */
  onMassSelect?: (tickId?: string) => void
}) {
  const { page, typesById, openActivity, openActivityId, landOn, readOnly } = useTrip()
  const { trip } = page
  const today = todaysDay(trip)
  // The sorted column turns round; another one starts from its first.
  const toggleSort = (column: Column) => onSort(column, column === sort && direction === "asc" ? "desc" : "asc")
  const folds = useRememberedFolds(listFoldsKey(trip.id))
  const [menu, setMenu] = React.useState<{ id: string; at: { x: number; y: number } } | null>(null)
  const [held, setHeld] = React.useState<{ activity: Activity; group: string[] } | null>(null)
  // Every card on the trip, the rows just dropped already in their new places, as on the board.
  const { activities: all, hold } = useDropped(page)
  const activities = React.useMemo(() => {
    const ids = new Set(shown.map((activity) => activity.id))
    return all.filter((activity) => ids.has(activity.id))
  }, [all, shown])
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }))
  const dndId = React.useId()
  const canSelect = selecting && !readOnly
  const canDrag = canSelect && sort === "order" && direction === "asc" && !actions.busy

  const groups = React.useMemo<Group[]>(() => {
    const columns = boardColumns(trip.days, activities)
    const whole = boardColumns(trip.days, all)
    const rowsOf = (key: string) => {
      const rows = columns.get(key) ?? []
      return { rows: sorted(rows), hidden: (whole.get(key)?.length ?? 0) - rows.length }
    }
    const sign = direction === "asc" ? 1 : -1
    const sorted = (rows: Activity[]) =>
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
    const days = daysShowing(trip.days, activities, { hideEmpty, hidePast, today }).map((day) => ({
      key: columnKey(day),
      day,
      label: dayLabel(day, trip.startDate, today),
      ...rowsOf(columnKey(day)),
    }))
    return [...days, { key: columnKey(null), day: null, label: "Ideas", ...rowsOf(columnKey(null)) }]
  }, [activities, all, direction, hideEmpty, hidePast, sort, today, trip.days, trip.startDate, typesById])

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
  // No actions column: a row's right-click menu holds Delete, as the Trips table's does (Travel polish part 16).
  const colSpan = COLUMNS.length + (canSelect ? 1 : 0)
  const menuActivity = menu ? byId.get(menu.id) : undefined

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
            columns={COLUMNS}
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
          />
          <TableBody>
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
                  >
                    {readOnly
                      ? null
                      : newActivity(
                          `list-${group.key}`,
                          group.day,
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            aria-label={`Add an activity to ${group.label}`}
                            className="opacity-0 group-hover/table-group:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100 [@media(hover:none)]:opacity-100"
                          >
                            <PlusIcon className="size-3.5" />
                          </Button>
                        )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label={folded ? `Open ${group.label}` : `Fold ${group.label}`}
                      aria-expanded={!folded}
                      className="opacity-0 group-hover/table-group:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
                      onClick={() => folds.toggle(group.key)}
                    >
                      <ChevronDownIcon className={cn("size-3.5 transition-transform", folded && "-rotate-90")} />
                    </Button>
                  </DayHeading>
                  {folded ? null : group.rows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={colSpan} className="py-1.5 text-xs text-muted-foreground">
                        {group.hidden ? `${group.hidden} hidden by the filter` : "Nothing planned"}
                      </TableCell>
                    </TableRow>
                  ) : (
                    <SortableContext items={group.rows.map((row) => `${group.key}|${row.id}`)} strategy={verticalListSortingStrategy}>
                      {group.rows.map((activity) => (
                        <ActivityRow
                          key={activity.id}
                          dragId={`${group.key}|${activity.id}`}
                          activity={activity}
                          open={activity.id === openActivityId}
                          canSelect={canSelect}
                          canDrag={canDrag}
                          dragged={held?.group.includes(activity.id)}
                          ticked={selected.has(activity.id)}
                          onTick={() => onToggleSelected(activity.id)}
                          onOpen={() => openActivity(activity.id)}
                          actions={actions}
                          onMenu={readOnly ? undefined : (at) => setMenu({ id: activity.id, at })}
                        />
                      ))}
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
  children,
}: {
  groupKey: string
  label: string
  colSpan: number
  dropZone: boolean
  onToggle: () => void
  children: React.ReactNode
}) {
  const { setNodeRef } = useDroppable({ id: `${HEADING_DROP}${groupKey}`, disabled: !dropZone })
  return (
    <TableGroupRow
      ref={setNodeRef}
      data-day-heading={groupKey}
      colSpan={colSpan}
      inset="1rem"
      label={label}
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

function ActivityRow({
  dragId,
  activity,
  open,
  canSelect,
  canDrag,
  dragged,
  ticked,
  onTick,
  onOpen,
  actions,
  onMenu,
}: {
  dragId: string
  activity: Activity
  open: boolean
  canSelect: boolean
  canDrag: boolean
  /** One of the ticked rows a drag is moving. */
  dragged?: boolean
  ticked: boolean
  onTick: () => void
  onOpen: () => void
  actions: BoardActions
  onMenu?: (at: { x: number; y: number }) => void
}) {
  const { page, typesById, readOnly } = useTrip()
  const type = typeOf(activity, typesById)
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: dragId,
    disabled: !canDrag,
  })
  const style: React.CSSProperties | undefined = transform ? { transform: `translate3d(0, ${transform.y}px, 0)`, transition } : undefined
  const { done, saving, press } = useDoneTick(activity.done, () => actions.setField(activity, { done: !activity.done }))
  const longPress = useLongPress(onMenu)
  return (
    <TableRow
      ref={setNodeRef}
      style={style}
      data-activity-id={activity.id}
      aria-current={open || undefined}
      // A little tighter than the shell's rows, as Project's list is.
      className={cn("group [&>td]:py-1", open && "bg-muted/60", done && "text-muted-foreground", (isDragging || dragged) && "opacity-40",
        // Holding a row on a phone opens its menu rather than selecting its words.
        onMenu && "[@media(hover:none)]:select-none [@media(hover:none)]:[-webkit-touch-callout:none]")}
      rowAction={onOpen}
      {...longPress}
      onContextMenu={(event) => {
        if (!onMenu) return
        event.preventDefault()
        onMenu({ x: event.clientX, y: event.clientY })
      }}
    >
      {canSelect ? (
        <TableCell column="select">
          <Checkbox checked={ticked} onCheckedChange={onTick} aria-label={`Select ${activity.title}`} />
        </TableCell>
      ) : null}
      {/* Takes the width the other columns leave and cuts a long name short, so the row never runs past the panel. */}
      <TableCell column="main" className="w-full min-w-24 max-w-0">
        <span className="flex min-w-0 items-center gap-2">
          {canDrag ? (
            <button
              type="button"
              ref={setActivatorNodeRef}
              {...listeners}
              {...attributes}
              aria-label={`Drag ${activity.title} to another place or day`}
              className="-ml-1 flex size-6 shrink-0 cursor-grab items-center justify-center rounded text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <GripVerticalIcon className="size-4" aria-hidden />
            </button>
          ) : null}
          {/* The circle as it was, green once done (Tyler, 6 Nov 2026: "make the checkbox green color", then
              "it was eaasier to see, just chanbge the color"). */}
          {readOnly ? (
            activity.done ? (
              <CircleCheckIcon className="size-4 shrink-0 text-green-600" aria-label="Done" />
            ) : (
              <CircleIcon className="size-4 shrink-0 text-muted-foreground" aria-label="Not done" />
            )
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={done ? `Mark ${activity.title} not done` : `Mark ${activity.title} done`}
              aria-pressed={done}
              aria-busy={saving}
              className="shrink-0"
              onClick={press}
            >
              {done ? (
                <CircleCheckIcon className="size-4 text-green-600" />
              ) : (
                <CircleIcon className="size-4 text-muted-foreground" />
              )}
            </Button>
          )}
          <span className={cn("truncate font-medium", done && "line-through")}>{activity.title}</span>
          {activity.mustDo ? <MustDoMark /> : null}
          {activity.nights && activity.nights > 1 ? (
            <span className="shrink-0 text-xs text-muted-foreground">{activity.nights} nights</span>
          ) : null}
        </span>
      </TableCell>
      <TableCell column="preview" className="tabular-nums">
        {formatWhen(activity) ?? ""}
      </TableCell>
      <TableCell column="preview">
        {readOnly ? (
          <span className="flex items-center gap-1.5">
            <ActivityTypeIcon type={type} />
            {type?.name ?? ""}
          </span>
        ) : (
          <TypeCellMenu activity={activity} />
        )}
      </TableCell>
      <TableCell column="preview" className="tabular-nums">
        {activity.costCents !== null ? formatMoney(activity.costCents, page.trip.currency) : ""}
      </TableCell>
    </TableRow>
  )
}

/** The Type cell, a dropdown of the person's types that saves on a pick, as Project's cells are. */
function TypeCellMenu({ activity }: { activity: Activity }) {
  const { page, typesById } = useTrip()
  const [save, busy] = useSaveActivity(activity.id)
  const type = typeOf(activity, typesById)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={busy}
          aria-label={`Type: ${type?.name ?? "No type"}. Change it`}
          className="-ml-2 h-7 gap-1.5 px-2 font-normal"
        >
          <ActivityTypeIcon type={type} />
          <span className={cn(!type && "text-muted-foreground")}>{type?.name ?? "No type"}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-[min(60vh,24rem)] min-w-48">
        {[{ id: NO_TYPE, name: "No type" }, ...page.types].map((each) => {
          const picked = (activity.typeId ?? NO_TYPE) === each.id
          return (
            <DropdownMenuItem
              key={each.id}
              onSelect={() => {
                if (!picked) void save({ typeId: each.id === NO_TYPE ? null : each.id })
              }}
            >
              {each.id === NO_TYPE ? (
                <span className="text-muted-foreground">No type</span>
              ) : (
                <>
                  <ActivityTypeIcon type={typesById.get(each.id)} />
                  {each.name}
                </>
              )}
              {picked ? <CheckIcon className="ml-auto size-4" aria-label="Picked" /> : null}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
