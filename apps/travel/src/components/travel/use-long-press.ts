import * as React from "react"

/** How long a finger rests before a menu opens, on a phone. */
const LONG_PRESS_MS = 550

/**
 * Press and hold opens a right-click menu, for iPhones, whose browsers send no
 * right-click on a hold (Travel polish 3, part 5). Spread what it answers on
 * the card, row or button. A scroll or a tap opens nothing, and the click
 * some phones send as the finger lifts never reaches what was held. With no
 * `onHold`, as with no signal, a hold does nothing.
 */
export function useLongPress(onHold: ((at: { x: number; y: number }) => void) | undefined) {
  const timer = React.useRef<number | null>(null)
  const held = React.useRef(false)
  const cancel = () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
  }
  React.useEffect(() => cancel, [])
  return {
    onTouchStart: (event: React.TouchEvent) => {
      cancel()
      held.current = false
      if (!onHold) return
      const { clientX: x, clientY: y } = event.touches[0]
      timer.current = window.setTimeout(() => {
        held.current = true
        onHold({ x, y })
      }, LONG_PRESS_MS)
    },
    onTouchMove: cancel,
    onTouchEnd: cancel,
    onTouchCancel: cancel,
    onClickCapture: (event: React.MouseEvent) => {
      if (!held.current) return
      held.current = false
      event.preventDefault()
      event.stopPropagation()
    },
  }
}
