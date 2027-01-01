import * as React from "react"

/** How far sideways a finger goes to move one day, in pixels. */
const FAR_ENOUGH = 60

type Point = { x: number; y: number }

/** 1 for the next, a swipe left, and -1 for the one before. 0 for a tap, or a scroll that drifted. */
function swipeStep(from: Point, to: Point): -1 | 0 | 1 {
  const across = to.x - from.x
  if (Math.abs(across) < FAR_ENOUGH || Math.abs(across) <= Math.abs(to.y - from.y)) return 0
  return across < 0 ? 1 : -1
}

/**
 * The touch handlers for what a swipe steps through: the Board's and Day's one
 * day on a phone. Two fingers, a touch the phone takes away, a page that is
 * zoomed in and a row being dragged (`held`) are never a swipe.
 */
export function useSwipe(onStep: (by: -1 | 1) => void, held = false) {
  const from = React.useRef<Point | null>(null)
  React.useEffect(() => {
    if (held) from.current = null
  }, [held])
  return {
    onTouchStart: ({ touches }: React.TouchEvent) => {
      const zoomed = (window.visualViewport?.scale ?? 1) > 1
      from.current = touches.length === 1 && !zoomed ? { x: touches[0].clientX, y: touches[0].clientY } : null
    },
    onTouchEnd: ({ changedTouches }: React.TouchEvent) => {
      const start = from.current
      from.current = null
      const by = start ? swipeStep(start, { x: changedTouches[0].clientX, y: changedTouches[0].clientY }) : 0
      if (by) onStep(by)
    },
    onTouchCancel: () => {
      from.current = null
    },
  }
}
