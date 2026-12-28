import type * as React from "react"

import { TIME_ROW } from "@/components/travel/use-day-times"
import { followPointer } from "@/lib/travel/follow-pointer"

/** Follows the mouse up or down a day from where it was pressed, in the day's lines, until it lets go. A finger scrolls instead. */
export function pullLines(event: React.PointerEvent, onMove: (lines: number) => void, onEnd: (letGo: boolean) => void) {
  if (event.button !== 0 || event.pointerType === "touch") return
  // The day's words would be selected.
  event.preventDefault()
  const line = event.currentTarget.closest("[data-day-column]")?.querySelector(`[${TIME_ROW}]`)
  const height = line?.getBoundingClientRect().height || 24
  const from = event.clientY
  followPointer(({ clientY }) => onMove((clientY - from) / height), onEnd)
}
