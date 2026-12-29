import { ListingCard } from "@/components/directory/public/listing-grid"
import { PinMap } from "@/components/directory/public/pin-map"
import type { PublicPostPage } from "@/lib/api/posts/public"

/**
 * A post's places as pins, above its words (Tyler, 29 Dec 2026, folding Guides
 * into Posts). The same pins and cards as the Directory page's map. The server
 * only sends one with two pins or more.
 */
export function PostMap({ map }: { map: NonNullable<PublicPostPage["map"]> }) {
  return (
    <PinMap
      apiKey={map.apiKey}
      pins={map.pins}
      notice={null}
      emptyText="None of the places in this post are on the map yet."
      failedText="The map could not be loaded. The places are in the post below."
      regionLabel="Map of the places in this post"
      groupLabel="Places in this post"
      pinLabel={(pin) => pin.title}
      renderCard={(pin) => <ListingCard listing={pin} />}
    />
  )
}
