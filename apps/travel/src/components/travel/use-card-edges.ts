import * as React from "react"

import { pullLines } from "@/components/travel/pull-lines"
import { timeOfMinutes } from "@/lib/travel/day-hours"
import { takenSpan, type DayEdge, type DayHours } from "@/lib/travel/day-times"
import type { DrawnCard } from "@/lib/travel/repeat-cards"
import { pulledCard } from "@/lib/travel/time-blocks"

/** The times an edge leaves a card with. Its foot changes the length alone. */
type PulledTime = { startTime?: string; durationMinutes: number }
type Pulled = { id: string; edge: DayEdge; time: PulledTime }

/**
 * Pulling the top or the foot of a card on the Board up or down with the
 * mouse, so it starts or ends on another of the day's times (Tyler, 27 Dec
 * 2026: "I want to hover over the edge and drag the activity up and down to
 * fill the time"). The day is drawn as it would be while it is pulled.
 */
export function useCardEdges() {
  const [pulled, setPulled] = React.useState<Pulled | null>(null)
  const grab = <T extends DrawnCard>(event: React.PointerEvent, card: T, edge: DayEdge, hours: DayHours, onEnd: (card: T, time: PulledTime) => void) => {
    const was = takenSpan(card)
    if (!was) return
    let now = was
    const time = (): PulledTime => ({
      ...(edge === "start" ? { startTime: timeOfMinutes(now.start) } : {}),
      durationMinutes: now.end - now.start,
    })
    pullLines(
      event,
      (lines) => {
        now = pulledCard(was, edge, lines * hours.step, hours)
        setPulled({ id: card.id, edge, time: time() })
      },
      (letGo) => {
        setPulled(null)
        if (letGo && now[edge] !== was[edge]) onEnd(card, time())
      }
    )
  }
  /** The card as it is being pulled, or as it is. */
  const asPulled = React.useCallback(<T extends DrawnCard>(card: T): T => (card.id === pulled?.id ? { ...card, ...pulled.time } : card), [pulled])
  return { pulled, grab, asPulled }
}
