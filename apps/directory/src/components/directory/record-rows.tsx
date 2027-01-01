import type * as React from "react"
import { type Announcements, closestCenter, DndContext } from "@dnd-kit/core"
import { arrayMove, SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { ArrowDownIcon, ArrowUpIcon, GripVerticalIcon, XIcon } from "lucide-react"

import { reorderByDrag, useNavSensors, useSortableRow } from "@/components/settings/nav-editor-shared"
import { BoxDropdown } from "@/components/shared/property-rows"
import { Button } from "@/components/ui/button"
import { focusRing, focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * The rows of a list inside a record (Tyler's polish picks, 31 Dec 2026: "One
 * kind of row inside a record"): a series' posts, a festival's events, a saved
 * list's places, the people on a listing, a section's fields. A row has a grip
 * only where its order matters.
 */

export type RecordRow = {
  id: string
  name: string
  /** The small line under the name, such as its address. */
  line?: string
  /** The line under that, in amber: why visitors don't see it. */
  warning?: string
  /** A picture before the name. */
  lead?: React.ReactNode
  /** Greyed, for one that is over. */
  over?: boolean
  /** The name stops something from saving. */
  wrong?: boolean
}

type RecordRowsProps = {
  rows: RecordRow[]
  busy?: boolean
  numbered?: boolean
  onOpen?: (id: string) => void
  /** A row's own fields, in a box that drops from it. */
  box?: { openId: string | null; onOpenChange: (id: string | null) => void; content: (id: string) => React.ReactNode }
  onRemove?: (id: string) => void
  removeLabel?: (row: RecordRow) => string
}

export function RecordRows({
  id,
  onOrder,
  ...props
}: RecordRowsProps & {
  /** Names the list for the drag helper, which wants the same id on the server and in the browser. */
  id: string
  /** The ids in their new order. Left out where the order means nothing, and then there is no grip. */
  onOrder?: (ids: string[]) => void
}) {
  return onOrder ? (
    <OrderedList id={id} onOrder={onOrder} {...props} />
  ) : (
    <ul className="-mx-2 grid grid-cols-[minmax(0,1fr)]">
      {props.rows.map((row, index) => (
        <li key={row.id} className={ROW}>
          <RowWords {...props} row={row} position={index + 1} />
        </li>
      ))}
    </ul>
  )
}

function OrderedList({ id, onOrder, ...props }: RecordRowsProps & { id: string; onOrder: (ids: string[]) => void }) {
  const { rows } = props
  const sensors = useNavSensors()
  const ids = rows.map((row) => row.id)
  const nameOf = (key: string | number) => rows.find((row) => row.id === String(key))?.name ?? "The row"
  const placeOf = (key: string | number) => ids.indexOf(String(key)) + 1
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${nameOf(active.id)}, number ${placeOf(active.id)}.`,
    onDragOver: ({ active, over }) => (over ? `${nameOf(active.id)} is over number ${placeOf(over.id)}.` : undefined),
    onDragEnd: ({ active, over }) =>
      over ? `${nameOf(active.id)} dropped at number ${placeOf(over.id)}.` : `${nameOf(active.id)} dropped where it was.`,
    onDragCancel: ({ active }) => `${nameOf(active.id)} put back where it was.`,
  }
  return (
    <DndContext
      id={id}
      sensors={sensors}
      collisionDetection={closestCenter}
      accessibility={{ announcements }}
      onDragEnd={(event) => {
        const next = reorderByDrag(rows, ids, event)
        if (next) onOrder(next.map((row) => row.id))
      }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ol className="-mx-2 grid grid-cols-[minmax(0,1fr)]">
          {rows.map((row, index) => (
            <OrderedItem key={row.id} {...props} row={row} position={index + 1} onMove={(by) => onOrder(arrayMove(ids, index, index + by))} />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  )
}

const ROW = "group/row relative flex min-h-9 min-w-0 items-center gap-1 rounded-md px-2 py-1 hover:bg-muted has-[:focus-visible]:bg-muted"

type ItemProps = RecordRowsProps & { row: RecordRow; position: number }

function OrderedItem({ onMove, ...props }: ItemProps & { onMove: (by: 1 | -1) => void }) {
  const { row, position, rows, busy = false } = props
  const { attributes, listeners, setNodeRef, style } = useSortableRow(row.id)
  const name = row.name || `Number ${position}`
  return (
    <li ref={setNodeRef} style={style} className={ROW}>
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Move ${name}, number ${position}`}
        className={cn(
          "-ml-1.5 flex h-7 w-5 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground active:cursor-grabbing",
          focusRing
        )}
      >
        <GripVerticalIcon className="size-4" />
      </button>
      <RowWords {...props}>
        {/* While the row is pointed at or the keyboard is in it, and always on a touch screen, so a narrow panel keeps the name. */}
        <span className="hidden shrink-0 group-hover/row:flex group-has-[:focus-visible]/row:flex [@media(hover:none)]:flex">
          <Button type="button" variant="ghost" size="icon-xs" disabled={busy || position === 1} aria-label={`Move ${name} up`} onClick={() => onMove(-1)}>
            <ArrowUpIcon className="size-4" />
          </Button>
          <Button type="button" variant="ghost" size="icon-xs" disabled={busy || position === rows.length} aria-label={`Move ${name} down`} onClick={() => onMove(1)}>
            <ArrowDownIcon className="size-4" />
          </Button>
        </span>
      </RowWords>
    </li>
  )
}

/** The picture, the name with its line, whatever stands between, and the ×. */
function RowWords({ row, position, numbered = false, busy = false, onOpen, box, onRemove, removeLabel, children }: ItemProps & { children?: React.ReactNode }) {
  const words = (
    <>
      <span className={cn("truncate text-sm", row.over && "text-muted-foreground", row.wrong && "text-destructive")}>
        {numbered ? <span className="text-muted-foreground tabular-nums">{position}. </span> : null}
        {row.name}
      </span>
      {row.line ? <span className="truncate text-xs text-muted-foreground">{row.line}</span> : null}
      {row.warning ? <span className="text-xs text-amber-700 dark:text-amber-300">{row.warning}</span> : null}
    </>
  )
  const click = cn("grid min-w-0 flex-1 cursor-pointer grid-cols-[minmax(0,1fr)] rounded-sm py-0.5 text-left", focusRingInset)
  return (
    <>
      {row.lead ? <span className="mr-1 flex shrink-0">{row.lead}</span> : null}
      {box ? (
        <BoxDropdown
          label={row.name || `Number ${position}`}
          align="end"
          open={box.openId === row.id}
          onOpenChange={(open) => box.onOpenChange(open ? row.id : null)}
          trigger={() => (
            <button type="button" className={click}>
              {words}
            </button>
          )}
        >
          {box.content(row.id)}
        </BoxDropdown>
      ) : onOpen ? (
        <button type="button" className={click} onClick={() => onOpen(row.id)}>
          {words}
        </button>
      ) : (
        <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] py-0.5">{words}</span>
      )}
      {children}
      {onRemove ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="-mr-1 shrink-0 text-muted-foreground"
          disabled={busy}
          aria-label={removeLabel?.(row) ?? `Remove ${row.name}`}
          onClick={() => onRemove(row.id)}
        >
          <XIcon className="size-4" />
        </Button>
      ) : null}
    </>
  )
}
