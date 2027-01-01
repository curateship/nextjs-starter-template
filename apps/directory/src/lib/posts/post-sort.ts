import type { PostStage } from "@/lib/posts/post-stages"

/**
 * The Posts screen's list state, named once so the route's address reader, the
 * endpoint and the table headers agree on what may appear in the address.
 * The Views ranges are the listings ones, because a post's views come from the
 * same daily counts.
 */

export const POST_SORT_COLUMNS = [
  "title",
  "missing",
  "kind",
  "published",
  "views",
  "updated",
] as const

export type PostSortColumn = (typeof POST_SORT_COLUMNS)[number]

/** Words read A to Z, and Missing starts with what needs somebody; dates and counts start with the biggest first. */
export function postSortDirection(column: PostSortColumn): "asc" | "desc" {
  return column === "published" || column === "updated" || column === "views"
    ? "desc"
    : "asc"
}

/** The order a tab opens in: the newest published first, and drafts by the last one worked on. */
export function postDefaultSort(stage: PostStage): PostSortColumn {
  return stage === "published" ? "published" : "updated"
}

/** The Posts page's own two orders. Newest is the one it opens on. */
export const PUBLIC_POST_SORTS = ["newest", "most-read"] as const
export type PublicPostSort = (typeof PUBLIC_POST_SORTS)[number]
export const PUBLIC_POST_SORT_LABELS: Record<PublicPostSort, string> = { newest: "Newest", "most-read": "Most read" }

/** How many posts one page of the public /posts list shows. */
export const POSTS_PAGE_SIZE = 12

/** How many of a category's newest posts its page shows under its listings. */
export const CATEGORY_POST_LIMIT = 6

/** How many of them it shows when the site puts posts above the listings. */
export const POSTS_ABOVE_PLACES = 3

/**
 * How many posts "More to read" offers at the foot of a post. The block is
 * this many or nothing, so it is never half empty.
 */
export const MORE_TO_READ_COUNT = 3

/** "Most read" beside a post: up to five, and no card with fewer than three. */
export const MOST_READ_MAX = 5
export const MOST_READ_MIN = 3

/** How many posts the search box suggests. */
export const POST_SUGGESTION_LIMIT = 3
