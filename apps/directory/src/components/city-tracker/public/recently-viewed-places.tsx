import * as React from "react"

import { TrackerCards } from "@/components/city-tracker/public/tracker-cards"
import { Button } from "@/components/ui/button"
import { loadRecentTrackerPlaces } from "@/lib/api/city-tracker/public"
import type { TrackerCardList } from "@/lib/city-tracker/tracker-card"
import { clearRecentPlaces, readRecentPlaces, RECENT_PLACES_SHOWN, rememberPlace } from "@/lib/city-tracker/tracker-browser-list"

/**
 * "Recently viewed" at the foot of the City tracker page and of each place's
 * page (task city-tracker/01, Part 38), by the rules of
 * `recently-viewed-people.tsx`.
 *
 * On a place's page it also records it, after reading the list, so the page
 * being read is never one of its own cards. The cards are read fresh each
 * time, so a place deleted or unpublished is simply not there.
 */
export function RecentlyViewedPlaces({
  currentId,
}: {
  /** The place whose page this is. Absent on the City tracker page. */
  currentId?: string
}) {
  // Tagged with the page they were read for, so moving from one place to
  // another through this row never leaves the last page's cards up.
  const [row, setRow] = React.useState<{ forId: string | undefined; found: TrackerCardList | null }>({ forId: undefined, found: null })

  React.useEffect(() => {
    const ids = readRecentPlaces().filter((id) => id !== currentId)
    if (currentId) rememberPlace(currentId)
    if (ids.length === 0) return
    let current = true
    loadRecentTrackerPlaces(ids)
      .then((fresh) => {
        if (current) setRow({ forId: currentId, found: fresh })
      })
      // The row is an extra. A failed read leaves it out of a page that loaded fine.
      .catch(() => undefined)
    return () => {
      current = false
    }
  }, [currentId])

  const found = row.forId === currentId ? row.found : null
  if (!found?.places.length) return null

  return (
    <section className="grid gap-2 md:gap-3" aria-labelledby="recently-viewed-places">
      <div className="flex items-center justify-between gap-2">
        <h2 id="recently-viewed-places" className="text-lg font-semibold tracking-tight">
          Recently viewed
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            clearRecentPlaces()
            setRow({ forId: currentId, found: null })
          }}
        >
          Clear
        </Button>
      </div>
      <TrackerCards {...found} places={found.places.slice(0, RECENT_PLACES_SHOWN)} />
    </section>
  )
}
