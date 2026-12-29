import type { ListingTypeColor } from "@/lib/directory/listing-types"
import { mediaImageSrcSet } from "@/lib/media/image-sizes"

/**
 * One post as a card in a list readers see: the Posts page, a kind's, a
 * series', a category's, More to read, and a home page row. Browser-safe, so
 * the server and every list agree on one shape.
 */
export type PostCard = {
  id: string
  /** Its short title for cards, or its full one. */
  title: string
  slug: string
  /** Its summary, or its first sentence when it has none. */
  summary: string
  /** Its cover, its YouTube video's still, or its first category's photo. Empty for the plain card. */
  coverImage: string
  /** The spot a crop keeps in view, in percent. */
  coverFocus: { x: number; y: number }
  publishedAt: Date
  /**
   * "Sep 17, 2026": the day it went out by the site's own clock. Written on
   * the server so the server and the browser print the same words, and so a
   * post put out on a Toronto evening is not dated the next day.
   */
  publishedOn: string
  /** Whole minutes, never below one. Counted when the post was last saved. */
  readMinutes: number
  kind: { name: string; slug: string; color: ListingTypeColor } | null
  /** The category the card names when the post has no kind: its primary one, or the first by name. */
  category: { name: string; slug: string } | null
  /** One tag at a time. New wins over Updated. */
  tag: PostTag | null
}

export type PostTag = "new" | "updated"
export const POST_TAG_LABELS: Record<PostTag, string> = { new: "New", updated: "Updated" }

/** How long a card says New after a post goes out, and Updated after an Update. */
export const POST_TAG_DAYS = 7

/** What the card's label says (Tyler, 29 Dec 2026: "Kind, or category if none"). */
export function postCardLabel(post: Pick<PostCard, "kind" | "category">): string | null {
  return post.kind?.name ?? post.category?.name ?? null
}

/** `object-position` for a cropped cover. The middle needs no style, so covers look as they did. */
export function coverFocusStyle(focus: { x: number; y: number }): { objectPosition: string } | undefined {
  return focus.x === 50 && focus.y === 50 ? undefined : { objectPosition: `${focus.x}% ${focus.y}%` }
}

/** Smaller copies of a stored cover. A video's own still is on YouTube, and the app cuts no copies of that. */
export function coverSrcSet(url: string): string | undefined {
  return url.startsWith("https://i.ytimg.com/") ? undefined : mediaImageSrcSet(url)
}
