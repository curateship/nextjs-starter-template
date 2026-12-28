import * as React from "react"

import { DAY_EDGE, TIME_ROW, timeRowOf, type DayTime } from "@/components/travel/use-day-times"
import { followPointer } from "@/lib/travel/follow-pointer"

/** What a press on the board lands on that keeps its own meaning. */
export const NOT_EMPTY = `[data-activity-id], button, input, textarea, a, [role=button], [contenteditable], [aria-roledescription], [data-slot=scroll-area-scrollbar], [${TIME_ROW}], [${DAY_EDGE}]`

/** How far a press moves before it is a drag, and says which way it goes. */
const DECIDED_AFTER = 4

/** A stretch of one day's free time being pulled out with the mouse, in minutes. */
type PulledTimes = DayTime & { to: number }

/**
 * What dragging the board's empty space does. Sideways scrolls it (task
 * "Misc": "I want to be able to drag empty space to go horizontal scroll"),
 * the way a map pans. Cards, buttons and a day's heading keep their own drag.
 * A day's times are the board's empty space to a sideways drag, and buttons to
 * a click. Pulling down from a time marks a stretch of the day instead, and
 * `onPulled` hears it as the button is let go (Travel features 9, part 53).
 * Touch only scrolls.
 */
export function useBoardPress(
  area: React.RefObject<HTMLDivElement | null>,
  {
    endOf,
    onPulled,
  }: {
    /** When the free time that starts here ends: as the next activity or a folded part of the day starts, or with the day's hours. */
    endOf: (time: DayTime) => number
    onPulled: (pulled: PulledTimes, row: HTMLElement) => void
  }
) {
  const [panning, setPanning] = React.useState(false)
  const [pulled, setPulled] = React.useState<PulledTimes | null>(null)
  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || event.pointerType === "touch") return
    const target = event.target
    if (!(target instanceof Element) || (target.closest(NOT_EMPTY) && !target.closest(`[${TIME_ROW}]`))) return
    const viewport = area.current?.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]")
    if (!viewport) return
    const found = timeRowOf(target)
    const time = found?.listed ? found : null
    const startX = event.clientX
    const startY = event.clientY
    const startLeft = viewport.scrollLeft
    let way: "across" | "down" | null = null
    let stretch: PulledTimes | null = null
    const onMove = (next: PointerEvent) => {
      const across = next.clientX - startX
      const down = next.clientY - startY
      if (!way && time && down >= DECIDED_AFTER && down > Math.abs(across)) way = "down"
      else if (!way && Math.abs(across) >= DECIDED_AFTER) {
        way = "across"
        setPanning(true)
      }
      if (way === "across") viewport.scrollLeft = startLeft - across
      if (way !== "down" || !time) return
      const { day, minutes, row } = time
      const end = endOf(time)
      const to = Math.min(timeAt(row, next.clientY, end) ?? end, end)
      if (to === (stretch?.to ?? minutes)) return
      stretch = to > minutes ? { day, minutes, to } : null
      setPulled(stretch)
    }
    followPointer(onMove, (letGo) => {
      setPanning(false)
      setPulled(null)
      if (way) swallowNextClick()
      if (stretch && time && letGo) onPulled(stretch, time.row)
    })
  }
  return { panning, pulled, onPointerDown }
}

/** The day's time at this height on the screen, or null past the last one before `end`. */
function timeAt(row: HTMLElement, y: number, end: number) {
  const day = row.closest("[data-day-column]")!
  const run = [...day.querySelectorAll<HTMLElement>(`button[${TIME_ROW}]`)].filter((each) => Number(each.getAttribute(TIME_ROW)) < end)
  if (y >= run.at(-1)!.getBoundingClientRect().bottom) return null
  const at = run.filter((each) => each.getBoundingClientRect().top <= y).at(-1)
  return at ? Number(at.getAttribute(TIME_ROW)) : 0
}

/** The board moves with the pointer, so a drag that began on a time ends on it too, which the browser calls a click. */
function swallowNextClick() {
  const swallow = (event: MouseEvent) => {
    event.stopPropagation()
    event.preventDefault()
  }
  window.addEventListener("click", swallow, { capture: true, once: true })
  // The click, when there is one, comes at once. A card let go waits as long (dnd-kit).
  window.setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 50)
}
