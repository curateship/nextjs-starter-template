import * as React from "react"
import { useDraggable } from "@dnd-kit/core"
import { ChevronDownIcon, ChevronsDownUpIcon, ChevronsUpDownIcon } from "lucide-react"

import { PointAnchor } from "@/components/travel/board-card"
import { TIME_LINE } from "@/components/travel/day-times"
import type { BoardLayout } from "@/components/travel/use-board-layout"
import { DROP_TIME } from "@/components/travel/use-day-times"
import { useLongPress } from "@/components/travel/use-long-press"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { formatMinutes } from "@/lib/travel/board"
import type { PartRow } from "@/lib/travel/day-parts"
import { DAY_PART_LABEL, type DayPart } from "@/lib/travel/rules"
import { cn } from "@/lib/utils"

/** A part of a day's drag id: "part-drag|3|afternoon". */
const PART_DRAG = "part-drag|"
export type PartOfDay = { day: number; part: DayPart }
const partDragId = ({ day, part }: PartOfDay) => `${PART_DRAG}${day}|${part}`

/** The part of a day being dragged, or null when it is anything else. */
export function readPartDrag(id: string | number): PartOfDay | null {
  const [start, day, part] = String(id).split("|")
  return `${start}|` === PART_DRAG ? { day: Number(day), part: part as DayPart } : null
}

/** Marks a part's heading, which is always expanded or folded and never a menu left open. */
export const DAY_PART = "data-day-part"

/** "Afternoon", and folded "Afternoon, 3 activities, 2h free". */
export function partWords({ part, folded, count, free }: Pick<PartRow, "part" | "folded" | "count" | "free">) {
  if (!folded) return DAY_PART_LABEL[part]
  return [DAY_PART_LABEL[part], count ? `${count} ${count === 1 ? "activity" : "activities"}` : null, free ? `${formatMinutes(free)} free` : null]
    .filter(Boolean)
    .join(", ")
}

/**
 * The heading over a part of a day on the Board (Travel features 9, part 87).
 * Clicking it folds the part to one line, its right-click folds that part of
 * every day (part 88), and the mouse drags the part's activities to another
 * day with their times (part 65). A card let go on a folded one gets its first
 * free time.
 */
export function PartHeading({
  day,
  row,
  under,
  movable,
  onToggle,
  onMenu,
}: {
  day: number
  row: PartRow
  /** A held card is over it, folded. */
  under: boolean
  /** Whether it has activities that would go with it to another day. */
  movable: boolean
  onToggle: () => void
  onMenu: (at: { x: number; y: number }) => void
}) {
  const { part, folded, firstTime } = row
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: partDragId({ day, part }), disabled: !movable })
  const hold = useLongPress(onMenu)
  const words = partWords(row)
  return (
    <h4>
      <button
        ref={setNodeRef}
        type="button"
        {...{ [DAY_PART]: part, ...(folded && firstTime !== null ? { [DROP_TIME]: firstTime } : {}) }}
        aria-expanded={!folded}
        aria-label={`Day ${day}, ${words}`}
        onClick={onToggle}
        onContextMenu={(event) => {
          event.preventDefault()
          onMenu({ x: event.clientX, y: event.clientY })
        }}
        {...listeners}
        {...hold}
        className={cn(TIME_LINE, "gap-1 font-medium text-foreground", under && "bg-muted ring-2 ring-ring", isDragging && "opacity-50")}
      >
        <span className="truncate">{words}</span>
        <ChevronDownIcon aria-hidden className={cn("ml-auto size-3.5 shrink-0 text-muted-foreground transition-transform", folded && "-rotate-90")} />
      </button>
    </h4>
  )
}

/** A part's right-click, or press and hold on a phone: the same part of every day, one added later too (Travel features 9, part 88). */
export function usePartMenu({ isPartFolded, foldEveryPart }: Pick<BoardLayout, "isPartFolded" | "foldEveryPart">) {
  const [menu, setMenu] = React.useState<(PartOfDay & { at: { x: number; y: number } }) | null>(null)
  const folded = menu !== null && isPartFolded(menu.day, menu.part)
  return {
    open: (at: { x: number; y: number }, on: PartOfDay) => setMenu({ ...on, at }),
    menu: menu ? (
      <DropdownMenu key={`${menu.at.x} ${menu.at.y}`} open onOpenChange={(open) => (open ? undefined : setMenu(null))} modal={false}>
        <DropdownMenuTrigger asChild>
          <PointAnchor x={menu.at.x} y={menu.at.y} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-48" onCloseAutoFocus={(event) => event.preventDefault()}>
          <DropdownMenuItem onSelect={() => foldEveryPart(menu.part, !folded)}>
            {folded ? <ChevronsUpDownIcon className="size-4" /> : <ChevronsDownUpIcon className="size-4" />}
            {folded ? "Open" : "Fold"} every {menu.part}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    ) : null,
  }
}
