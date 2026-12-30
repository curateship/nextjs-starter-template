import { formatDirectoryFieldFilters, readDirectoryFieldFilters } from "@/lib/directory/field-filters"
import { formatDirectoryNearPoint, parseDirectoryNearPoint } from "@/lib/directory/public-search"
import { slugProblem } from "@/lib/directory/slugs"
import { readOneOf, readPage, readSearchText } from "@/lib/nav/list-search"

/**
 * The People page's address, read the same way by the route, the endpoint and
 * every link (task people/01, Parts 24 to 28). The bare address shows the
 * groups, a heading per role. A search, a filter, a place or an order turns
 * them into one list, and all of it lives here, so a narrowed page can be sent
 * to somebody: `?role=dentists&area=riverside&sort=newest`.
 */

export const PEOPLE_PAGE_SIZE = 24
/** How many people a group shows before "See all 24 dentists". */
export const PEOPLE_GROUP_SIZE = 4
/** The most people one map draws, the directory's own number. */
export const PEOPLE_MAP_LIMIT = 100

export const PEOPLE_PUBLIC_SORTS = ["name", "newest", "views", "nearest"] as const
export type PeoplePublicSort = (typeof PEOPLE_PUBLIC_SORTS)[number]

export const PEOPLE_PUBLIC_SORT_LABELS: Record<PeoplePublicSort, string> = {
  name: "Name",
  newest: "Newest",
  views: "Most viewed",
  nearest: "Nearest",
}

export type PeoplePageSearch = {
  q?: string
  /** One of the site's roles, by its address part. Never on a role's own page, which is the role. */
  role?: string
  /** One of the site's neighbourhoods, by its address part. */
  area?: string
  /** Any category of listings, by its address part. A category's page links here with one (Part 38). */
  category?: string
  /** One listing, by its address part: everybody there. Its People box links here with it (Part 8). */
  at?: string
  /** The ticked fields this site invented, as the directory writes them. */
  filter?: string
  /** The point distances are measured from, rounded to about 110 metres. */
  near?: string
  /** The place's name as the place search wrote it, or "your location". */
  place?: string
  sort?: PeoplePublicSort
  view?: "map"
  page?: number
}

const MAX_PLACE_LENGTH = 120

function readSlug(value: unknown): string | undefined {
  return typeof value === "string" && value.length <= 160 && !slugProblem(value) ? value : undefined
}

/** Anything unexpected is dropped, so a mistyped address shows everybody. */
export function readPeoplePageSearch(search: Record<string, unknown>): PeoplePageSearch {
  const near = parseDirectoryNearPoint(search.near)
  const place = typeof search.place === "string" ? search.place.trim().slice(0, MAX_PLACE_LENGTH) : ""
  const sort = readOneOf(search.sort, PEOPLE_PUBLIC_SORTS)
  const read: PeoplePageSearch = {
    q: readSearchText(search.q),
    role: readSlug(search.role),
    area: readSlug(search.area),
    category: readSlug(search.category),
    at: readSlug(search.at),
    filter: formatDirectoryFieldFilters(readDirectoryFieldFilters(search.filter)),
    near: near ? formatDirectoryNearPoint(near) : undefined,
    place: near && place ? place : undefined,
    // With a place picked the list starts at Nearest, and without one Nearest means nothing.
    sort: sort === "nearest" ? undefined : sort,
    view: search.view === "map" ? "map" : undefined,
    page: readPage(search.page),
  }
  return Object.fromEntries(Object.entries(read).filter(([, value]) => value !== undefined && value !== ""))
}

/** The order the list is in, or null while the page shows its groups. */
export function peopleSortOf(search: PeoplePageSearch): PeoplePublicSort | null {
  return search.sort ?? (search.near ? "nearest" : null)
}

/** How many choices of the panel are on, for the number beside "Filters". */
export function peopleFilterCount(search: PeoplePageSearch): number {
  return (search.role ? 1 : 0) + (search.area ? 1 : 0) + readDirectoryFieldFilters(search.filter).length
}

/** Whether fewer people than everybody may show, for the words an empty page says. */
export function peopleAreNarrowed(search: PeoplePageSearch): boolean {
  return Boolean(peopleFilterCount(search) || search.q || search.category || search.at)
}

/** Whether the page shows its groups: nothing searched, filtered or ordered, and no map. */
export function peopleShowGroups(search: PeoplePageSearch): boolean {
  return !peopleAreNarrowed(search) && peopleSortOf(search) === null && search.view !== "map" && (search.page ?? 1) === 1
}

/** The address with every choice of the panel taken off. The words, the place and the order stay. */
export function withoutPeopleFilters(search: PeoplePageSearch): PeoplePageSearch {
  return { ...search, page: undefined, role: undefined, area: undefined, filter: undefined }
}

const ORDER = ["q", "role", "area", "category", "at", "filter", "near", "place", "sort", "view", "page"] as const satisfies readonly (keyof PeoplePageSearch)[]

/** "/people?role=dentists&page=2", keys in one fixed order. `path` is a role's own page on Part 28's pages. */
export function peopleListHref(search: PeoplePageSearch, path = "/people"): string {
  const params = new URLSearchParams()
  for (const key of ORDER) {
    const value = search[key]
    if (value === undefined || value === "" || (key === "page" && Number(value) <= 1)) continue
    params.set(key, String(value))
  }
  const query = params.toString()
  return query ? `${path}?${query}` : path
}
