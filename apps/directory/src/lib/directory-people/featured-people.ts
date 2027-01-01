import type { FeaturedSpot } from "@/lib/directory/featured-spots"
import type { PersonRole } from "@/lib/directory-people/person-fields"

/** Featured people as the People dashboard shows them (task people/01, Part 55). Browser-safe. */

/** One featured person: by an admin for free, or by a spot they paid for. */
export type FeaturedPersonRow = FeaturedSpot & {
  personId: string
  role: Pick<PersonRole, "name" | "color"> | null
}

export type PersonFeaturedState = {
  /** The admin's free switch. */
  on: boolean
  /** A spot they paid for that runs now. */
  paid: { endsAt: Date; plan: string | null } | null
}
