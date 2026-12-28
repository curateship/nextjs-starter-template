import * as React from "react"

import { pullLines } from "@/components/travel/pull-lines"
import { pulledEdge, type DayEdge, type DayHours } from "@/lib/travel/day-times"

/** A day being made longer or shorter: which end of it is held, and the minutes it would start or end at. */
type Pulled = { day: number; edge: DayEdge; minutes: number }

/**
 * Pulling the bar over a day's first time, or the one under its last, up or
 * down with the mouse, which gives the day hours of its own (Travel features
 * 9, part 81; Tyler, 27 Dec 2026: "add this bar reveal for the top too"): one
 * time for each line it passes. The day is drawn as it would be until its save
 * is in.
 */
export function useDayEdges(onEnd: (pulled: Pulled) => Promise<unknown>) {
  const [pulled, setPulled] = React.useState<Pulled | null>(null)
  const grab = (event: React.PointerEvent, day: number, edge: DayEdge, hours: DayHours) => {
    let minutes = hours[edge]
    pullLines(
      event,
      (lines) => {
        minutes = pulledEdge(hours, edge, Math.round(lines))
        setPulled({ day, edge, minutes })
      },
      (letGo) => {
        const done = () => setPulled(null)
        if (letGo && minutes !== hours[edge]) void onEnd({ day, edge, minutes }).then(done, done)
        else done()
      }
    )
  }
  return { pulled, grab }
}
