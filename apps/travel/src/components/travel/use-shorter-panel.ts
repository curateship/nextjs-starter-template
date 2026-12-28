import * as React from "react"

import { hasPlaceToRead } from "@/components/travel/activity-place-fields"
import type { ActivityType } from "@/lib/travel/activity-types"
import { isRepeatCard, type DrawnCard } from "@/lib/travel/repeat-cards"

// The Work activities and repeats "Show more" was clicked on, kept for the page's life.
const shownMore = new Set<string>()

type Rows = { place: boolean; rating: boolean; mustDo: boolean }

/**
 * Which of Place, Rating and Must do an open card's panel shows (Travel
 * features 9, part 147). Every type shows all three but Work, which rarely has
 * them: there a line shows once it has something in it, and "Show more" brings
 * the rest back for that activity. A line that is emptied stays until the card
 * is opened again, so it never goes from under the cursor.
 */
export function useShorterPanel(card: DrawnCard, type: ActivityType | null, rates: boolean) {
  const id = isRepeatCard(card) ? card.repeat.id : card.id
  const work = type?.builtin === "work"
  const filled: Rows = {
    place: Boolean(card.place?.name) || hasPlaceToRead(card),
    rating: card.rating !== null || card.goAgain,
    // A repeat has no Must do.
    mustDo: isRepeatCard(card) || card.mustDo,
  }
  const [opened, setOpened] = React.useState({ id, work, had: filled, more: shownMore.has(id) })
  if (opened.id !== id || opened.work !== work) setOpened({ id, work, had: filled, more: shownMore.has(id) })
  const shows = (row: keyof Rows) => !work || opened.more || filled[row] || opened.had[row]
  const rows: Rows = { place: shows("place"), rating: rates && shows("rating"), mustDo: shows("mustDo") }
  return {
    ...rows,
    /** Brings the rest back, or null with nothing left out. */
    showMore:
      rows.place && rows.mustDo && (rows.rating || !rates)
        ? null
        : () => {
            shownMore.add(id)
            setOpened((was) => ({ ...was, more: true }))
          },
  }
}
