import * as React from "react"
import { createPortal } from "react-dom"
import { useDraggable } from "@dnd-kit/core"
import { CheckIcon } from "lucide-react"

import { CARD_CLASS, CARD_NAME, OPEN_CARD_CLASS } from "@/components/travel/activity-card"
import type { BlockPlace } from "@/components/travel/time-blocks"
import { useDoneTick } from "@/components/travel/use-done-tick"
import { useLongPress } from "@/components/travel/use-long-press"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { DayEdge } from "@/lib/travel/day-times"
import { isRepeatCard, type DrawnCard } from "@/lib/travel/repeat-cards"
import { cn } from "@/lib/utils"

/** A point on the page for a menu to open from, in the page's body so no scroller shifts it off the mouse. */
export const PointAnchor = React.forwardRef<HTMLSpanElement, { x: number; y: number }>(function PointAnchor(
  { x, y, ...props },
  ref
) {
  return createPortal(
    <span ref={ref} aria-hidden {...props} className="pointer-events-none fixed size-0" style={{ left: x, top: y }} />,
    document.body
  )
})

/** How long a card of one line is pointed at before its box opens. */
const POINTED_AT_MS = 500

/** How many ticked cards a drag moves, on the card under the pointer (Travel features 6, part 6). */
export function DragCount({ count, className }: { count: number; className?: string }) {
  return <Badge className={cn("tabular-nums", className)}>{count}</Badge>
}

/** A card's top and foot, pulled to change its time (`use-card-edges.ts`). */
type CardEdges = {
  /** Its time is locked, so its top stays where it is. */
  locked: boolean
  /** The edge being pulled, and the time it is at. */
  pulled: { edge: DayEdge; to: string } | null
  onGrab: (event: React.PointerEvent, edge: DayEdge) => void
}

/** Further than this from where it was pressed, an edge was pulled and not clicked. */
const CLICK_WITHIN = 4

/**
 * The top or the foot of a card, which the mouse pulls. Only the pointer says so (Tyler, 27 Dec 2026: "remove the
 * knobs"). It lies over the card's own button, so a click on it opens the card too.
 */
function CardEdge({ edge, pulled, onGrab, onOpen }: Pick<CardEdges, "pulled" | "onGrab"> & { edge: DayEdge; onOpen: () => void }) {
  const pressedAt = React.useRef(0)
  return (
    <div
      aria-hidden
      data-card-edge={edge}
      onPointerDown={(event) => {
        pressedAt.current = event.clientY
        onGrab(event, edge)
      }}
      onClick={(event) => (Math.abs(event.clientY - pressedAt.current) < CLICK_WITHIN ? onOpen() : undefined)}
      className={cn("absolute inset-x-0 cursor-ns-resize [@media(hover:none)]:hidden", edge === "start" ? "top-0 h-2" : "-bottom-1 h-3")}
    >
      {pulled?.edge === edge ? (
        <span className={cn("absolute right-2 rounded-sm bg-card px-1 text-xs tabular-nums shadow-xs", edge === "start" ? "top-2" : "bottom-2.5")}>
          {edge === "start" ? "From" : "Until"} {pulled.to}
        </span>
      ) : null}
    </div>
  )
}

/**
 * One card on the board: drags by itself, opens on a click, opens its menu on
 * a right-click or a long press, and carries the Done tick (task part 6) and,
 * while Mass select is on, a tick box (task part 14). A `footer` sits along
 * the card's foot inside its edge, for a button the card's own button can't
 * hold, such as "Move to Tue" (Travel features part 1). A repeat is drawn the
 * same (Travel features 9, parts 11 and 21), and the Board drags it to another
 * time of its own day only. Double-clicking the name renames it (part 69).
 */
export function BoardCard({
  activity,
  still = false,
  dragged = false,
  dropLine,
  slim = false,
  block,
  edges,
  close = false,
  rest = null,
  quiet = false,
  open,
  selecting = false,
  selected = false,
  onToggleSelected,
  onOpen,
  onMenu,
  onDone,
  renaming = false,
  onRename,
  footer,
  tallFooter = false,
  children,
}: {
  activity: DrawnCard
  /** The card opens but doesn't drag: with no signal, and a repeat with no time. */
  still?: boolean
  /** One of the ticked cards a drag is moving: faint where it was, as the card held is. */
  dragged?: boolean
  /** The card held would land right after this one, or right before it: a line in the gap says so, and moves nothing. */
  dropLine?: "before" | "after"
  /** One line, with less room around it, as a repeat is until it is shown in full (Travel features 9, part 21). */
  slim?: boolean
  /** Its place among the blocks at its time, which it fills from top to bottom (`time-blocks.tsx`). */
  block?: BlockPlace
  edges?: CardEdges
  /** Another card is right above, below or beside it, so it doesn't lift when open and the room between them stays the same. */
  close?: boolean
  /** What a card of one line leaves off, in a small box once it is pointed at for a moment (Travel features 9, part 100). */
  rest?: readonly string[] | null
  /** Something is being dragged, so no such box opens. */
  quiet?: boolean
  /** Open in the right panel: grey, with a shadow and a small lift. */
  open: boolean
  selecting?: boolean
  selected?: boolean
  onToggleSelected?: () => void
  onOpen: () => void
  /** Left off with no signal, when nothing in the menu could be saved. */
  onMenu?: (at: { x: number; y: number }) => void
  /** The Done tick; left off with no signal. Resolves once the save and the reload are in. */
  onDone?: () => Promise<unknown>
  /** Its name is a box to type in, which the card's own button couldn't hold. */
  renaming?: boolean
  /** The name was double-clicked. Left off with no signal. */
  onRename?: () => void
  footer?: React.ReactNode
  /** The footer has a second line. */
  tallFooter?: boolean
  children: React.ReactNode
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: activity.id, disabled: still || renaming })
  const { done, saving, press } = useDoneTick(activity.done, onDone)
  const longPress = useLongPress(onMenu)
  const [pointedAt, setPointedAt] = React.useState(false)
  const look = cn(
    CARD_CLASS,
    slim && "py-1.5",
    block && "flex flex-col gap-0",
    block?.shared && "px-2 py-1.5",
    // A card opens on a click, so it shows a pointer rather than the board's hand.
    "cursor-pointer overflow-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
    // The tick box's room; the card's picture reads it to stay edge to edge.
    selecting && "pl-8 [--card-pad-left:2rem]",
    // Room under the card's lines for the footer's 24px row, 6px above it.
    footer && (tallFooter ? "pb-15" : "pb-10"),
    open ? OPEN_CARD_CLASS : "hover:bg-accent/40",
    selected && "bg-accent/60"
  )

  const card = (
    <button
      type="button"
      onClick={onOpen}
      onDoubleClick={(event) => {
        if (event.target instanceof Element && event.target.closest(`[${CARD_NAME}]`)) onRename?.()
      }}
      {...listeners}
      {...attributes}
      // It still opens when it doesn't drag, so it isn't called disabled.
      aria-disabled={undefined}
      aria-roledescription={still ? undefined : "draggable activity"}
      aria-current={open || undefined}
      className={look}
    >
      {children}
    </button>
  )

  return (
    // The card stays in its column as a faint placeholder while its copy follows the pointer.
    <li
      ref={setNodeRef}
      data-activity-id={activity.id}
      data-repeat={isRepeatCard(activity) ? "" : undefined}
      // The lift is `translate`, so it never meets the drag's own `transform`, and it moves nothing around the card.
      style={block?.style}
      className={cn("group/card relative", block && "grid", open && (close ? "z-[1]" : "z-[1] -translate-y-0.5"), (isDragging || dragged) && "opacity-40",
        dropLine && "after:pointer-events-none after:absolute after:inset-x-0 after:h-0.5 after:rounded-full after:bg-ring",
        dropLine === "after" ? "after:-bottom-1.5" : dropLine && "after:-top-1.5"
      )}
      onContextMenu={(event) => {
        event.preventDefault()
        onMenu?.({ x: event.clientX, y: event.clientY })
      }}
      {...longPress}
    >
      {renaming ? (
        <div className={look}>{children}</div>
      ) : rest?.length ? (
        // On a phone a tap opens the activity, and never this.
        <Tooltip delayDuration={POINTED_AT_MS} open={pointedAt && !quiet} onOpenChange={setPointedAt}>
          <TooltipTrigger asChild>{card}</TooltipTrigger>
          <TooltipContent side="right" className="grid max-w-64 gap-0.5">
            {rest.map((line) => (
              <span key={line}>{line}</span>
            ))}
          </TooltipContent>
        </Tooltip>
      ) : (
        card
      )}
      {edges ? (
        <>
          {edges.locked ? null : <CardEdge edge="start" pulled={edges.pulled} onGrab={edges.onGrab} onOpen={onOpen} />}
          <CardEdge edge="end" pulled={edges.pulled} onGrab={edges.onGrab} onOpen={onOpen} />
        </>
      ) : null}
      {footer ? (
        // Beside the card's button rather than in it, like the tick box: a button can't hold another.
        <div className={cn("absolute right-2.5 bottom-2.5 left-2.5 flex flex-wrap items-center gap-x-2 gap-y-1", selecting && "left-8")}>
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
      {/* Out of the way of the time an edge is pulled to. */}
      {onDone && !edges?.pulled ? <button
        type="button"
        onClick={press}
        aria-busy={saving}
        aria-label={done ? `Mark ${activity.title} not done` : `Mark ${activity.title} done`}
        aria-pressed={done}
        className={cn(
          // A repeat with no time is a list to tick off, so its box always shows (Travel features 9, part 118).
          isRepeatCard(activity) && !activity.startTime && "opacity-100!",
          "absolute right-2 flex size-6 items-center justify-center rounded-full border bg-card text-muted-foreground transition-opacity hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          // Beside others the name needs the top line, so it is at the foot.
          block?.shared ? "right-1 bottom-1" : slim ? "top-1" : "top-2",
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
