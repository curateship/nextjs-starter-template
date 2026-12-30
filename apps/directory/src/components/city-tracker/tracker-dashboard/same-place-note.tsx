import * as React from "react"
import { Link } from "@tanstack/react-router"

import { Button } from "@/components/ui/button"
import { loadPlacesLike, type SamePlace } from "@/lib/api/city-tracker/places"
import { focusRing } from "@/lib/layout/focus-ring"
import { SEARCH_SETTLE_MS } from "@/lib/nav/list-search"
import { cn } from "@/lib/utils"

type Typed = { name: string; address: string; website?: string }

/** The places already here that look like the one typed, asked again once typing stops. A failed look warns about none. */
function useSamePlaces({ name, address, website = "" }: Typed, exceptId: string | null): SamePlace[] {
  const key = JSON.stringify([name, address, website, exceptId])
  const [answer, setAnswer] = React.useState<{ key: string; places: SamePlace[] }>({ key: "", places: [] })
  React.useEffect(() => {
    let gone = false
    const timer = setTimeout(() => {
      loadPlacesLike({ name, address, website }, exceptId).then(
        (places) => {
          if (!gone) setAnswer({ key, places })
        },
        () => undefined
      )
    }, SEARCH_SETTLE_MS)
    return () => {
      gone = true
      clearTimeout(timer)
    }
  }, [key, name, address, website, exceptId])
  return answer.key === key ? answer.places : []
}

/** "You may have this place already", with which and why (task city-tracker/01, Part 13). It only warns. */
export function SamePlaceNote({
  typed,
  exceptId = null,
  busy = false,
  onAdd,
}: {
  typed: Typed
  exceptId?: string | null
  busy?: boolean
  /** On a tip: "Add to this place". */
  onAdd?: (place: SamePlace) => void
}) {
  const places = useSamePlaces(typed, exceptId)
  if (!places.length) return null
  return (
    <div role="status" className="grid gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
      <p className="font-medium">You may have this place already.</p>
      <ul className="grid gap-2">
        {places.map((place) => (
          <li key={place.id} className="grid gap-0.5">
            <Link
              to="/admin/city-tracker"
              search={{ tab: place.state === "draft" ? "draft" : undefined, open: place.id }}
              className={cn("w-fit max-w-full rounded-sm font-medium underline underline-offset-2 wrap-break-word", focusRing)}
            >
              {place.name}
            </Link>
            <span className="text-muted-foreground">
              {place.state === "draft" ? "Draft. " : ""}
              {place.matched === "address" ? "Same street address, and a very close name." : "Same website."}
            </span>
            {onAdd ? (
              <Button type="button" variant="outline" size="sm" className="mt-1 w-fit" disabled={busy} onClick={() => onAdd(place)}>
                Add to this place
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  )
}
