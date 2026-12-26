import * as React from "react"

import {
  clampTopShare,
  EVEN_SHARE,
  MAX_TOP_SHARE,
  MIN_TOP_SHARE,
  topShareVariable,
} from "@/lib/admin-dashboard/overview-widgets"

/** What one arrow key moves the edge by, out of 100. */
const KEY_STEP = 2

type Room = {
  /** The top widget and the one under it, together. */
  room: number
  /** The least either can be, 11rem as the grid draws them. */
  least: number
}

/** Where the pointer and the widget's height were when its edge was picked up. */
type Drag = Room & { startY: number; startHeight: number }

/** What there is to share out on this screen, or null before it is drawn. */
function measure(handle: HTMLElement): (Room & { height: number }) | null {
  const spot = handle.parentElement
  const grid = handle.closest<HTMLElement>("[data-widget-grid]")
  if (!spot || !grid) return null
  const room = grid.getBoundingClientRect().height - (parseFloat(getComputedStyle(grid).rowGap) || 0)
  if (room <= 0) return null
  return {
    room,
    least: parseFloat(getComputedStyle(spot).minHeight) || 0,
    height: spot.getBoundingClientRect().height,
  }
}

/** A height out of 100 that leaves both widgets their least. */
function fit(share: number, { room, least }: Room) {
  const smallest = (least / room) * 100
  return Math.max(smallest, Math.min(100 - smallest, share))
}

/**
 * The gap under a top widget, dragged up and down to change that widget's
 * height (Tyler, 26 Dec 2026: "I want to be able to drag vertically"). The
 * widget under it takes the rest. A double-click puts both back to half, and
 * with the keyboard the up and down arrows move it.
 *
 * While it moves, the height is written straight onto the grid's own CSS
 * variable, so the charts and tables are not all drawn again at every pixel.
 * Letting go hands the height over once, which is one save for one drag.
 */
export function WidgetHeightHandle({
  label,
  index,
  share,
  onChange,
}: {
  /** The widget above, for a screen reader. */
  label: string
  /** Which of the layout's heights it moves. */
  index: number
  share: number
  onChange: (share: number) => void
}) {
  const handle = React.useRef<HTMLDivElement>(null)
  const drag = React.useRef<Drag | null>(null)
  /** The height on screen but not handed over yet. */
  const moved = React.useRef<number | null>(null)

  const show = (next: number) => {
    const grid = handle.current?.closest<HTMLElement>("[data-widget-grid]")
    grid?.style.setProperty(topShareVariable(index), String(next / 100))
  }
  const move = (next: number) => {
    moved.current = clampTopShare(next)
    show(moved.current)
  }
  const letGo = () => {
    const next = moved.current
    drag.current = null
    moved.current = null
    if (next !== null && next !== share) onChange(next)
  }
  const putBack = () => {
    drag.current = null
    moved.current = null
    show(share)
  }

  return (
    <div
      ref={handle}
      role="separator"
      aria-orientation="horizontal"
      aria-label={`Height of ${label}`}
      aria-valuenow={share}
      aria-valuemin={MIN_TOP_SHARE}
      aria-valuemax={MAX_TOP_SHARE}
      tabIndex={0}
      // The gap itself, and 12px across when the gutter is narrower, so it can
      // still be caught: what it covers then is the cards' own edges.
      className="group/height absolute inset-x-0 top-[calc(100%+var(--widget-gap)/2)] z-10 hidden h-[max(var(--widget-gap),12px)] -translate-y-1/2 cursor-row-resize touch-none items-center justify-center outline-none select-none @3xl:flex"
      onPointerDown={(event) => {
        if (event.button !== 0) return
        const now = measure(event.currentTarget)
        if (!now) return
        // No text is selected on the way, and the drag carries on past the gap.
        event.preventDefault()
        event.currentTarget.focus({ preventScroll: true })
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { startY: event.clientY, startHeight: now.height, room: now.room, least: now.least }
      }}
      onPointerMove={(event) => {
        const from = drag.current
        if (!from) return
        // A click that never moved is not a drag.
        if (moved.current === null && event.clientY === from.startY) return
        const height = from.startHeight + event.clientY - from.startY
        move(fit((height / from.room) * 100, from))
      }}
      onPointerUp={() => {
        if (drag.current) letGo()
      }}
      // Broken off before the button came up: a cancelled touch, or a window
      // narrowed until there is nothing to drag. After a normal drag there is
      // nothing left to put back.
      onLostPointerCapture={() => {
        if (drag.current) putBack()
      }}
      onDoubleClick={() => {
        if (share !== EVEN_SHARE) onChange(EVEN_SHARE)
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && moved.current !== null) {
          putBack()
          return
        }
        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return
        event.preventDefault()
        const now = measure(event.currentTarget)
        if (!now) return
        const from = fit(moved.current ?? share, now)
        move(fit(from + (event.key === "ArrowDown" ? KEY_STEP : -KEY_STEP), now))
      }}
      // Held down, an arrow key moves many times and saves once.
      onKeyUp={() => {
        if (!drag.current) letGo()
      }}
      onBlur={() => {
        if (!drag.current) letGo()
      }}
    >
      <span
        aria-hidden
        className="h-1 w-8 rounded-full bg-foreground/25 opacity-0 transition-opacity group-hover/height:opacity-100 group-focus-visible/height:bg-ring group-focus-visible/height:opacity-100 group-active/height:opacity-100"
      />
    </div>
  )
}
