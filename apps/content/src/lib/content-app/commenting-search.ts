import { readPageSize } from "@/lib/content-app/page-size"
import { readPage, readSearchText } from "@/lib/nav/list-search"
import { LINKEDIN_COMMENT_VIEWS, LINKEDIN_VIEW_WORDS } from "@/lib/social/linkedin/options"
import { MEDIUM_COMMENT_VIEWS, MEDIUM_VIEW_WORDS } from "@/lib/social/medium/options"
import { REDDIT_VIEWS } from "@/lib/social/reddit/options"
import { COMMENTING_NETWORKS, type CommentingNetwork } from "@/lib/social/sides"
import { X_COMMENT_VIEWS, X_VIEW_WORDS } from "@/lib/social/x/options"

/**
 * Where a commenting block's list shows: the Projects dashboard, at
 * `/admin/projects?commenting=reddit` (`workspace/docs/commenting.md`).
 * Tyler, 27 Nov 2026: "take out reddit commenting and x commenting as a block
 * feature. Reddit has its own block and x commenting has its own block". Each
 * network's lists, opened from the Commenting block, show every project's posts; `project` narrows them to one
 * and `keyword` to one keyword.
 */

/** Each network's commenting lists, then Keywords, the tabs of its lists in the middle header. */
export const COMMENTING_LISTS = {
  reddit: [...REDDIT_VIEWS, "keywords"],
  x: [...X_COMMENT_VIEWS, "keywords"],
  medium: [...MEDIUM_COMMENT_VIEWS, "keywords"],
  linkedin: [...LINKEDIN_COMMENT_VIEWS, "keywords"],
} as const satisfies Record<CommentingNetwork, readonly string[]>

export type CommentingList<N extends CommentingNetwork = CommentingNetwork> = (typeof COMMENTING_LISTS)[N][number]

/** Each row's words, the same on every network (Tyler, 5 Nov 2026). */
export const COMMENTING_LIST_WORDS: { [N in CommentingNetwork]: Record<CommentingList<N>, string> } = {
  reddit: { new: "To look at", commented: "Replied", skipped: "Skipped", today: "Today", comments: "Sent", keywords: "Keywords" },
  x: { ...pick(X_VIEW_WORDS, X_COMMENT_VIEWS), keywords: "Keywords" },
  medium: { ...pick(MEDIUM_VIEW_WORDS, MEDIUM_COMMENT_VIEWS), keywords: "Keywords" },
  linkedin: { ...pick(LINKEDIN_VIEW_WORDS, LINKEDIN_COMMENT_VIEWS), keywords: "Keywords" },
}

function pick<K extends string>(words: Record<string, string>, keys: readonly K[]): Record<K, string> {
  return Object.fromEntries(keys.map((key) => [key, words[key]])) as Record<K, string>
}

/** A window the Commenting block's ⋮ opens over the list. */
export const COMMENTING_WINDOWS = ["jobs", "ideas", "threads"] as const
export type CommentingWindow = (typeof COMMENTING_WINDOWS)[number]

export type CommentingSearch = {
  commenting: CommentingNetwork
  /** The list showing; none is the first, To look at. */
  view?: string
  /** One project's posts; none is every project's. */
  project?: string
  /** One keyword's posts; none is every keyword's. */
  keyword?: string
  /** The post, sent comment or keyword open on the right. */
  open?: string
  /** Sent's Failed list, and Today's replies in place of its posts. */
  list?: "failed" | "replies"
  /** The words in the list's search box. */
  q?: string
  page?: number
  size?: number
  /** A failed comment whose words go back in its box (the job's id). */
  retry?: string
  /** Sent's comments from one Reddit account (Features task Part 5); none is every account's. */
  sender?: string
  window?: CommentingWindow
}

const ID = /^[A-Za-z0-9-]{1,40}$/

function id(value: unknown): string | undefined {
  return typeof value === "string" && ID.test(value) ? value : undefined
}

/** The address read safely, or null when it names no commenting block. */
export function readCommentingSearch(search: Record<string, unknown>): CommentingSearch | null {
  const network = COMMENTING_NETWORKS.find((each) => each === search.commenting)
  if (!network) return null
  const out: CommentingSearch = { commenting: network }
  const lists: readonly string[] = COMMENTING_LISTS[network]
  if (typeof search.view === "string" && lists.includes(search.view) && search.view !== lists[0]) out.view = search.view
  for (const key of ["project", "keyword", "open", "retry", "sender"] as const) {
    const value = id(search[key])
    if (value) out[key] = value
  }
  // A sent comment's notices named it with `replies` or `comment` until 1 Jan 2027, when it became the open record.
  const comment = id(search.replies) ?? id(search.comment)
  if (!out.open && comment) out.open = comment
  if (search.list === "failed" || search.list === "replies") out.list = search.list
  const q = readSearchText(search.q)
  if (q) out.q = q
  const page = readPage(search.page)
  if (page) out.page = page
  const size = readPageSize(search.size)
  if (size) out.size = size
  const window = (COMMENTING_WINDOWS as readonly unknown[]).includes(search.window) ? (search.window as CommentingWindow) : undefined
  if (window) out.window = window
  return out
}

/** The list showing, the first when the address names none. */
export function commentingListOf<N extends CommentingNetwork>(search: CommentingSearch & { commenting: N }): CommentingList<N> {
  const lists = COMMENTING_LISTS[search.commenting] as readonly CommentingList<N>[]
  return lists.find((list) => list === search.view) ?? lists[0]
}

/**
 * The address of a block's row: its list, starting on `project` when it was
 * pressed on a project's page (Part 25), every project's otherwise.
 */
export function commentingAddress(network: CommentingNetwork, list: string, extra: Partial<CommentingSearch> = {}): CommentingSearch {
  const first = COMMENTING_LISTS[network][0]
  return { commenting: network, ...(list === first ? {} : { view: list }), ...extra }
}

/** The block row showing, for the left page to mark. */
export function commentingShowing(search: Partial<CommentingSearch>): { network: CommentingNetwork; list: string } | null {
  return search.commenting ? { network: search.commenting, list: commentingListOf({ ...search, commenting: search.commenting }) } : null
}
