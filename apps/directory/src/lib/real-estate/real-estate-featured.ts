import type { Deal } from "@/lib/real-estate/real-estate-fields"

/**
 * Featured properties as the Real estate dashboard shows them (task
 * real-estate/01, Parts 42 and 43). The types live here because a
 * browser-side file may not import `@/server/*`, not even for a type.
 */

/** The Featured properties row's filter: spots running now, or ended ones too. */
export const FEATURED_PROPERTY_FILTERS = ["running", "all"] as const
export type FeaturedPropertyFilter = (typeof FEATURED_PROPERTY_FILTERS)[number]

/** One featured property: featured by an admin for free, or a spot its agent paid for. */
export type FeaturedPropertyRow = {
  /** The spot's own id for a paid one, the property's for the admin's switch. */
  id: string
  kind: "admin" | "paid"
  propertyId: string
  title: string
  deal: Deal
  /** The plan an agent paid for, by its name. Null for the admin's switch, and for a plan since deleted. */
  plan: string | null
  /** When a paid spot ends. An admin's runs as long as the switch is on and the property is up. */
  endsAt: Date | null
  /** When the property's own days run out, which ends either kind of spot. */
  propertyEndsAt: Date | null
  /** The neighbourhood whose page a paid spot leads, or null for the whole Real estate page. */
  neighbourhood: string | null
  running: boolean
  /** Whether the property itself is still up, which says where a click on it opens. */
  propertyUp: boolean
  /** For a paid spot that no longer runs: why, in the admin's words, and when if a moment is known. */
  endedWords: string
  endedAt: Date | null
  amount: number | null
  currency: string | null
  buyerEmail: string | null
}

/** The open property's Featured line. */
export type PropertyFeaturedState = {
  /** The admin's free switch. */
  on: boolean
  /** A spot its agent paid for that runs now. */
  paid: { endsAt: Date; neighbourhood: string | null; plan: string | null } | null
}

/** A row's Plan column: the plan's name, or that an admin gave the spot away. */
export function featuredPlanText(row: Pick<FeaturedPropertyRow, "kind" | "plan">): string {
  return row.kind === "admin" ? "Free, from an admin" : (row.plan ?? "A plan since deleted")
}

/** Where a spot puts its property first, in the admin's words. */
export function featuredWhereText(neighbourhood: string | null): string {
  return neighbourhood ? `First on ${neighbourhood}'s page` : "First on its tab of the Real estate page"
}
