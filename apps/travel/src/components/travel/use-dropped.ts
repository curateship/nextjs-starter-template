import * as React from "react"

import type { Activity, TripPage } from "@/lib/api/travel/trips"
import type { Placement } from "@/lib/travel/board"
import type { DayInfo } from "@/lib/travel/rules"
import { readDayInfo } from "@/lib/travel/trip-days"

/** Where one drop leaves the trip: its cards, and for a dragged day the days' descriptions and hours. */
type Drop = { cards: Placement; dayInfo?: DayInfo[] }

/**
 * The trip's cards and day descriptions as the last drops left them, so a
 * dropped card or day stays put while its save and the reload run (Travel
 * polish 2, part 8). `hold` draws a drop until `save` ends: by then the
 * reloaded trip has it, or a refused save lets the old place show again. Each
 * drop says where its cards end up, not how far they moved, so one drawn over
 * a trip that already has it changes nothing, and two drops can save at once.
 */
export function useDropped(page: TripPage) {
  const [drops, setDrops] = React.useState<readonly Drop[]>([])
  const activities = React.useMemo(
    () =>
      drops.reduce<Activity[]>(
        (cards, drop) => cards.map((card) => (drop.cards.has(card.id) ? { ...card, ...drop.cards.get(card.id) } : card)),
        page.activities
      ),
    [drops, page.activities]
  )
  const dayInfo = React.useMemo(() => drops.reduce((info, drop) => drop.dayInfo ?? info, readDayInfo(page.trip)), [drops, page.trip])

  function hold(drop: Drop, save: () => Promise<unknown>) {
    setDrops((was) => [...was, drop])
    // A transition, like the router's own, so the drop never goes before the reloaded trip is drawn.
    const letGo = () => React.startTransition(() => setDrops((was) => was.filter((each) => each !== drop)))
    void save().then(letGo, letGo)
  }

  return { activities, dayInfo, hold }
}
