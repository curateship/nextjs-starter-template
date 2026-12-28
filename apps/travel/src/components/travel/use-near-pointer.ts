import * as React from "react"
import type { DragStartEvent, Modifiers } from "@dnd-kit/core"

/** How far into the copy the pointer sits, once it has been moved there. */
const INTO_COPY = 24

/**
 * Keeps the copy that follows the pointer under it. A card on the Board is as tall as its time and its copy is not, so
 * one taken hold of near its foot would leave the copy hours above the time it is let go on.
 */
export function useNearPointer() {
  // Where on the screen the drag began, and how far down the card that was.
  const grabbed = React.useRef({ y: 0, into: 0 })
  const [modifiers] = React.useState<Modifiers>(() => [
    // Read from the card as it is now, since its day closes up once its times are free again.
    ({ activeNodeRect, overlayNodeRect, transform }) =>
      activeNodeRect && overlayNodeRect && grabbed.current.into > overlayNodeRect.height
        ? { ...transform, y: transform.y + grabbed.current.y - INTO_COPY - activeNodeRect.top }
        : transform,
  ])
  const grab = ({ activatorEvent: event }: DragStartEvent) => {
    const card = event.target instanceof Element ? event.target.closest("li[data-activity-id]") : null
    grabbed.current = card && event instanceof MouseEvent ? { y: event.clientY, into: event.clientY - card.getBoundingClientRect().top } : { y: 0, into: 0 }
  }
  return { modifiers, grab }
}
