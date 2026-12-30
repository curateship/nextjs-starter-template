import { type TrackerStatus, readTrackerStatus } from "@/lib/city-tracker/tracker-fields"
import { formatDirectoryFieldFilters, readDirectoryFieldFilters } from "@/lib/directory/field-filters"
import { slugProblem } from "@/lib/directory/slugs"
import { readOneOf, readPage, readSearchText } from "@/lib/nav/list-search"

/**
 * The City tracker page's address, read the same way by the routes, the
 * endpoint and every link (task city-tracker/01, Parts 33 to 36). The bare
 * address shows the groups. A search, a filter or an order turns them into one
 * list, and all of it lives here, so a narrowed page can be sent to somebody:
 * `?status=soon&area=leslieville&sort=soonest`.
 */

export const TRACKER_PAGE_SIZE = 24
/** How many places a group shows before "See all 31". */
export const TRACKER_GROUP_SIZE = 4

export const TRACKER_PUBLIC_SORTS = ["latest", "soonest", "name", "views"] as const
export type TrackerPublicSort = (typeof TRACKER_PUBLIC_SORTS)[number]

export const TRACKER_PUBLIC_SORT_LABELS: Record<TrackerPublicSort, string> = {
  latest: "Latest change",
  soonest: "Opening soonest",
  name: "Name",
  views: "Most viewed",
}

/** The headings of the page's groups. A place in its last weeks is in the last one (Part 20). */
export const TRACKER_GROUP_LABELS: Record<TrackerStatus, string> = {
  soon: "Opening soon",
  open: "Open",
  building: "Under construction",
  closed: "Closing and closed",
}

/** Each status has a page of its own (Part 39). */
export const TRACKER_STATUS_PAGES: Record<TrackerStatus, { slug: string; title: string }> = {
  soon: { slug: "opening-soon", title: "Opening soon" },
  open: { slug: "just-opened", title: "Just opened" },
  building: { slug: "under-construction", title: "Under construction" },
  closed: { slug: "recently-closed", title: "Recently closed" },
}

export function statusOfPage(slug: string): TrackerStatus | null {
  const found = Object.entries(TRACKER_STATUS_PAGES).find(([, page]) => page.slug === slug)
  return found ? readTrackerStatus(found[0]) : null
}

export type TrackerPageSearch = {
  q?: string
  status?: TrackerStatus
  /** Being built today, which leaves out Planned and Approved. The number under the heading links here with it. */
  built?: true
  /** One of the site's kinds, by its address part. Never on a kind's own page. */
  kind?: string
  /** One of the site's neighbourhoods, by its address part. */
  area?: string
  /** Any other category, by its address part. A category's page links here with one (Part 48). */
  category?: string
  /** The ticked fields this site invented, as the directory writes them. */
  filter?: string
  sort?: TrackerPublicSort
  page?: number
}

const readSlug = (value: unknown): string | undefined =>
  typeof value === "string" && value.length <= 160 && !slugProblem(value) ? value : undefined

/** Anything unexpected is dropped, so a mistyped address shows everything. */
export function readTrackerPageSearch(search: Record<string, unknown>): TrackerPageSearch {
  const read: TrackerPageSearch = {
    q: readSearchText(search.q),
    status: readTrackerStatus(search.status) ?? undefined,
    built: search.built === true || search.built === "true" ? true : undefined,
    kind: readSlug(search.kind),
    area: readSlug(search.area),
    category: readSlug(search.category),
    filter: formatDirectoryFieldFilters(readDirectoryFieldFilters(search.filter)),
    sort: readOneOf(search.sort, TRACKER_PUBLIC_SORTS),
    page: readPage(search.page),
  }
  return Object.fromEntries(Object.entries(read).filter(([, value]) => value !== undefined && value !== ""))
}

/** How many choices of the panel are on, for the number beside "Filters". */
export function trackerFilterCount(search: TrackerPageSearch): number {
  return [search.status, search.kind, search.area].filter(Boolean).length + readDirectoryFieldFilters(search.filter).length
}

/** Whether fewer places than all of them may show. */
export function trackerIsNarrowed(search: TrackerPageSearch): boolean {
  return Boolean(trackerFilterCount(search) || search.q || search.built || search.category)
}

/** Whether the page shows its groups: nothing searched, filtered or ordered. */
export function trackerShowsGroups(search: TrackerPageSearch): boolean {
  return !trackerIsNarrowed(search) && !search.sort && (search.page ?? 1) === 1
}

/** The address with every choice of the panel taken off. The words and the order stay. */
export function withoutTrackerFilters(search: TrackerPageSearch): TrackerPageSearch {
  return { ...search, page: undefined, status: undefined, kind: undefined, area: undefined, filter: undefined }
}

const ORDER = ["q", "status", "built", "kind", "area", "category", "filter", "sort", "page"] as const satisfies readonly (keyof TrackerPageSearch)[]

/** "/city-tracker?status=soon&page=2", keys in one fixed order. `path` is a status's or a kind's own page. */
export function trackerListHref(search: TrackerPageSearch, path = "/city-tracker"): string {
  const params = new URLSearchParams()
  for (const key of ORDER) {
    const value = search[key]
    if (value === undefined || value === "" || (key === "page" && Number(value) <= 1)) continue
    params.set(key, String(value))
  }
  const query = params.toString()
  return query ? `${path}?${query}` : path
}
