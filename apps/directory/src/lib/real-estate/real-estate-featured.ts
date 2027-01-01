import type { FeaturedSpot } from "@/lib/directory/featured-spots"
import type { Deal } from "@/lib/real-estate/real-estate-fields"

/**
 * Featured properties as the Real estate dashboard shows them (task
 * real-estate/01, Parts 42 and 43). The types live here because a
 * browser-side file may not import `@/server/*`, not even for a type.
 */

/** One featured property: featured by an admin for free, or a spot its agent paid for. */
export type FeaturedPropertyRow = FeaturedSpot & {
  propertyId: string
  deal: Deal
  /** When the property's own days run out, which ends either kind of spot. */
  propertyEndsAt: Date | null
  /** The neighbourhood whose page a paid spot leads, or null for the whole Real estate page. */
  neighbourhood: string | null
  /** Whether the property itself is still up, which says where a click on it opens. */
  propertyUp: boolean
}

/** The open property's Featured line. */
export type PropertyFeaturedState = {
  /** The admin's free switch. */
  on: boolean
  /** A spot its agent paid for that runs now. */
  paid: { endsAt: Date; neighbourhood: string | null; plan: string | null } | null
}

/** Where a spot puts its property first, in the admin's words. */
export function featuredWhereText(neighbourhood: string | null): string {
  return neighbourhood ? `First on ${neighbourhood}'s page` : "First on its tab of the Real estate page"
}

/** A spot's own end, or its property's for the admin's switch, which has none. */
export const propertySpotEnds = (row: Pick<FeaturedPropertyRow, "endsAt" | "propertyEndsAt">) => row.endsAt ?? row.propertyEndsAt
