import type { ListingTypeColor } from "@/lib/directory/listing-types"

/**
 * A kind of post, such as News or Interview (task posts/01, Part 5), with how
 * many posts have it, whatever their stage. Each site keeps its own on the
 * Kinds row of the Posts dashboard. The colours are the listing types' nine.
 */
export type PostKind = {
  id: string
  name: string
  /** The address of its page, after /posts/kind/. */
  slug: string
  color: ListingTypeColor
  postCount: number
  /** The ones readers see. Its page is up while there is at least one. */
  publishedCount: number
}
