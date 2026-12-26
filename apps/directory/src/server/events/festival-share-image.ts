import { listingShareImageVersion, renderListingShareImage } from "@/lib/directory/listing-share-image"
import { festivalShareImagePath } from "@/lib/events/festivals"
import type { enforceRateLimit } from "@/server/auth/rate-limit"
import type { CustomShellDb } from "@/server/db"
import type { VisitorSite } from "@/server/directory/public"
import { publicShareImageResponse, type DrawShareImage } from "@/server/directory/share-image"
import { festivalShareInputFor } from "@/server/events/public-festivals"

/**
 * The drawn share card for a festival with no cover, at
 * /festivals/share-image/<address>: the listing card with "Festival · Jul 3 to
 * 5 · 12 events" where a listing's card shows its category.
 *
 * Drawn only while the Festivals and Events pages are open to everyone, like
 * the feed and the sitemap: a card is fetched by a link preview that is never
 * signed in.
 */
export function festivalShareImageResponse(input: {
  request: Request
  site: VisitorSite | null
  slug: string
  requestAddress: string
  database?: CustomShellDb
  limit?: typeof enforceRateLimit
  draw?: DrawShareImage
}): Promise<Response> {
  const draw = input.draw ?? renderListingShareImage
  return publicShareImageResponse({
    ...input,
    kind: "festival",
    path: festivalShareImagePath,
    read: async (site, slug, database) => {
      const card = await festivalShareInputFor(site, slug, database)
      return card ? { svg: draw(card), version: listingShareImageVersion(card) } : null
    },
  })
}
