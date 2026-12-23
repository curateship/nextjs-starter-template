import * as React from "react"
import { createPortal } from "react-dom"
import { useSortable } from "@dnd-kit/sortable"
import {
  ArrowLeftIcon,
  BookmarkCheckIcon,
  BookmarkPlusIcon,
  CalendarDaysIcon,
  CheckIcon,
  CircleCheckIcon,
  CopyIcon,
  FlagIcon,
  ListChecksIcon,
  PanelRightOpenIcon,
  Trash2Icon,
} from "lucide-react"

import { CARD_CLASS } from "@/components/travel/activity-card"
import type { BoardActions } from "@/components/travel/board-actions"
import { dayLabel } from "@/components/travel/new-activity"
import { useTrip } from "@/components/travel/trip-context"
import { useDoneTick } from "@/components/travel/use-done-tick"
import { useLongPress } from "@/components/travel/use-long-press"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { Activity } from "@/lib/api/travel/trips"
import { todaysDay } from "@/lib/travel/dates"
import { tickedRowRef } from "@/lib/travel/ticked-row"
import { cn } from "@/lib/utils"

/** Move to day's list opens on the day the card is on. */
const showTickedDay = tickedRowRef("[data-radix-scroll-area-viewport]")

/** A point on the page for a menu to open from, in the page's body so no scroller shifts it off the mouse. */
const PointAnchor = React.forwardRef<HTMLSpanElement, { x: number; y: number }>(function PointAnchor(
  { x, y, ...props },
  ref
) {
  return createPortal(
    <span ref={ref} aria-hidden {...props} className="pointer-events-none fixed size-0" style={{ left: x, top: y }} />,
    document.body
  )
})

/**
 * The right-click menu on a card (task part 15), copied from Project's
 * `task-right-click.tsx`: Mass select first, as Project's rows start (the
 * Admin 3 panel design, Tyler, 6 Nov 2026), then Open, Duplicate, Move to
 * day, Mark done, Must do (More Travel features part 4), Save to saved places
 * (Travel features 6, part 8; "Saved" once it is there) and Delete. On a phone a long press opens it too, which is how a card moves
 * between days there (task part 46).
 */
export function CardMenu({
  at,
  activity,
  days,
  startDate,
  actions,
  massSelect,
  onOpen,
  onClose,
}: {
  at: { x: number; y: number }
  activity: Activity
  days: number
  startDate: string | null
  actions: BoardActions
  /** Turned on from here, this card starts ticked. Only where the board has Mass select. */
  massSelect?: { on: boolean; onToggle: () => void }
  onOpen: () => void
  onClose: () => void
}) {
  const { page: trip } = useTrip()
  const today = todaysDay(trip.trip)
  const placeSaved = trip.savedIds.includes(activity.id)
  // "Move to day" steps into a list of days in the same menu, with a way back.
  const [page, setPage] = React.useState<"main" | "days">("main")
  return (
    // Not modal, so a right-click on another card moves the menu there in one go.
    <DropdownMenu open onOpenChange={(open) => (open ? undefined : onClose())} modal={false}>
      <DropdownMenuTrigger asChild>
        <PointAnchor x={at.x} y={at.y} />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        // The list of days is a little wider, so "Day 12 · Wed 12 Mar · Today" fits on one line.
        className={cn("overflow-hidden", page === "days" ? "w-60" : "w-52")}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <ScrollArea viewportClassName="max-h-[min(24rem,calc(var(--radix-dropdown-menu-content-available-height)-0.5rem))]">
          {page === "days" ? (
            <>
              <DropdownMenuItem
                onSelect={(event) => {
                  event.preventDefault()
                  setPage("main")
                }}
              >
                <ArrowLeftIcon className="size-4" />
                Move to day
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {/* The card's own day is ticked, not greyed, and picking it changes nothing (Travel polish 5, part 14). */}
              {[null, ...Array.from({ length: days }, (_, index) => index + 1)].map((day) => {
                const here = activity.day === day
                return (
                  <DropdownMenuItem
                    key={day ?? "ideas"}
                    ref={here ? showTickedDay : undefined}
                    onSelect={() => (here ? undefined : void actions.moveTo(activity, day))}
                  >
                    {day === null ? "Ideas" : dayLabel(day, startDate, today)}
                    {here ? <CheckIcon className="ml-auto size-4" aria-label="Picked" /> : null}
                  </DropdownMenuItem>
                )
              })}
            </>
          ) : (
            <>
              <DropdownMenuLabel className="truncate">{activity.title}</DropdownMenuLabel>
              {massSelect ? (
                <>
                  <DropdownMenuItem onSelect={massSelect.onToggle}>
                    <ListChecksIcon className="size-4" />
                    {massSelect.on ? "Hide select" : "Mass select"}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              ) : null}
              <DropdownMenuItem onSelect={onOpen}>
                <PanelRightOpenIcon className="size-4" />
                Open
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void actions.duplicate(activity)}>
                <CopyIcon className="size-4" />
                Duplicate
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={(event) => {
                  event.preventDefault()
                  setPage("days")
                }}
              >
                <CalendarDaysIcon className="size-4" />
                Move to day
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => void actions.setField(activity, { done: !activity.done })}>
                <CircleCheckIcon className="size-4" />
                {activity.done ? "Mark not done" : "Mark done"}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void actions.setField(activity, { mustDo: !activity.mustDo })}>
                <FlagIcon className="size-4" />
                {activity.mustDo ? "Mark not must do" : "Mark must do"}
              </DropdownMenuItem>
              <DropdownMenuItem disabled={placeSaved} onSelect={() => void actions.savePlaces([activity.id])}>
                {placeSaved ? <BookmarkCheckIcon className="size-4" /> : <BookmarkPlusIcon className="size-4" />}
                {placeSaved ? "Saved" : "Save to saved places"}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => void actions.remove([activity.id])}>
                <Trash2Icon className="size-4" />
                Delete
              </DropdownMenuItem>
            </>
          )}
        </ScrollArea>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** How many ticked cards a drag moves, on the card under the pointer (Travel features 6, part 6). */
export function DragCount({ count, className }: { count: number; className?: string }) {
  return <Badge className={cn("tabular-nums", className)}>{count}</Badge>
}

/**
 * One card on the board: drags by itself, opens on a click, opens its menu on
 * a right-click or a long press, and carries the Done tick (task part 6) and,
 * while Mass select is on, a tick box (task part 14). A `footer` sits along
 * the card's foot inside its edge, for a button the card's own button can't
 * hold, such as "Move to Tue" (Travel features part 1).
 */
export function BoardCard({
  activity,
  locked = false,
  dragged = false,
  open,
  selecting,
  selected,
  onToggleSelected,
  onOpen,
  onMenu,
  onDone,
  footer,
  children,
}: {
  activity: Activity
  /** No signal: the card still opens, but doesn't drag. */
  locked?: boolean
  /** One of the ticked cards a drag is moving: faint where it was, as the card held is. */
  dragged?: boolean
  /** Open in the right panel: outlined in the text colour. */
  open: boolean
  selecting: boolean
  selected: boolean
  onToggleSelected: () => void
  onOpen: () => void
  /** Left off with no signal, when nothing in the menu could be saved. */
  onMenu?: (at: { x: number; y: number }) => void
  /** The Done tick; left off with no signal. Resolves once the save and the reload are in. */
  onDone?: () => Promise<unknown>
  footer?: React.ReactNode
  children: React.ReactNode
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: activity.id,
    disabled: locked,
  })
  const style: React.CSSProperties | undefined = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`, transition }
    : undefined
  const { done, saving, press } = useDoneTick(activity.done, onDone)
  const longPress = useLongPress(onMenu)

  return (
    // The card stays in its column as a faint placeholder while its copy follows the pointer.
    <li
      ref={setNodeRef}
      style={style}
      data-activity-id={activity.id}
      className={cn("group/card relative", (isDragging || dragged) && "opacity-40")}
      onContextMenu={(event) => {
        event.preventDefault()
        onMenu?.({ x: event.clientX, y: event.clientY })
      }}
      {...longPress}
    >
      <button
        type="button"
        onClick={onOpen}
        {...listeners}
        {...attributes}
        role="button"
        // Locked with no signal, the card still opens: it just doesn't drag, so it isn't called disabled.
        aria-disabled={undefined}
        aria-roledescription={locked ? undefined : "draggable activity"}
        aria-current={open || undefined}
        className={cn(
          CARD_CLASS,
          // A card opens on a click, so it shows a pointer rather than the board's hand.
          "cursor-pointer overflow-hidden hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          // The tick box's room; the card's picture reads it to stay edge to edge.
          selecting && "pl-8 [--card-pad-left:2rem]",
          // Room under the card's lines for the footer's 24px row, 6px above it.
          footer && "pb-10",
          open && "border-foreground ring-1 ring-foreground",
          selected && "bg-accent/60"
        )}
      >
        {children}
      </button>
      {footer ? (
        // Beside the card's button rather than in it, like the tick box: a button can't hold another.
        <div className={cn("absolute right-2.5 bottom-2.5 left-2.5 flex items-center gap-2", selecting && "left-8")}>
          {footer}
        </div>
      ) : null}
      {selecting ? (
        // Beside the card's button rather than in it: a button can't hold another.
        <Checkbox
          checked={selected}
          onCheckedChange={onToggleSelected}
          aria-label={`Select ${activity.title}`}
          className="absolute top-3 left-2.5 bg-card"
        />
      ) : null}
      {onDone ? <button
        type="button"
        onClick={press}
        aria-busy={saving}
        aria-label={done ? `Mark ${activity.title} not done` : `Mark ${activity.title} done`}
        aria-pressed={done}
        className={cn(
          "absolute top-2 right-2 flex size-6 items-center justify-center rounded-full border bg-card text-muted-foreground transition-opacity hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          done
            ? "border-green-600 bg-green-600 text-white opacity-100 hover:text-white"
            : "opacity-0 group-hover/card:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100",
          activity.photoUrl && !done && "bg-card/90"
        )}
      >
        <CheckIcon className="size-3.5" aria-hidden />
      </button> : null}
    </li>
  )
}
