import { listingShareImageVersion, renderListingShareImage } from "@/lib/directory/listing-share-image"
import { realEstateShareImagePath } from "@/lib/real-estate/real-estate-share-image"
import type { enforceRateLimit } from "@/server/auth/rate-limit"
import { readPageVisibility } from "@/server/content/pages"
import type { CustomShellDb } from "@/server/db"
import type { VisitorSite } from "@/server/directory/public"
import { publicShareImageResponse, type DrawShareImage } from "@/server/directory/share-image"
import { readPublicRealEstate } from "@/server/real-estate/public"

/**
 * The drawn share card for a property with no photo, at
 * /real-estate/share-image/<address> (task real-estate/01, Part 20).
 *
 * It is drawn from what the property's own page shows a visitor, so it can
 * never say more than the page does: an ended property's card has no price,
 * and one with a hidden address has no street number.
 *
 * Drawn only while the Real estate page is open to everyone, like the feed
 * and the sitemap: a card is fetched by a link preview that is never signed
 * in.
 */
async function drawRealEstate(site: VisitorSite, slug: string, database: CustomShellDb, draw: DrawShareImage) {
  if ((await readPageVisibility(site.id, "/real-estate", database)) !== "everyone") return null
  const page = await readPublicRealEstate(site, slug, database)
  if (!page) return null
  const input = {
    title: page.property.title,
    kicker: page.shareLine,
    siteName: site.name,
    accentColor: site.accentColor ?? "",
    updatedAt: page.updatedAt,
  }
  return { svg: draw(input), version: listingShareImageVersion(input) }
}

/** The route's testable work, kept separate from request-host lookup. */
export function realEstateShareImageResponse(input: {
  request: Request
  site: VisitorSite | null
  slug: string
  requestAddress: string
  database?: CustomShellDb
  limit?: typeof enforceRateLimit
  draw?: DrawShareImage
}): Promise<Response> {
  return publicShareImageResponse({
    ...input,
    kind: "property",
    path: realEstateShareImagePath,
    read: (site, slug, database) => drawRealEstate(site, slug, database, input.draw ?? renderListingShareImage),
  })
}
