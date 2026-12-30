import * as React from "react"
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core"
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"

import { TabsMenuRow } from "@/components/directory/listings-dashboard/dots-menu"
import { MenuLine } from "@/components/shared/folding-menu"
import { cn } from "@/lib/utils"

/**
 * The rows of the ⋮ after the tabs of Listings and of People: every tab, with
 * a line under the ones the header shows. They drag as the Dashboards block's
 * own ⋮ drags its rows (`block-card.tsx`), and what is dragged above the line
 * becomes a tab.
 */
export function TabRows<Tab extends string>({
  id,
  order,
  shown,
  labelOf,
  countOf,
  onPick,
  onReorder,
}: {
  /** Names the drag area, the same on the server and in the browser. */
  id: string
  order: readonly Tab[]
  /** How many of them the header shows. */
  shown: number
  labelOf: (tab: Tab) => string
  countOf: (tab: Tab) => number | undefined
  onPick: (tab: Tab) => void
  /** Left out while the site's saved order is not read: the rows only open then. */
  onReorder?: (order: Tab[]) => void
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
    const from = order.indexOf(active.id as Tab)
    const to = over ? order.indexOf(over.id as Tab) : -1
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
        {order.map((tab, index) => (
          <React.Fragment key={tab}>
            {index === shown ? <MenuLine /> : null}
            <TabRow
              tab={tab}
              label={labelOf(tab)}
              count={countOf(tab)}
              dragged={dragged}
              drags={onReorder !== undefined}
              onPick={() => onPick(tab)}
            />
          </React.Fragment>
        ))}
      </SortableContext>
    </DndContext>
  )
}

function TabRow({
  tab,
  label,
  count,
  dragged,
  drags,
  onPick,
}: {
  tab: string
  label: string
  count: number | undefined
  dragged: React.RefObject<boolean>
  drags: boolean
  onPick: () => void
}) {
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: tab, disabled: !drags })
  return (
    <TabsMenuRow
      ref={setNodeRef}
      label={label}
      count={count}
      grip={drags}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("touch-none", isDragging && "relative z-10 bg-accent")}
      // Only the pointer handlers: the drag's own role and tab stop would
      // change what a screen reader says the row is.
      {...listeners}
      onClick={() => {
        if (!dragged.current) onPick()
      }}
    />
  )
}
