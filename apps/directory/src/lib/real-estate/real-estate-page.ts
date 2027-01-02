import { readDirectoryFieldFilters } from "@/lib/directory/field-filters"
import {
  DEFAULT_DIRECTORY_NEAR_RADIUS_KM,
  formatDirectoryNearPoint,
  parseDirectoryNearPoint,
  readDirectoryNearRadius,
} from "@/lib/directory/public-search"
import { slugProblem } from "@/lib/directory/slugs"
import { isValidDateString } from "@/lib/events/calendar-grid"
import { readOneOf, readPage, readSearchText } from "@/lib/nav/list-search"
import { DEALS, PRICE_MAX_CENTS, type Deal } from "@/lib/real-estate/real-estate-fields"

/**
 * The Real estate page's address, read the same way by the route, the
 * endpoint and every link (task real-estate/01, Parts 15 to 18). For sale is
 * the tab it opens on (Tyler, 22 Dec 2026: "Two tabs, For sale first"), so
 * only For rent is written into the address.
 *
 * Every filter lives here, so a narrowed page survives a reload and can be
 * sent to somebody: `?tab=rent&max=2500&beds=2&pets=yes&sort=price_low`.
 */

export const REAL_ESTATE_PAGE_SIZE = 24

/** The most markers one map draws, the directory's own number. */
export const REAL_ESTATE_MAP_LIMIT = 100

/** How a visitor may order the list. The first is where the page starts (Part 16). */
export const REAL_ESTATE_PUBLIC_SORTS = ["newest", "price_low", "price_high", "distance"] as const
export type RealEstatePublicSort = (typeof REAL_ESTATE_PUBLIC_SORTS)[number]

export const REAL_ESTATE_PUBLIC_SORT_LABELS: Record<RealEstatePublicSort, string> = {
  newest: "Newest",
  price_low: "Price, low to high",
  price_high: "Price, high to low",
  distance: "Nearest",
}

/** The bedroom chips: a studio, or at least this many. */
export const BEDS_FILTERS = [0, 1, 2, 3, 4] as const
/** The bathroom chips: at least this many. */
export const BATHS_FILTERS = [1, 2, 3] as const

export const bedsFilterLabel = (beds: number) => (beds === 0 ? "Studio" : `${beds}+`)

export type RealEstatePageSearch = {
  tab?: "rent"
  page?: number
  /** The words typed in the search box: a street, a neighbourhood or part of a title. */
  q?: string
  /** The price or the monthly rent, in dollars. Dropped when the tab changes. */
  min?: number
  max?: number
  /** 0 is a studio and nothing else. 1 to 4 mean at least that many. */
  beds?: number
  /** At least this many bathrooms. */
  baths?: number
  /** One of the site's kinds of property, by its id. */
  kind?: string
  /** One of the site's neighbourhoods, by its address part. */
  area?: string
  /** The point distances are measured from, rounded to about 110 metres. */
  near?: string
  radius?: number
  /** The place's name as the place search wrote it, or "your location". */
  place?: string
  /** For rent only: free on or before this day. */
  free?: string
  /** For rent only. */
  furnished?: "yes"
  pets?: "yes"
  /** The ticked fields this site invented, as the directory writes them. */
  filter?: string
  /** Only properties with an open house this weekend (Part 35). On both tabs. */
  open?: "weekend"
  sort?: RealEstatePublicSort
  /** The cards, or the same properties as price markers on a map. */
  view?: "map"
  /** One listing's address part: the properties that listing posted. */
  by?: string
}

/** The filters that mean something on one tab only, which changing tab drops. */
const TAB_ONLY_KEYS = ["min", "max", "free", "furnished", "pets"] as const satisfies readonly (keyof RealEstatePageSearch)[]

const MAX_PLACE_LENGTH = 120
export const MAX_DOLLARS = PRICE_MAX_CENTS / 100

function readDollars(value: unknown): number | undefined {
  const amount = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN
  return Number.isInteger(amount) && amount > 0 && amount <= MAX_DOLLARS ? amount : undefined
}

/**
 * A price as somebody types it into the filter, in whole dollars: "2,400",
 * "$2400.50", "900k" and "1.2m" all work. Null for words that are not a price.
 */
export function readTypedDollars(typed: string): number | null {
  const [, amount, short] = /^(\d+(?:\.\d*)?|\.\d+)([km]?)$/i.exec(typed.replace(/[$,\s]/g, "")) ?? []
  if (!amount) return null
  const times = { "": 1, k: 1_000, m: 1_000_000 }[short!.toLowerCase()]!
  // Cents are dropped. "1.15m" is rounded, because it is not quite 1,150,000 in a computer's sums.
  const dollars = times === 1 ? Math.trunc(Number(amount)) : Math.round(Number(amount) * times)
  return readDollars(dollars) ?? null
}

function readCount<const T extends number>(value: unknown, allowed: readonly T[]): T | undefined {
  const count = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN
  return allowed.find((each) => each === count)
}

function readSlug(value: unknown): string | undefined {
  return typeof value === "string" && value.length <= 160 && !slugProblem(value) ? value : undefined
}

/** Anything unexpected is dropped, so a mistyped address shows the properties for sale. */
export function readRealEstatePageSearch(search: Record<string, unknown>): RealEstatePageSearch {
  const out: RealEstatePageSearch = {}
  const rent = readOneOf(search.tab, DEALS) === "rent"
  if (rent) out.tab = "rent"
  const page = readPage(search.page)
  if (page) out.page = page
  const q = readSearchText(search.q)
  if (q) out.q = q

  const min = readDollars(search.min)
  const max = readDollars(search.max)
  // A range typed backwards is read the right way round.
  if (min !== undefined && max !== undefined && min > max) {
    out.min = max
    out.max = min
  } else {
    if (min !== undefined) out.min = min
    if (max !== undefined) out.max = max
  }
  const beds = readCount(search.beds, BEDS_FILTERS)
  if (beds !== undefined) out.beds = beds
  const baths = readCount(search.baths, BATHS_FILTERS)
  if (baths !== undefined) out.baths = baths
  if (typeof search.kind === "string" && /^[\w-]{1,36}$/.test(search.kind)) out.kind = search.kind
  const area = readSlug(search.area)
  if (area) out.area = area
  const by = readSlug(search.by)
  if (by) out.by = by

  const near = parseDirectoryNearPoint(search.near)
  if (near) {
    out.near = formatDirectoryNearPoint(near)
    out.radius = readDirectoryNearRadius(search.radius) ?? DEFAULT_DIRECTORY_NEAR_RADIUS_KM
    if (typeof search.place === "string" && search.place.trim()) out.place = search.place.trim().slice(0, MAX_PLACE_LENGTH)
  }

  // A rental's own answers mean nothing on the For sale tab.
  if (rent) {
    if (typeof search.free === "string" && isValidDateString(search.free)) out.free = search.free
    if (search.furnished === "yes") out.furnished = "yes"
    if (search.pets === "yes") out.pets = "yes"
  }
  if (readDirectoryFieldFilters(search.filter).length) out.filter = readDirectoryFieldFilters(search.filter).join(",")
  if (search.open === "weekend") out.open = "weekend"

  const sort = readOneOf(search.sort, REAL_ESTATE_PUBLIC_SORTS)
  // Nearest means nothing without somewhere to measure from, and Newest is the bare address.
  if (sort && sort !== "newest" && (sort !== "distance" || near)) out.sort = sort
  if (search.view === "map") out.view = "map"
  return out
}

export const dealOfSearch = (search: RealEstatePageSearch): Deal => search.tab ?? "sale"

/** The address for the other tab: everything is kept but what belongs to one tab, and the page number. */
export function searchForTab(search: RealEstatePageSearch, deal: Deal): RealEstatePageSearch {
  const next: RealEstatePageSearch = { ...search, tab: deal === "rent" ? "rent" : undefined, page: undefined }
  for (const key of TAB_ONLY_KEYS) delete next[key]
  // A price order makes sense on both tabs, so the order stays.
  return next
}

/** How many filters of the panel are on, for the number beside "Filters". */
export function realEstateFilterCount(search: RealEstatePageSearch): number {
  return (
    (search.min !== undefined || search.max !== undefined ? 1 : 0) +
    (search.beds !== undefined ? 1 : 0) +
    (search.baths !== undefined ? 1 : 0) +
    (search.kind ? 1 : 0) +
    (search.area ? 1 : 0) +
    (search.free ? 1 : 0) +
    (search.furnished ? 1 : 0) +
    (search.pets ? 1 : 0) +
    readDirectoryFieldFilters(search.filter).length
  )
}

/** The address with every filter of the panel taken off. The tab, the words, the place and the order stay. */
export function withoutPanelFilters(search: RealEstatePageSearch): RealEstatePageSearch {
  return {
    ...search,
    page: undefined,
    min: undefined,
    max: undefined,
    beds: undefined,
    baths: undefined,
    kind: undefined,
    area: undefined,
    free: undefined,
    furnished: undefined,
    pets: undefined,
    filter: undefined,
  }
}

/** Whether anything at all narrows the list, for the words an empty page says. */
export function realEstateIsNarrowed(search: RealEstatePageSearch): boolean {
  return Boolean(realEstateFilterCount(search) || search.q || search.near || search.by || search.open)
}

const ORDER: readonly (keyof RealEstatePageSearch)[] = [
  "tab",
  "q",
  "min",
  "max",
  "beds",
  "baths",
  "kind",
  "area",
  "by",
  "near",
  "radius",
  "place",
  "free",
  "furnished",
  "pets",
  "filter",
  "open",
  "sort",
  "view",
  "page",
]

/**
 * "/real-estate?tab=rent&page=2", keys in one fixed order. `path` is the page
 * the list is on, which is a neighbourhood's own page on Part 18's pages.
 */
export function realEstateListHref(search: RealEstatePageSearch, path = "/real-estate"): string {
  const params = new URLSearchParams()
  for (const key of ORDER) {
    const value = search[key]
    if (value === undefined || value === "") continue
    if (key === "page" && Number(value) <= 1) continue
    params.set(key, String(value))
  }
  const query = params.toString()
  return query ? `${path}?${query}` : path
}
