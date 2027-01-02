import * as React from "react"

import { filterChipClass } from "@/components/directory/public/filter-chip"
import { PinMap } from "@/components/directory/public/pin-map"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import type { SavedCollection } from "@/lib/api/directory/saves"
import { plural } from "@/lib/format/plural"
import { focusRing } from "@/lib/layout/focus-ring"

type Pin = { id: string; title: string; latitude: number; longitude: number; address: string; openText: string; url: string }

/**
 * The saved places as pins (task directory/52, Part 46). One saved in two
 * lists is one pin, and one with no street address has none. There is no map
 * while nothing saved has a spot on it.
 */
export function SavedMap({ apiKey, collections }: { apiKey: string; collections: SavedCollection[] }) {
  const [picked, setPicked] = React.useState<string | null>(null)
  const placed = collections.filter(hasPin)
  const list = placed.find((each) => each.id === picked) ?? null
  const pins = usePins(collections, picked)
  if (!placed.length) return null

  const items = new Set((list ? [list] : collections).flatMap((each) => each.items.map((item) => item.id)))
  const missing = items.size - pins.length
  return (
    <Card>
      <CardHeader>
        <CardTitle>On a map</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        {placed.length > 1 ? (
          <div role="group" aria-label="Which list shows" className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={list === null} className={filterChipClass(list === null)} onClick={() => setPicked(null)}>
              All lists
            </button>
            {placed.map((each) => (
              <button
                key={each.id}
                type="button"
                aria-pressed={list?.id === each.id}
                className={filterChipClass(list?.id === each.id)}
                onClick={() => setPicked(each.id)}
              >
                {each.name}
              </button>
            ))}
          </div>
        ) : null}
        <PinMap
          small
          apiKey={apiKey}
          pins={pins}
          notice={missing > 0 ? `${missing} ${plural(missing, "place")} with no street address ${missing === 1 ? "is" : "are"} left off.` : null}
          emptyText="Nothing in this list has a place on the map."
          failedText="The map could not be loaded. Try again in a moment."
          regionLabel="Map of your saved places"
          groupLabel="Saved places on this map"
          pinLabel={(pin) => pin.title}
          renderCard={(pin) => (
            <Card size="sm" className="pr-8">
              <CardContent className="grid gap-1">
                <a href={pin.url} className={`w-fit rounded-sm font-medium hover:underline ${focusRing}`}>
                  {pin.title}
                </a>
                {pin.openText ? <p className="text-sm text-muted-foreground">{pin.openText}</p> : null}
                {pin.address ? <p className="text-sm text-muted-foreground">{pin.address}</p> : null}
              </CardContent>
            </Card>
          )}
        />
      </CardContent>
    </Card>
  )
}

const hasPin = (list: SavedCollection) => list.items.some((item) => item.pin)

/** The list picked, or every list. One deleted while it was picked leaves them all showing. */
function shownLists(lists: SavedCollection[], picked: string | null) {
  const list = lists.find((each) => each.id === picked && hasPin(each))
  return list ? [list] : lists
}

/** Held still between draws: the map starts over when it is handed new pins. */
function usePins(lists: SavedCollection[], picked: string | null) {
  return React.useMemo(() => pinsOf(shownLists(lists, picked)), [lists, picked])
}

function pinsOf(lists: SavedCollection[]): Pin[] {
  const pins = new Map<string, Pin>()
  for (const { id, title, address, openText, url, pin } of lists.flatMap((list) => list.items)) {
    if (pin) pins.set(id, { id, title, address, openText, url, ...pin })
  }
  return [...pins.values()]
}
