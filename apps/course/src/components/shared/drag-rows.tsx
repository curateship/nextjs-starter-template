import * as React from "react"
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core"
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { GripVerticalIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/** Whether the pointer is letting go of a drag, which also clicks the row. */
const DraggedContext = React.createContext<React.RefObject<boolean> | null>(null)

/**
 * A ⋮'s rows that drag into any order, as the Dashboards block's own ⋮ drags
 * its rows (`block-card.tsx`): the tabs after a list's own, and a table's
 * columns.
 */
export function DragRows<Key extends string>({
  id,
  order,
  onReorder,
  children,
}: {
  /** Names the drag area, the same on the server and in the browser. */
  id: string
  order: readonly Key[]
  /** Left out where the order can't be saved: the rows only click then. */
  onReorder?: (order: Key[]) => void
  /** The rows, each a `DragRow`. */
  children: React.ReactNode
}) {
  const dragged = React.useRef(false)
  // The pointer only: the keyboard tabs between rows and presses one.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))
  // Letting go also clicks the row, which must not open it.
  const settle = () => {
    window.setTimeout(() => {
      dragged.current = false
    }, 0)
  }
  const end = ({ active, over }: DragEndEvent) => {
    settle()
    const from = order.indexOf(active.id as Key)
    const to = over ? order.indexOf(over.id as Key) : -1
    if (from >= 0 && to >= 0 && from !== to) onReorder?.(arrayMove([...order], from, to))
  }
  return (
    <DndContext
      id={id}
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={() => {
        dragged.current = true
      }}
      onDragCancel={settle}
      onDragEnd={end}
    >
      <SortableContext items={[...order]} strategy={verticalListSortingStrategy}>
        <DraggedContext.Provider value={dragged}>{children}</DraggedContext.Provider>
      </SortableContext>
    </DndContext>
  )
}

/** One row. A grip shows it can be dragged. */
export function DragRow({
  id,
  drags,
  lit = false,
  onClick,
  children,
  ...props
}: {
  id: string
  drags: boolean
  /** The one showing. */
  lit?: boolean
  onClick: () => void
  children: React.ReactNode
} & Pick<React.ComponentProps<"button">, "aria-current" | "aria-pressed">) {
  const draggedRef = React.useContext(DraggedContext)
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled: !drags })
  return (
    <Button
      ref={setNodeRef}
      type="button"
      variant="ghost"
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        // The one row of every dropdown (`dropdown-look.ts`).
        "h-7 w-full touch-none justify-start gap-1.5 px-1.5 text-sm font-normal",
        lit && "bg-muted",
        isDragging && "relative z-10 bg-accent"
      )}
      {...props}
      // Only the pointer handlers: the drag's own role and tab stop would
      // change what a screen reader says the row is.
      {...listeners}
      onClick={() => {
        if (!draggedRef?.current) onClick()
      }}
    >
      {drags ? <GripVerticalIcon aria-hidden className="-ml-1 size-3.5 text-muted-foreground/60" /> : null}
      {children}
    </Button>
  )
}

/** What a table's row needs to be dragged: where it is, and the grip that takes hold of it. */
export type RowDrag = { ref: (row: HTMLElement | null) => void; style: React.CSSProperties; moving: boolean; grip: React.ReactNode }

/**
 * A table's row that drags by its grip, so a click on the row still opens it.
 * The keyboard has Move up and Move down in the row's own menu instead.
 */
export function DragTableRow({ id, children }: { id: string; children: (drag: RowDrag) => React.ReactNode }) {
  const { listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id })
  return children({
    ref: setNodeRef,
    style: { transform: CSS.Translate.toString(transform), transition },
    moving: isDragging,
    grip: (
      <span
        ref={setActivatorNodeRef}
        aria-hidden
        data-row-grip=""
        className="-ml-1.5 flex h-7 w-5 shrink-0 cursor-grab touch-none items-center justify-center text-muted-foreground/60 hover:text-foreground active:cursor-grabbing"
        {...listeners}
        // A press on the grip that never became a drag is not a click on the row.
        onClick={(event) => event.stopPropagation()}
      >
        <GripVerticalIcon className="size-3.5" />
      </span>
    ),
  })
}
