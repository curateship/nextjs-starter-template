import { wallClockAt } from "@/lib/events/event-time"
import type { PublicListingCard } from "@/server/directory/public"
import { siteTimeZone } from "@/server/directory/settings"
import { dealHeadlinesFor, dealsAccessFor } from "@/server/promotions/public"

/**
 * The Deal tag on a listing card, for every public page that draws them: the
 * Directory page, a category, a guide and a festival's "Places taking part".
 */

/**
 * The site's wall clock when this visitor may see the Deals page, or null when
 * they may not, so nothing about deals is read for somebody the page is
 * closed to.
 */
export async function dealsClockFor(
  siteId: string,
  isSignedIn: () => Promise<boolean>
): Promise<string | null> {
  const access = await dealsAccessFor(siteId, isSignedIn)
  if (!access) return null
  return wallClockAt(await siteTimeZone(siteId), new Date())
}

/**
 * The cards with their Deal tags, read after the page's cache in one query
 * for the whole page, never one per card. Unchanged when `now` is null, which
 * is how a visitor the Deals page is closed to sees no tags at all.
 *
 * Generic over the card, because a map pin is a card with two numbers on it
 * and it needs the same tag to draw its deal marker.
 */
export async function withDealTags<Card extends PublicListingCard>(
  siteId: string,
  listings: Card[],
  now: string | null
): Promise<Card[]> {
  if (!now || listings.length === 0) return listings
  const headlines = await dealHeadlinesFor(
    siteId,
    listings.map((listing) => listing.id),
    now
  )
  return listings.map((listing) => {
    const dealHeadline = headlines.get(listing.id)
    return dealHeadline ? { ...listing, dealHeadline } : listing
  })
}
