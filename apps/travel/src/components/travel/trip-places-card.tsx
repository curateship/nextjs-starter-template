import * as React from "react"
import { ChevronRightIcon, MapPinnedIcon } from "lucide-react"

import { PanelCard } from "@/components/shared/panel-card"
import { useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { placesBlockHidden } from "@/lib/travel/note-blocks"
import { hiddenTypes, listName, typesInOrder } from "@/lib/travel/place-lists"
import { inList } from "@/lib/travel/trip-places"

/**
 * The picked trip's places on the Trips dashboard (Travel features 11, part
 * 32): "Restaurants: 4 on the trip, 5 saved", a line per type, each opening the
 * trip on that list. The numbers are the list's own two groups. Types hidden in
 * the trip's Places block are hidden here, and a type with neither has no line.
 */
export function TripPlacesCard({ row, onOpen }: { row: string; onOpen: (list: string) => void }) {
  const { page, places } = useTrip()
  const { types } = page
  const lines = React.useMemo(() => {
    const hidden = hiddenTypes(placesBlockHidden(page.trip.description), types)
    return typesInOrder(types).flatMap((type) => {
      if (hidden.has(type.id)) return []
      const onTrip = places.onTrip.filter((item) => inList(item, type.id, types)).length
      const saved = places.yours.filter((item) => inList(item, type.id, types)).length
      return onTrip || saved ? [{ type, words: [onTrip ? `${onTrip} on the trip` : null, saved ? `${saved} saved` : null].filter(Boolean).join(", ") }] : []
    })
  }, [page.trip.description, places, types])
  if (!lines.length) return null
  return (
    <PanelCard icon={<MapPinnedIcon />} storageId="trip-record-places" title="Places">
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
    </PanelCard>
  )
}
