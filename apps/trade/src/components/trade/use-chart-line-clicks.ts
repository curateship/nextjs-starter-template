import * as React from "react"

/**
 * Clicks on the lines an indicator draws.
 *
 * The lines themselves never take the pointer. This listens to the chart
 * underneath instead, so a press that starts on a line still pans the chart,
 * and only a click that stayed put picks the line.
 */

export type ChartPoint = { x: number; y: number }

/** How close to a line a click has to land. A finger gets more room. */
const REACH = { mouse: 7, touch: 14 }
/** A press that travelled further than this was a pan. */
const CLICK_SLOP = { mouse: 3, touch: 8 }
/** A finger held longer than this opens the chart's order menu instead. */
const TOUCH_HOLD_MS = 500

/** Presses one indicator took, so another's line under it leaves them alone. */
const taken = new WeakSet<Event>()

/** How far a point is from a drawn line, in pixels. */
function distanceTo(points: readonly ChartPoint[], { x, y }: ChartPoint): number {
  let nearest = Number.POSITIVE_INFINITY
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1]
    const to = points[index]
    const across = to.x - from.x
    const up = to.y - from.y
    const along = Math.min(
      1,
      Math.max(
        0,
        ((x - from.x) * across + (y - from.y) * up) /
          (across * across + up * up || 1)
      )
    )
    nearest = Math.min(
      nearest,
      Math.hypot(from.x + along * across - x, from.y + along * up - y)
    )
  }
  return nearest
}

export function useChartLineClicks({
  svg: svgRef,
  width,
  lines,
  onPoint,
  onPick,
}: {
  svg: React.RefObject<SVGSVGElement | null>
  /** The plot's, without the price axis. */
  width: number
  lines: readonly { id: string; points: readonly ChartPoint[] }[]
  /** The line under the mouse, or null. */
  onPoint: (id: string | null) => void
  onPick: (id: string, at: ChartPoint) => void
}) {
  React.useEffect(() => {
    const svg = svgRef.current
    const plot = svg?.closest('[data-slot="chart-ready"]')
    if (!svg || !plot) return
    let press: (ChartPoint & { id: string; time: number }) | null = null
    let pointed: HTMLElement | null = null

    const read = (event: PointerEvent) => {
      const box = svg.getBoundingClientRect()
      return { x: event.clientX - box.left, y: event.clientY - box.top }
    }
    const lineUnder = (event: PointerEvent): string | null => {
      // Only the bare chart. An order, a button or the person's own drawing
      // over a line takes the press.
      if (!(event.target instanceof HTMLCanvasElement)) return null
      if (taken.has(event)) return null
      const at = read(event)
      if (at.x > width) return null
      const reach = event.pointerType === "touch" ? REACH.touch : REACH.mouse
      const nearest = lines
        .map(({ id, points }) => ({ id, away: distanceTo(points, at) }))
        .sort((one, two) => one.away - two.away)[0]
      if (!nearest || nearest.away > reach) return null
      taken.add(event)
      return nearest.id
    }
    const point = (event: Event) => {
      const pointer = event as PointerEvent
      if (pointer.pointerType === "touch" || pointer.buttons !== 0) return
      const id = lineUnder(pointer)
      onPoint(id)
      pointed?.style.removeProperty("cursor")
      pointed = id ? (pointer.target as HTMLElement) : null
      pointed?.style.setProperty("cursor", "pointer")
    }
    const down = (event: Event) => {
      const pointer = event as PointerEvent
      const id =
        pointer.button === 0 && pointer.isPrimary ? lineUnder(pointer) : null
      press = id ? { ...read(pointer), id, time: pointer.timeStamp } : null
    }
    const up = (event: Event) => {
      const pointer = event as PointerEvent
      const from = press
      press = null
      if (!from) return
      const at = read(pointer)
      const touch = pointer.pointerType === "touch"
      const slop = touch ? CLICK_SLOP.touch : CLICK_SLOP.mouse
      if (Math.hypot(at.x - from.x, at.y - from.y) > slop) return
      if (touch && pointer.timeStamp - from.time >= TOUCH_HOLD_MS) return
      onPick(from.id, from)
    }
    const leave = () => onPoint(null)

    plot.addEventListener("pointermove", point)
    plot.addEventListener("pointerdown", down)
    plot.addEventListener("pointerup", up)
    plot.addEventListener("pointerleave", leave)
    return () => {
      pointed?.style.removeProperty("cursor")
      plot.removeEventListener("pointermove", point)
      plot.removeEventListener("pointerdown", down)
      plot.removeEventListener("pointerup", up)
      plot.removeEventListener("pointerleave", leave)
    }
  }, [svgRef, lines, width, onPoint, onPick])
}
