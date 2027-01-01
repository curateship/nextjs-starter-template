import { ALL_TAB, type OrAll, readFilled } from "@/lib/directory/all-tab"
import { DASHBOARD_SETTINGS, type DashboardSetting } from "@/lib/directory/setting-names"
import { DASHBOARD_ROWS_PER_PAGE_OPTIONS } from "@/lib/custom-shell"
import { readListingViewRange, type ListingViewRange } from "@/lib/directory/listing-sort"
import { readOpenSearch } from "@/lib/hooks/use-open-from-link"
import { readDirection, readOneOf, readPage, readSearchText } from "@/lib/nav/list-search"
import { SERIES_SORT_COLUMNS, type SeriesSortColumn } from "@/lib/posts/post-series"
import { POST_SORT_COLUMNS, type PostSortColumn } from "@/lib/posts/post-sort"
import { POST_TABS, type PostTab } from "@/lib/posts/post-stages"
import { POST_SHOWS, type PostShow } from "@/lib/posts/post-upkeep"

/**
 * What the Posts dashboard's address holds (task posts/01, Part 1), so a
 * reload, Back or a pasted link opens the same row, the same tab and filters,
 * and the same open record. Posts is the row with no `section`, so
 * `/admin/posts` alone lands on it, and an old `?open=<id>` link still opens
 * that post.
 */

export const POSTS_SECTIONS = ["overview", "posts", "series", "kinds", "templates", "fields"] as const
export type PostsSection = (typeof POSTS_SECTIONS)[number]

/** A row the Dashboards block can hide or move: every one but Overview. */
export type PostsListSection = Exclude<PostsSection, "overview">
export const POSTS_LIST_SECTIONS: readonly PostsListSection[] = ["posts", "series", "kinds", "templates", "fields"]

export const POSTS_SECTION_LABELS: Record<PostsSection, string> = {
  overview: "Overview",
  posts: "Posts",
  series: "Series",
  kinds: "Post types",
  templates: "Post templates",
  fields: "Custom fields",
}

export type PostsSearch = {
  /** The row of the left ⋮ an address opens (`lib/directory/setting-names.ts`), then leaves it. */
  setting?: DashboardSetting<"posts">
  section?: Exclude<PostsSection, "posts">
  /** The record open on the right. */
  open?: string
  q?: string
  /** Posts: Published (the default), Needs you, Ready, Writing or Idea. */
  tab?: OrAll<Exclude<PostTab, "published">>
  /** Only the records with something filled in under this section of custom fields. */
  filled?: string
  kind?: string
  category?: string
  series?: string
  show?: PostShow
  /** The column of the row showing: Series has its own. */
  sort?: PostSortColumn | SeriesSortColumn
  direction?: "asc" | "desc"
  /** The range the Views column counts. */
  days?: Exclude<ListingViewRange, "all">
  page?: number
  size?: number
}

/** Where the dashboard was, in this browser: its row, filters and open record. */
export const POSTS_PLACE_KEY = "directory-posts-place"

/** What each row keeps between visits (`useDashboard`). */
export const POSTS_FILTERS = ["tab", "filled", "kind", "category", "show", "days", "sort", "direction", "size"] as const satisfies readonly (keyof PostsSearch)[]

const ID = /^[A-Za-z0-9-]{1,36}$/

function readId(value: unknown): string | undefined {
  return typeof value === "string" && ID.test(value) ? value : undefined
}

/** The address read safely: anything unknown falls back to the default. */
export function readPostsDashboardSearch(search: Record<string, unknown>): PostsSearch {
  const out: PostsSearch = {}
  const setting = readOneOf(search.setting, DASHBOARD_SETTINGS.posts)
  if (setting) out.setting = setting
  const section = readOneOf(search.section, POSTS_SECTIONS)
  if (section && section !== "posts") out.section = section
  const open = readId(readOpenSearch(search).open)
  if (open) out.open = open
  const q = readSearchText(search.q)
  if (q) out.q = q
  // The old list had a status filter. Its drafts start at Writing now.
  const tab = readOneOf(search.tab, [...POST_TABS, ALL_TAB]) ?? (search.status === "draft" ? "writing" : undefined)
  if (tab && tab !== "published") out.tab = tab
  const filled = readFilled(search.filled)
  if (filled) out.filled = filled
  for (const key of ["kind", "category", "series"] as const) {
    const id = readId(search[key])
    if (id) out[key] = id
  }
  const show = readOneOf(search.show, POST_SHOWS)
  if (show) out.show = show
  // Sorting by what needs somebody was the Status heading's until 1 Jan 2027. Missing has it now.
  const asked = search.sort === "status" ? "missing" : search.sort
  const sort = readOneOf(asked, section === "series" ? SERIES_SORT_COLUMNS : POST_SORT_COLUMNS)
  if (sort) out.sort = sort
  const direction = readDirection(search.direction)
  if (direction) out.direction = direction
  const days = readListingViewRange(search.days)
  if (days !== undefined && days !== "all") out.days = days
  const page = readPage(search.page)
  if (page) out.page = page
  if (readOneOf(String(search.size), DASHBOARD_ROWS_PER_PAGE_OPTIONS.map(String))) out.size = Number(search.size)
  return out
}

/** The address with an unknown row name or the old list's status filter taken out, or null when there is nothing to tidy. */
export function withoutOldPostsAddress(search: Record<string, unknown>): PostsSearch | null {
  const known = search.section === undefined || readOneOf(search.section, POSTS_SECTIONS)
  return known && search.status === undefined ? null : readPostsDashboardSearch(search)
}

export function postsSectionOf(search: PostsSearch): PostsSection {
  return search.section ?? "posts"
}

/** The address for a row picked in the Dashboards block: a fresh start in that row. */
export function postsSectionSearch(section: PostsSection, keep: Partial<PostsSearch> = {}): PostsSearch {
  return { ...(section === "posts" ? {} : { section }), ...keep }
}
