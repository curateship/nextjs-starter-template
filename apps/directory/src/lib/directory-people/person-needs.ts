import type { ListingTypeColor } from "@/lib/directory/listing-types"
import type { PhotoFocus } from "@/lib/directory-people/person-fields"

/** What waits for an admin on the Needs you tab (task people/01, Part 1). Browser-safe. */

export const PERSON_NEED_KINDS = ["takeDown", "claim", "suggestion", "change"] as const
export type PersonNeedKind = (typeof PERSON_NEED_KINDS)[number]

export type PersonNeed = {
  kind: PersonNeedKind
  /** What `?open=` holds: the person for a take-down, and the claim, suggestion or change itself for the rest. */
  id: string
  name: string
  /** Their photo, or what their initials are drawn from. */
  face: { firstName: string; lastName: string; photo: string; photoFocus: PhotoFocus; color: ListingTypeColor | null }
  /** The line under the name: why it is here. */
  why: string
  waitingSince: Date
}

/** Take-downs first, then whoever has waited longest. */
export function byUrgency(a: PersonNeed, b: PersonNeed): number {
  const first = Number(b.kind === "takeDown") - Number(a.kind === "takeDown")
  return first || a.waitingSince.getTime() - b.waitingSince.getTime() || a.id.localeCompare(b.id)
}
