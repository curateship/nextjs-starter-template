import type { PersonRole } from "@/lib/directory-people/person-fields"

/** Featured people as the People dashboard shows them (task people/01, Part 55). Browser-safe. */

/** Spots running now, or ended ones too. */
export const FEATURED_PEOPLE_FILTERS = ["running", "all"] as const
export type FeaturedPeopleFilter = (typeof FEATURED_PEOPLE_FILTERS)[number]

/** One featured person: by an admin for free, or by a spot they paid for. */
export type FeaturedPersonRow = {
  /** The spot's own id for a paid one, the person's for the admin's switch. */
  id: string
  kind: "admin" | "paid"
  personId: string
  name: string
  photo: string
  role: Pick<PersonRole, "name" | "color"> | null
  /** The plan they paid for. Null for the admin's switch, and for a plan since deleted. */
  plan: string | null
  endsAt: Date | null
  running: boolean
  /** For a paid spot that no longer runs: why, and when if a moment is known. */
  endedWords: string
  endedAt: Date | null
  amount: number | null
  currency: string | null
  buyerEmail: string | null
}

export type PersonFeaturedState = {
  /** The admin's free switch. */
  on: boolean
  /** A spot they paid for that runs now. */
  paid: { endsAt: Date; plan: string | null } | null
}

export function featuredPersonPlanText(row: Pick<FeaturedPersonRow, "kind" | "plan">): string {
  return row.kind === "admin" ? "Free, from an admin" : (row.plan ?? "A plan since deleted")
}
