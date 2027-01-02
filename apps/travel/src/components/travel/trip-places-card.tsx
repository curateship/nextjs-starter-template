import * as React from "react"
import { ChevronRightIcon } from "lucide-react"

import { useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import type { ActivityType } from "@/lib/api/travel/types"
import { placesBlockHidden } from "@/lib/travel/note-blocks"
import { hiddenTypes, listName, typesInOrder } from "@/lib/travel/place-lists"
import { inList } from "@/lib/travel/trip-places"

type PlaceLine = { type: ActivityType; words: string }

/**
 * The picked trip's places on the Trips dashboard (Travel features 11, part
 * 32): "Restaurants: 4 on the trip, 5 saved", a line per type. The numbers are
 * the list's own two groups. Types hidden in the trip's Places block are
 * hidden here, and a type with neither has no line.
 */
export function useTripPlaceLines(): PlaceLine[] {
  const { page, places } = useTrip()
  const { types } = page
  return React.useMemo(() => {
    const hidden = hiddenTypes(placesBlockHidden(page.trip.description), types)
    return typesInOrder(types).flatMap((type) => {
      if (hidden.has(type.id)) return []
      const onTrip = places.onTrip.filter((item) => inList(item, type.id, types)).length
      const saved = places.yours.filter((item) => inList(item, type.id, types)).length
      return onTrip || saved ? [{ type, words: [onTrip ? `${onTrip} on the trip` : null, saved ? `${saved} saved` : null].filter(Boolean).join(", ") }] : []
    })
  }, [page.trip.description, places, types])
}

/** Those lines, each opening the trip on that list. They are the Places tab of the picked trip's "On this trip" block. */
export function TripPlaceRows({ lines, row, onOpen }: { lines: readonly PlaceLine[]; row: string; onOpen: (list: string) => void }) {
  const { types } = useTrip().page
  return (
    <ul className="-mx-4 grid grid-cols-[minmax(0,1fr)]" aria-label="Places on this trip">
      {lines.map(({ type, words }) => (
        <li key={type.id}>
          <button type="button" className={row} onClick={() => onOpen(type.id)}>
            <span className="grid size-8 shrink-0 place-content-center rounded-md bg-muted">
              <ActivityTypeIcon type={type} />
            </span>
            <span className="grid min-w-0 flex-1">
              <span className="truncate">{listName(type.id, types)}</span>
              <span className="truncate text-xs text-muted-foreground tabular-nums">{words}</span>
            </span>
            <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  )
}
