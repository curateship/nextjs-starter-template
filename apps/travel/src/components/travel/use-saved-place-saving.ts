import * as React from "react"

import { useShownValue } from "@/components/travel/use-shown-value"
import { fillSavedPlace } from "@/lib/api/travel/maps-link"
import { addSavedTips } from "@/lib/api/travel/place-tips"
import { editSavedPlace, type SavedPlace } from "@/lib/api/travel/saved-places"
import { fillSavedPhoto, type PlaceDetails } from "@/lib/api/travel/services"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import type { TripCopies } from "@/lib/travel/place-copies"
import { showErrorToast } from "@/lib/toast/error-toast"

type Patch = Omit<Parameters<typeof editSavedPlace>[0], "savedPlaceId">

/**
 * How a saved place saves, on the Places dashboard and in a trip's lists
 * (`place-details.tsx`). A refused save says why. A place refused because it is
 * already saved goes back to the one kept, by drawing its field again:
 * `placeRound` is that field's key.
 *
 * Called once for as long as the place is open, never inside a box that shuts:
 * a Google photo can land after the box has gone.
 */
export function useSavedPlaceSaving(
  place: SavedPlace,
  /**
   * What the server just saved. Only what changed, because a photo can land after the place is closed, and the rest
   * of what this holds is old by then.
   */
  onChange: (placeId: string, change: Partial<SavedPlace>) => void,
  /** The same place on trips that aren't over, when they now say otherwise (Travel features 11, part 29). */
  onAsk?: (placeId: string, found: TripCopies | null) => void
) {
  const latest = React.useRef(place)
  React.useEffect(() => {
    latest.current = place
  })
  // The place field keeps its own text, so it is drawn afresh when the place changes under it.
  const [placeRound, setPlaceRound] = React.useState(0)

  const save = React.useCallback(
    async (patch: Patch) => {
      try {
        const { foundCity: _found, city: _typed, ...kept } = patch
        // The city as the server read or kept it, since a new address brings another.
        const { onTrips = null, ...city } = (await editSavedPlace({ savedPlaceId: place.id, ...patch })) ?? {}
        const change = { ...kept, ...city }
        latest.current = { ...latest.current, ...change }
        onChange(place.id, change)
        onAsk?.(place.id, onTrips)
        return true
      } catch (error) {
        showErrorToast(getTravelErrorMessage(error))
        return false
      }
    },
    [onAsk, onChange, place.id]
  )

  const been = useShownValue(place.been, (next) => save({ been: next }))

  /** Everything a Google Maps link gives. Throws when it is refused, for its field to say why. */
  async function fill(link: string) {
    const filled = await fillSavedPlace(place.id, link)
    setPlaceRound((count) => count + 1)
    latest.current = filled.place
    onChange(place.id, filled.place)
    onAsk?.(place.id, filled.onTrips ?? null)
    return filled
  }

  async function pickPlace({ place: next, city, website, phone, photoName }: PlaceDetails) {
    const was = place.place
    if (was && next.name === was.name && next.address === was.address && next.placeId === was.placeId) return
    const ok = await save({
      place: next.name || next.address ? next : null,
      foundCity: city,
      // Only a Google pick brings a website and phone; a typed place keeps what was there.
      ...(website ? { website } : {}),
      ...(phone ? { phone } : {}),
    })
    if (!ok) {
      setPlaceRound((count) => count + 1)
      return
    }
    // It lands a moment after the place. One that won't come leaves the picture empty.
    if (!photoName || latest.current.photoUrl) return
    const filled = await fillSavedPhoto(place.id, photoName).catch(() => null)
    // A picture added since is the newer one.
    if (!filled?.photoUrl || latest.current.photoUrl) return
    const picture = { photoUrl: filled.photoUrl, photoCredit: null }
    latest.current = { ...latest.current, ...picture }
    onChange(place.id, picture)
  }

  /** Tips by AI, after the notes. False once it is said why there are none. */
  async function addTips() {
    try {
      onChange(place.id, await addSavedTips(place.id))
      return true
    } catch (error) {
      showErrorToast(getTravelErrorMessage(error))
      return false
    }
  }

  return { save, been, fill, pickPlace, placeRound, addTips }
}
