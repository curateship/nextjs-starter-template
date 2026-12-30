import * as React from "react"
import { DndContext, closestCenter, type Announcements } from "@dnd-kit/core"
import { SortableContext, arrayMove, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { ArrowDownIcon, ArrowUpIcon, GripVerticalIcon, XIcon } from "lucide-react"

import { reorderByDrag, useNavSensors, useSortableRow } from "@/components/settings/nav-editor-shared"
import { Button } from "@/components/ui/button"
import { focusRing, focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * Records somebody puts in order, dragged by the grip or moved one place with
 * the arrows: a series' posts, a person's roles and places, the people on a
 * listing and on an event.
 */

export type OrderedRow = {
  id: string
  name: string
  /** The small line under the name, such as why visitors don't see it. */
  line?: string
  lead?: React.ReactNode
}

export function OrderedRows({
  id,
  rows,
  busy = false,
  numbered = true,
  onOrder,
  onOpen,
  onRemove,
  removeLabel,
}: {
  /** Names the list for the drag helper, which wants the same id on the server and in the browser. */
  id: string
  rows: OrderedRow[]
  busy?: boolean
  numbered?: boolean
  /** The ids in their new order. */
  onOrder: (ids: string[]) => void
  onOpen?: (id: string) => void
  onRemove: (id: string) => void
  removeLabel: (row: OrderedRow) => string
}) {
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
        <ol className="grid gap-2">
          {rows.map((row, index) => (
            <Row
              key={row.id}
              row={row}
              position={index + 1}
              numbered={numbered}
              last={index === rows.length - 1}
              busy={busy}
              onOpen={onOpen ? () => onOpen(row.id) : undefined}
              onMove={(by) => onOrder(arrayMove(ids, index, index + by))}
              onRemove={() => onRemove(row.id)}
              removeLabel={removeLabel(row)}
            />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  )
}

function Row({
  row,
  position,
  numbered,
  last,
  busy,
  onOpen,
  onMove,
  onRemove,
  removeLabel,
}: {
  row: OrderedRow
  position: number
  numbered: boolean
  last: boolean
  busy: boolean
  onOpen?: () => void
  onMove: (by: 1 | -1) => void
  onRemove: () => void
  removeLabel: string
}) {
  const { attributes, listeners, setNodeRef, style } = useSortableRow(row.id)
  const words = (
    <>
      <span className="line-clamp-2 text-sm font-medium">
        {numbered ? <span className="text-muted-foreground tabular-nums">{position}. </span> : null}
        {row.name}
      </span>
      {row.line ? <span className="line-clamp-2 text-xs text-muted-foreground">{row.line}</span> : null}
    </>
  )
  return (
    <li ref={setNodeRef} style={style} className="flex min-w-0 flex-wrap items-center gap-1 rounded-lg border bg-background p-1.5">
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Move ${row.name}, number ${position}`}
        className={cn(
          "flex size-7 shrink-0 cursor-grab items-center justify-center rounded-md text-muted-foreground active:cursor-grabbing",
          focusRing
        )}
      >
        <GripVerticalIcon className="size-4" />
      </button>
      {row.lead}
      {onOpen ? (
        <button
          type="button"
          className={cn("grid min-w-0 flex-1 basis-26 cursor-pointer rounded-sm text-left hover:underline", focusRingInset)}
          onClick={onOpen}
        >
          {words}
        </button>
      ) : (
        <span className="grid min-w-0 flex-1 basis-26">{words}</span>
      )}
      {/* In a narrow panel the buttons go on a line of their own, so the title keeps its room. */}
      <span className="ml-auto flex shrink-0">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={busy || position === 1}
          aria-label={`Move ${row.name} up`}
          onClick={() => onMove(-1)}
        >
          <ArrowUpIcon className="size-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={busy || last}
          aria-label={`Move ${row.name} down`}
          onClick={() => onMove(1)}
        >
          <ArrowDownIcon className="size-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={busy}
          aria-label={removeLabel}
          onClick={onRemove}
        >
          <XIcon className="size-4" />
        </Button>
      </span>
    </li>
  )
}
