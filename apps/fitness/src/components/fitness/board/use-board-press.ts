import * as React from "react"

/** What a press on the Board lands on that keeps its own meaning. */
const NOT_EMPTY =
  "[data-card], button, input, textarea, a, label, [role=button], [role=dialog], [data-drag-day], [data-slot=scroll-area-scrollbar]"
/** How far a press moves before it is a drag. */
const DECIDED_AFTER = 4

/** Whether an event is on the Board's own empty space. A menu opened from it reports its clicks here too, though it isn't in it. */
export const onEmptySpace = (event: React.MouseEvent) =>
  event.target instanceof Element && event.currentTarget.contains(event.target) && !event.target.closest(NOT_EMPTY)

export const boardViewport = (area: HTMLElement | null) => area?.querySelector<HTMLElement>("[data-slot=scroll-area-viewport]") ?? null

/** Dragging the Board's empty space scrolls it, the way a map pans. Touch scrolls by itself. */
export function useBoardPan(area: React.RefObject<HTMLDivElement | null>) {
  const [panning, setPanning] = React.useState(false)
  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    const viewport = boardViewport(area.current)
    if (event.button !== 0 || event.pointerType === "touch" || !viewport || !onEmptySpace(event)) return
    const { clientX: x, clientY: y } = event
    const { scrollLeft, scrollTop } = viewport
    let moved = false
    const onMove = (next: PointerEvent) => {
      if (!moved && Math.hypot(next.clientX - x, next.clientY - y) < DECIDED_AFTER) return
      if (!moved) setPanning(true)
      moved = true
      viewport.scrollLeft = scrollLeft - (next.clientX - x)
      viewport.scrollTop = scrollTop - (next.clientY - y)
    }
    const stop = () => {
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", stop)
      window.removeEventListener("pointercancel", stop)
      setPanning(false)
    }
    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", stop)
    window.addEventListener("pointercancel", stop)
  }
  return { panning, onPointerDown }
}
