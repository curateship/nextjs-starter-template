import * as React from "react"
import { useDroppable } from "@dnd-kit/core"
import { useSortable } from "@dnd-kit/sortable"
import { ChevronDownIcon, GripVerticalIcon, RepeatIcon } from "lucide-react"

import { MustDoMark, onDaysWords, RepeatMark } from "@/components/travel/activity-card"
import { ActivityNameCell, ActivityTypeCell, CostCell, TimeCell } from "@/components/travel/activity-cells"
import { DoneTick } from "@/components/travel/done-tick"
import { useTrip } from "@/components/travel/trip-context"
import { useDoneTick } from "@/components/travel/use-done-tick"
import { useLongPress } from "@/components/travel/use-long-press"
import { Checkbox } from "@/components/ui/checkbox"
import { TableCell, TableRow } from "@/components/ui/table"
import type { Activity } from "@/lib/api/travel/trips"
import { formatTime } from "@/lib/travel/board"
import { timeOfMinutes } from "@/lib/travel/day-hours"
import type { Span } from "@/lib/travel/day-times"
import type { RepeatCard } from "@/lib/travel/repeat-cards"
import { cn } from "@/lib/utils"

/** What a row let go on a free row is over, such as "free:3|630". */
const FREE_DROP = "free:"
const freeDropId = (day: number, start: number) => `${FREE_DROP}${day}|${start}`
/** The day and the time of a free row a row was let go on, or null for anything else. */
export function readFreeDrop(id: string) {
  if (!id.startsWith(FREE_DROP)) return null
  const [day, start] = id.slice(FREE_DROP.length).split("|").map(Number)
  return { day, start }
}

/**
 * A stretch of a day with nothing on, between its rows (Travel features 9,
 * part 136): "10:30 AM to 1:00 PM free". A click opens New activity at its
 * start, and a row let go on it starts then (part 137). With no signal it is
 * plain words.
 */
export function FreeTimeRow({
  day,
  label,
  stretch,
  colSpan,
  dropZone,
  onPick,
}: {
  day: number
  /** The day's name, for a screen reader. */
  label: string
  stretch: Span
  colSpan: number
  /** A row is held, so this one takes a drop. */
  dropZone: boolean
  onPick: (row: HTMLElement) => void
}) {
  const { readOnly } = useTrip()
  const { setNodeRef, isOver } = useDroppable({ id: freeDropId(day, stretch.start), disabled: !dropZone })
  const [from, to] = [stretch.start, stretch.end].map((minutes) => formatTime(timeOfMinutes(minutes)))
  const words = `${from} to ${to} free`
  return (
    <TableRow ref={setNodeRef} data-free-time={stretch.start} className={cn(isOver && "bg-muted ring-2 ring-ring ring-inset")}>
      <TableCell colSpan={colSpan} className="py-0.5 text-xs text-muted-foreground tabular-nums">
        {readOnly ? (
          <span className="flex h-6 items-center pl-8">{words}</span>
        ) : (
          <button
            type="button"
            aria-label={`${words} on ${label}. Add an activity`}
            className="flex h-6 w-full cursor-pointer items-center rounded-md pl-8 text-left after:ml-auto after:hidden after:text-sm after:leading-none after:content-['+'] hover:text-foreground hover:after:block focus-visible:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:after:block [@media(hover:none)]:h-8"
            onClick={(event) => onPick(event.currentTarget)}
          >
            {words}
          </button>
        )}
      </TableCell>
    </TableRow>
  )
}

/** A day's repeats in one row, "3 repeats", which opens to list them under it (Travel features 9, part 138). */
export function RepeatsRow({ label, count, open, colSpan, onToggle }: { label: string; count: number; open: boolean; colSpan: number; onToggle: () => void }) {
  return (
    <TableRow rowAction={onToggle}>
      <TableCell colSpan={colSpan} className="py-1 text-muted-foreground">
        <button
          type="button"
          aria-expanded={open}
          aria-label={`${count} repeats on ${label}`}
          className="flex h-7 cursor-pointer items-center gap-2 rounded-md hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          onClick={onToggle}
        >
          <RepeatIcon className="mx-1 size-4 shrink-0" aria-hidden />
          {count} repeats
          <ChevronDownIcon className={cn("size-3.5 transition-transform", !open && "-rotate-90")} aria-hidden />
        </button>
      </TableCell>
    </TableRow>
  )
}

/** The columns after the name, by the keys they are saved and sorted under. */
const CELLS = {
  order: { className: "tabular-nums", cell: (props: CellOf) => <TimeCell {...props} /> },
  type: { className: undefined, cell: (props: CellOf) => <ActivityTypeCell {...props} /> },
  cost: { className: "tabular-nums", cell: (props: CellOf) => <CostCell {...props} /> },
}
type CellOf = { activity: Activity | RepeatCard; readOnly: boolean }
export type ListCell = keyof typeof CELLS

export function ActivityRow({
  cells,
  dragId,
  activity,
  open,
  canSelect,
  canDrag = false,
  dragged,
  ticked = false,
  onTick,
  onOpen,
  onDone,
  onMenu,
  inset = false,
}: {
  /** The columns after the name, as they are arranged. */
  cells: readonly ListCell[]
  dragId: string
  /** Under the row it opened from. */
  inset?: boolean
  activity: Activity | RepeatCard
  open: boolean
  canSelect: boolean
  canDrag?: boolean
  /** One of the ticked rows a drag is moving. */
  dragged?: boolean
  ticked?: boolean
  /** Left off on a repeat, which is never ticked. */
  onTick?: () => void
  onOpen: () => void
  onDone: () => Promise<unknown>
  onMenu?: (at: { x: number; y: number }) => void
}) {
  const { readOnly } = useTrip()
  const onDays = onDaysWords(activity)
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: dragId,
    disabled: !canDrag,
  })
  const style: React.CSSProperties | undefined = transform ? { transform: `translate3d(0, ${transform.y}px, 0)`, transition } : undefined
  const { done, saving, press } = useDoneTick(activity.done, onDone)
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
          {onTick ? <Checkbox checked={ticked} onCheckedChange={onTick} aria-label={`Select ${activity.title}`} /> : null}
        </TableCell>
      ) : null}
      {/* Takes the width the other columns leave and cuts a long name short, so the row never runs past the panel. */}
      <TableCell column="main" className="w-full min-w-44 max-w-0">
        <span className={cn("flex min-w-0 items-center gap-2", inset && "pl-4")}>
          {canDrag ? (
            <button
              type="button"
              data-drag-grip=""
              ref={setActivatorNodeRef}
              {...listeners}
              {...attributes}
              aria-label={`Drag ${activity.title} to another place or day`}
              className="-ml-1 flex size-6 shrink-0 cursor-grab items-center justify-center rounded text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <GripVerticalIcon className="size-4" aria-hidden />
            </button>
          ) : null}
          <DoneTick title={activity.title} done={done} saving={saving} readOnly={readOnly} onPress={press} />
          <span className={cn("truncate font-medium", done && "line-through")}>{activity.title}</span>
          {activity.mustDo ? <MustDoMark /> : null}
          <RepeatMark card={activity} />
          {onDays ? <span className="shrink-0 text-xs text-muted-foreground">{onDays}</span> : null}
          {activity.nights && activity.nights > 1 ? (
            <span className="shrink-0 text-xs text-muted-foreground">{activity.nights} nights</span>
          ) : null}
          {readOnly ? null : <ActivityNameCell activity={activity} />}
        </span>
      </TableCell>
      {cells.map((key) => (
        <TableCell key={key} column="mutedMeta" className={CELLS[key].className}>
          {CELLS[key].cell({ activity, readOnly })}
        </TableCell>
      ))}
      {/* Under the columns' ⋮. */}
      <TableCell column="meta" className="w-8 p-0" />
    </TableRow>
  )
}
