import * as React from "react"

import {
  COLUMN_LEAST,
  columnVariable,
  EVEN_SHARE,
  MAX_TOP_SHARE,
  MIN_COLUMN_SHARE,
  MIN_TOP_SHARE,
  moveEdge,
  toTenth,
  topShareVariable,
} from "@/lib/admin-dashboard/overview-widgets"
import { cn } from "@/lib/utils"

/** What one arrow key moves the edge by, out of 100. */
const KEY_STEP = 2

/** The pixels on screen: what the edge shares out, and the least either side of it can be. */
type Sizes = { sizes: number[]; least: number }

/** The same, out of 100, with the pixels that 100 stands for. */
type Room = { shares: number[]; least: number; pixels: number }

type EdgeHandleProps = {
  /** Which way it is dragged: a widget's height, or a column's width. */
  axis: "height" | "width"
  /** What it changes, for a screen reader. */
  label: string
  /** The saved shares, out of 100, in order. */
  shares: number[]
  /** The edge between this share and the next one. */
  edge: number
  min: number
  max: number
  className: string
  style?: React.CSSProperties
  bar: string
  measure: (handle: HTMLElement) => Sizes | null
  /** Draws shares straight onto the grid, before they are saved. */
  paint: (handle: HTMLElement, shares: number[]) => void
  onChange: (shares: number[]) => void
}

/**
 * The gap beside a widget, dragged to share the room out differently between
 * what is on each side of it. A double-click shares it evenly between the two
 * again, and with the keyboard the arrows move it.
 *
 * While it moves, the sizes are written straight onto the grid's own CSS
 * variables, so the charts and tables are not all drawn again at every pixel.
 * Letting go hands them over once, which is one save for one drag.
 */
function EdgeHandle({
  axis,
  label,
  shares,
  edge,
  min,
  max,
  className,
  style,
  bar,
  measure,
  paint,
  onChange,
}: EdgeHandleProps) {
  const handle = React.useRef<HTMLDivElement>(null)
  const drag = React.useRef<(Room & { start: number }) | null>(null)
  /** The shares on screen but not handed over yet. */
  const moved = React.useRef<number[] | null>(null)
  const [back, forward] = axis === "height" ? ["ArrowUp", "ArrowDown"] : ["ArrowLeft", "ArrowRight"]
  const at = (event: React.PointerEvent) => (axis === "height" ? event.clientY : event.clientX)

  // Read off the screen and not from the saved shares: in a small window a
  // side can be held at its least, wider than what was saved for it.
  const room = (element: HTMLElement): Room | null => {
    const now = measure(element)
    const pixels = now ? now.sizes.reduce((sum, size) => sum + size, 0) : 0
    if (!now || !(pixels > 0)) return null
    return {
      shares: now.sizes.map((size) => (size / pixels) * 100),
      least: Math.max(min, (now.least / pixels) * 100),
      pixels,
    }
  }
  const show = (next: number[]) => {
    if (handle.current) paint(handle.current, next)
  }
  const move = (from: number[], share: number, least: number) => {
    moved.current = moveEdge(from, edge, share, least)
    show(moved.current)
  }
  const putBack = () => {
    drag.current = null
    moved.current = null
    show(shares)
  }
  // The grid is handed back as it was drawn, and the new layout then draws the
  // change. A drag that ends a pixel from even is saved as even, which changes
  // nothing in the layout, so nothing else would clear what the drag drew.
  const letGo = () => {
    const next = moved.current
    putBack()
    if (next !== null && next[edge] !== toTenth(shares[edge])) onChange(next)
  }

  return (
    <div
      ref={handle}
      role="separator"
      aria-orientation={axis === "height" ? "horizontal" : "vertical"}
      aria-label={label}
      aria-valuenow={toTenth(shares[edge])}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      style={style}
      className={cn("group/edge z-10 hidden touch-none outline-none select-none @3xl:block", className)}
      onPointerDown={(event) => {
        if (event.button !== 0) return
        const now = room(event.currentTarget)
        if (!now) return
        // No text is selected on the way, and the drag carries on past the gap.
        event.preventDefault()
        event.currentTarget.focus({ preventScroll: true })
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { ...now, start: at(event) }
      }}
      onPointerMove={(event) => {
        const from = drag.current
        if (!from) return
        // A click that never moved is not a drag.
        if (moved.current === null && at(event) === from.start) return
        move(from.shares, from.shares[edge] + ((at(event) - from.start) / from.pixels) * 100, from.least)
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
        const even = moveEdge(shares, edge, (shares[edge] + shares[edge + 1]) / 2, 0)
        if (even[edge] !== toTenth(shares[edge])) onChange(even)
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && moved.current !== null) {
          putBack()
          return
        }
        if (event.key !== back && event.key !== forward) return
        event.preventDefault()
        const now = room(event.currentTarget)
        if (!now) return
        const from = moved.current ?? now.shares
        move(from, from[edge] + (event.key === forward ? KEY_STEP : -KEY_STEP), now.least)
      }}
      // Held down, an arrow key moves many times and saves once.
      onKeyUp={() => {
        if (!drag.current && moved.current) letGo()
      }}
      onBlur={() => {
        if (!drag.current && moved.current) letGo()
      }}
    >
      <span
        aria-hidden
        className={cn(
          "absolute rounded-full bg-foreground/25 opacity-0 transition-opacity group-hover/edge:opacity-100 group-focus-visible/edge:bg-ring group-focus-visible/edge:opacity-100 group-active/edge:opacity-100",
          bar
        )}
      />
    </div>
  )
}

/**
 * The gap under a top widget, dragged up and down to change that widget's
 * height (Tyler, 26 Dec 2026: "I want to be able to drag vertically"). The
 * widget under it takes the rest.
 */
export function WidgetHeightHandle({
  label,
  index,
  share,
  onChange,
}: {
  /** The widget above. */
  label: string
  /** Which of the layout's heights it moves. */
  index: number
  share: number
  onChange: (share: number) => void
}) {
  return (
    <EdgeHandle
      axis="height"
      label={`Height of ${label}`}
      shares={[share, 2 * EVEN_SHARE - share]}
      edge={0}
      min={MIN_TOP_SHARE}
      max={MAX_TOP_SHARE}
      // The gap itself, and 12px across when the gutter is narrower, so it can
      // still be caught: what it covers then is the cards' own edges.
      className="absolute inset-x-0 top-[calc(100%+var(--widget-gap)/2)] h-[max(var(--widget-gap),12px)] -translate-y-1/2 cursor-row-resize"
      bar="top-1/2 left-1/2 h-1 w-8 -translate-1/2"
      measure={(handle) => {
        const spot = handle.parentElement
        const grid = handle.closest<HTMLElement>("[data-widget-grid]")
        if (!spot || !grid) return null
        const both = grid.getBoundingClientRect().height - (parseFloat(getComputedStyle(grid).rowGap) || 0)
        const { height } = spot.getBoundingClientRect()
        return { sizes: [height, both - height], least: parseFloat(getComputedStyle(spot).minHeight) || 0 }
      }}
      paint={(handle, [top]) =>
        handle
          .closest<HTMLElement>("[data-widget-grid]")
          ?.style.setProperty(topShareVariable(index), String(top / 100))
      }
      onChange={([top]) => onChange(top)}
    />
  )
}

/**
 * The gap after a column, dragged left and right to make the whole column
 * wider or narrower (Tyler, 26 Dec 2026: "just make it drag whole col"). The
 * column after it takes the rest, and any others stay as they are.
 */
export function WidgetColumnHandle({
  label,
  column,
  shares,
  onChange,
}: {
  /** The column before the gap. */
  label: string
  column: number
  /** Every column's width, out of 100. */
  shares: number[]
  onChange: (shares: number[]) => void
}) {
  return (
    <EdgeHandle
      axis="width"
      label={`Width of ${label}`}
      shares={shares}
      edge={column}
      min={MIN_COLUMN_SHARE}
      max={100 - MIN_COLUMN_SHARE}
      style={{ gridColumn: column + 1 }}
      // The gap itself, and 12px across when the gutter is narrower. The extra
      // is all on the column after it, because the one before it has its
      // widgets' scroll bars along that edge.
      className="relative row-start-1 h-full w-[max(var(--widget-gap),12px)] translate-x-full cursor-col-resize justify-self-end"
      bar="top-1/2 left-[calc(var(--widget-gap)/2)] h-8 w-1 -translate-1/2"
      measure={(handle) => {
        const columns = handle.closest<HTMLElement>("[data-widget-columns]")
        if (!columns) return null
        const sizes = getComputedStyle(columns).gridTemplateColumns.split(" ").map(parseFloat)
        if (sizes.length !== shares.length || sizes.some(Number.isNaN)) return null
        const even = sizes.reduce((sum, size) => sum + size, 0) / sizes.length
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
        return { sizes, least: Math.min(COLUMN_LEAST.rem * rem, even * COLUMN_LEAST.ofEven) }
      }}
      paint={(handle, next) => {
        const columns = handle.closest<HTMLElement>("[data-widget-columns]")
        next.forEach((share, index) => columns?.style.setProperty(columnVariable(index), `${share}fr`))
      }}
      onChange={onChange}
    />
  )
}
