import * as React from "react"
import { PlusIcon } from "lucide-react"

import { AddToDay } from "@/components/travel/add-to-day"
import { useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { Button } from "@/components/ui/button"
import { ALL_PLACES, findPlaces } from "@/lib/travel/trip-places"

const MOST = 5

/**
 * What the trip's search finds in his Places (Travel features 11, part 25):
 * the ones in the trip's cities that aren't on it, whether or not an activity
 * matches too. One opens the days to add it to. Show all is All places with the
 * same search. Nothing shows when none match, or with no signal to add one by.
 */
export function SearchedPlaces({ q, onAdded }: { q: string; onAdded: (id: string, day: number | null) => void }) {
  const { places, typesById, list, readOnly } = useTrip()
  const found = React.useMemo(() => (q.trim() ? findPlaces(places, { q }).yours : []), [places, q])
  if (!found.length || readOnly) return null
  return (
    <section aria-label="In your Places" className="flex flex-wrap items-center gap-2 border-b px-4 py-2">
      <p className="text-sm text-muted-foreground">{found.length} in your Places</p>
      {found.slice(0, MOST).map((item) => (
        <AddToDay key={item.id} items={[item]} onAdded={onAdded}>
          <Button type="button" variant="outline" size="sm" className="max-w-56" aria-label={`Add ${item.title} to a day`}>
            <ActivityTypeIcon type={typesById.get(item.typeId ?? "")} />
            <span className="truncate">{item.title}</span>
            <PlusIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          </Button>
        </AddToDay>
      ))}
      <Button type="button" variant="ghost" size="sm" onClick={() => list?.show(ALL_PLACES, q)}>
        Show all
      </Button>
    </section>
  )
}
