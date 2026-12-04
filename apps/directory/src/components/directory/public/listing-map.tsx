import { ListingCard } from "@/components/directory/public/listing-grid"
import { PinMap } from "@/components/directory/public/pin-map"
import type { PublicMapPin } from "@/lib/api/directory/public"
import {
  DEAL_MARKER_ICON,
  DIRECTORY_DEALS_ONLY_LABEL,
  directoryMapCapNotice,
  directoryPinLabel,
} from "@/lib/directory/listing-map"

/**
 * The browse page's results as pins.
 *
 * The same listings as the grid, drawn on a map, with the same card behind
 * each pin. The map itself is `PinMap`, which the Events page's map shares.
 *
 * A pin whose listing has a deal on gets the deal marker, and the card behind
 * it already shows the headline as its Deal tag.
 */
export function ListingMap({
  apiKey,
  pins,
  total,
  unplaced = 0,
  noMatchText,
  dealsOnly = false,
}: {
  apiKey: string
  pins: PublicMapPin[]
  /** Matching listings that have a location, before the cap. */
  total: number
  /** Matching listings with no location, which the map cannot draw. */
  unplaced?: number
  /**
   * What the browse grid says when nothing matches, said the same way here.
   * A front page row leaves it out: its listings are there, only unmapped.
   */
  noMatchText?: string
  /**
   * The visitor asked for places with a deal on. Only changes what an empty map
   * says: the pins that arrive have already been narrowed by the server.
   */
  dealsOnly?: boolean
}) {
  const missing =
    unplaced === 0
      ? null
      : unplaced === 1
        ? "1 listing has no location, so it is not on the map."
        : `${unplaced} listings have no location, so they are not on the map.`
  return (
    <div className="flex flex-col gap-2 md:gap-3">
      <PinMap
        apiKey={apiKey}
        pins={pins}
        notice={directoryMapCapNotice(pins.length, total)}
        emptyText={
          dealsOnly
            ? `No place with a deal on is on this map. Switch ${DIRECTORY_DEALS_ONLY_LABEL} off to see every listing here.`
            : unplaced || !noMatchText
              ? "None of these listings have a location yet, so there is nothing to put on a map. Switch back to the grid to see them."
              : noMatchText
        }
        failedText="The map could not be loaded. Switch back to the grid, or try again in a moment."
        regionLabel="Map of listings"
        groupLabel="Listings on this map"
        pinLabel={(pin) => directoryPinLabel(pin.title, pin.dealHeadline)}
        pinIcon={(pin) => (pin.dealHeadline ? DEAL_MARKER_ICON : undefined)}
        // Room on the right for the pin card's close button, as the Events
        // map's card leaves it, so it never sits on the rating or bookmark.
        renderCard={(pin) => <ListingCard listing={pin} closeRoom />}
      />
      {missing && pins.length ? (
        <p className="text-sm text-muted-foreground">{missing}</p>
      ) : null}
    </div>
  )
}
