import type { ListingHours } from "@/lib/directory/listing-details"
import type { ListingStatus } from "@/lib/directory/listing-status"
import type { WrittenPageNode } from "@/lib/pages/written-page-body"

/**
 * What a published listing can be missing, for the Needs work row of the
 * Listings dashboard (Tyler's pick, 24 Nov 2026: "Needs work list"). The
 * server finds the listings with SQL that says the same four things, and a
 * test holds the two together.
 *
 * - **Photo:** no featured photo.
 * - **Hours:** no day with both an opening and a closing time.
 * - **Write-up:** the long text on the listing's page has no words in it.
 * - **Category:** filed under no category.
 */
export const NEEDS_WORK_GAPS = ["photo", "hours", "writeUp", "category"] as const

export type NeedsWorkGap = (typeof NEEDS_WORK_GAPS)[number]

/** The chip on a row: what is missing. */
export const NEEDS_WORK_GAP_LABELS: Record<NeedsWorkGap, string> = {
  photo: "No photo",
  hours: "No opening hours",
  writeUp: "No write-up",
  category: "No category",
}

/** The Filter's choices: what the row is narrowed to. */
export const NEEDS_WORK_FILTER_LABELS: Record<NeedsWorkGap, string> = {
  photo: "A photo",
  hours: "Opening hours",
  writeUp: "A write-up",
  category: "A category",
}

/** True when any node of the write-up is text. The editor only writes one that holds letters. */
export function hasWords(node: { type?: string; content?: readonly unknown[] }): boolean {
  if (node.type === "text") return true
  return (node.content ?? []).some((child) => typeof child === "object" && child !== null && hasWords(child))
}

/**
 * What this listing is missing, by the same rule as the row's SQL
 * (`server/directory/needs-work.ts`), so the open listing's amber lines and
 * the Needs work row never disagree. `needs-work.test.ts` holds the two
 * together. A draft or closed listing misses nothing.
 */
export function listingGaps(listing: {
  status: ListingStatus
  featuredImage: string
  hours: ListingHours
  body: WrittenPageNode
  categories: number
}): NeedsWorkGap[] {
  if (listing.status !== "published") return []
  const missing: Record<NeedsWorkGap, boolean> = {
    photo: hasNoPhoto(listing),
    hours: hasNoHours(listing),
    writeUp: !hasWords(listing.body),
    category: listing.categories === 0,
  }
  return NEEDS_WORK_GAPS.filter((gap) => missing[gap])
}

/**
 * The two gaps a listing's owner can fill from My listings are the photo and
 * the opening hours: their change form has a box for each, and none for the
 * write-up or the categories (Tyler, 24 Nov 2026: "Only gaps they can fix").
 */
export function hasNoPhoto(listing: { featuredImage: string }): boolean {
  return !listing.featuredImage.trim()
}

/** No day with both an opening and a closing time. */
export function hasNoHours(listing: { hours: ListingHours }): boolean {
  return !Object.values(listing.hours).some((day) => day?.open && day.close)
}
