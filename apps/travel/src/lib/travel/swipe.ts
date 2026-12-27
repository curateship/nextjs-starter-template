import * as React from "react"

/** How far sideways a finger goes to move one day or one photo, in pixels. */
const FAR_ENOUGH = 60

type Point = { x: number; y: number }

/**
 * Which way a finger's path steps: 1 for the next, a swipe left, and -1 for
 * the one before. 0 when it went less than 60px sideways, or no further
 * sideways than up or down, which is a scroll that drifted (Travel polish 8,
 * part 6).
 */
export function swipeStep(from: Point, to: Point): -1 | 0 | 1 {
  const across = to.x - from.x
  if (Math.abs(across) < FAR_ENOUGH || Math.abs(across) <= Math.abs(to.y - from.y)) return 0
  return across < 0 ? 1 : -1
}

/**
 * The touch handlers for something a swipe steps through: the Board's one day
 * on a phone, and an activity's large photo. Two fingers, a touch the phone
 * takes away, and a finger moving around a page that is zoomed in are never a
 * swipe.
 */
export function useSwipe(onStep: (by: -1 | 1) => void) {
  const from = React.useRef<Point | null>(null)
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
