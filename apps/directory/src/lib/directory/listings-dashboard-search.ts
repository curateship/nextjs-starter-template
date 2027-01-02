import { readFilled } from "@/lib/directory/all-tab"
import { DASHBOARD_SETTINGS, type DashboardSetting } from "@/lib/directory/setting-names"
import { AWARD_SORT_COLUMNS } from "@/lib/directory/awards"
import {
  LISTING_SORT_COLUMNS,
  readListingViewRange,
  type ListingSortColumn,
  type ListingViewRange,
} from "@/lib/directory/listing-sort"
import { DIRECTORY_LISTING_STATUSES, type ListingStatus } from "@/lib/directory/listing-status"
import { LISTING_REPORT_STATUSES, REPORT_KINDS, type ReportKind } from "@/lib/directory/report-reasons"
import { EDIT_REQUEST_STATUSES, QUESTION_STATUSES, REVIEW_STATUSES } from "@/lib/directory/review-status"
import { NEEDS_WORK_PICKS, type NeedsWorkGap } from "@/lib/directory/needs-work"
import { DASHBOARD_ROWS_PER_PAGE_OPTIONS } from "@/lib/custom-shell"
import { SPOT_SORTS, type SpotSort } from "@/lib/directory/featured-spots"
import { LISTING_REQUEST_KINDS } from "@/lib/directory/listing-requests"
import { INVITATION_SORTS, INVITATION_STATUSES } from "@/lib/directory/invitation-sort"
import { REQUEST_SORTS } from "@/lib/directory/request-sort"
import { PROMOTION_SORT_COLUMNS, type PromotionSortColumn } from "@/lib/promotions/promotion-sort"
import { readOpenSearch } from "@/lib/hooks/use-open-from-link"
import { readDirection, readOneOf, readPage, readSearchText } from "@/lib/nav/list-search"

/**
 * What the Listings dashboard's address holds (Tyler, 18 Nov 2026:
 * "Cosolidate listings into one 3 panel dashboard. Match design pattern of
 * the shell 1 to 1"), so a reload, Back or a pasted link opens the same row
 * of the Dashboards block, the same filters and the same open record.
 * Listings is the row with no `section`, so `/admin/listings` alone still
 * lands on it.
 *
 * Featured plans was a row until 21 Dec 2026, and is a toggle in the left ⋮
 * (Tyler, 31 Dec 2026: "move plans into settings tab as a parent toggle"). Needs work
 * was one until 31 Dec 2026, when it became a pick in Listings' Filter.
 */

export const LISTINGS_SECTIONS = [
  "overview",
  "listings",
  "categories",
  "types",
  "fields",
  "promotions",
  "votes",
  "needs",
  "submissions",
  "claims",
  "changes",
  "dealRequests",
  "reports",
  "questions",
  "duplicates",
  "placements",
  "saved",
  "outreach",
] as const
export type ListingsSection = (typeof LISTINGS_SECTIONS)[number]

/** A row the Dashboards block can hide or move: every one but Overview. */
export type ListingsListSection = Exclude<ListingsSection, "overview">
export const LISTINGS_LIST_SECTIONS: readonly ListingsListSection[] = LISTINGS_SECTIONS.filter(
  (section): section is ListingsListSection => section !== "overview"
)

export const LISTINGS_SECTION_LABELS: Record<ListingsSection, string> = {
  overview: "Overview",
  listings: "Listings",
  categories: "Categories",
  types: "Listing types",
  fields: "Custom fields",
  promotions: "Deals",
  // The readers' choice awards. The address keeps `section=votes`; the name
  // says Awards, because the row lists awards and visitors cast the votes
  // (Tyler, 14 Dec 2026: "vote is a vote and awards is the prize").
  votes: "Awards",
  needs: "Needs you",
  submissions: "Submissions",
  claims: "Claims",
  changes: "Owner changes",
  dealRequests: "Deals from owners",
  reports: "Reports",
  questions: "Questions from owners",
  duplicates: "Duplicates",
  // The address and the database keep `placements`.
  placements: "Featured listings",
  saved: "Saved lists",
  // The address and the database keep `outreach`.
  outreach: "Invitations",
}

/**
 * The rows that are tabs in the Listings header after Published, Draft and
 * Closed, rather than rows of the Dashboards block (Tyler, 4 Dec 2026: "All
 * these should be moved from the dashboard links to the listings tabs").
 * Saved lists joined them on 21 Dec 2026 (Tyler: "move saved list, guides into
 * listings dropdown"; Guides became posts on 29 Dec 2026), and Promotions, Awards, Deals from owners
 * and Featured listings the same day ("move all these into the dropdown as well").
 * Each keeps its own `section` in the address, so its links, filters and
 * open record work as before.
 */
export const LISTINGS_TAB_SECTIONS = [
  "needs",
  "promotions",
  "votes",
  "saved",
  "placements",
  "submissions",
  "claims",
  "changes",
  "dealRequests",
  "reports",
  "questions",
  "duplicates",
] as const
export type ListingsTabSection = (typeof LISTINGS_TAB_SECTIONS)[number]

export function isListingsTab(section: ListingsSection): section is ListingsTabSection {
  return (LISTINGS_TAB_SECTIONS as readonly string[]).includes(section)
}

/** One tab of the Listings header: a listing status, or a row that moved under it. */
export type ListingsTab = ListingStatus | ListingsTabSection
/** Every tab, in the order a site starts with: Needs you beside Published, and each kind of request it holds in the ⋮. */
export const LISTINGS_TABS: readonly ListingsTab[] = [
  "published",
  "needs",
  "closed",
  "draft",
  ...LISTINGS_TAB_SECTIONS.filter((section) => section !== "needs"),
]
/**
 * How many of them the header shows; the rest are in its ⋮, where the order is
 * dragged (Tyler, 21 Dec 2026: "have 6 tabs shown and I want to be able to
 * drag and drop the orders").
 */
export const LISTINGS_TABS_SHOWN = 6

/** The Dashboards block's row a section belongs under: Listings for a tab of its header. */
export function blockRowOf(section: ListingsSection): ListingsSection {
  return isListingsTab(section) ? "listings" : section
}

/** Every status any row filters by, read once; each row checks its own. */
const STATUSES = [
  ...new Set<string>([
    ...DIRECTORY_LISTING_STATUSES,
    ...REVIEW_STATUSES,
    ...LISTING_REPORT_STATUSES,
    ...EDIT_REQUEST_STATUSES,
    ...QUESTION_STATUSES,
    ...INVITATION_STATUSES,
    "draft",
    "published",
    "all",
  ]),
] as [string, ...string[]]

const SORTS = [
  ...new Set<string>([
    ...LISTING_SORT_COLUMNS,
    ...PROMOTION_SORT_COLUMNS,
    ...AWARD_SORT_COLUMNS,
    ...REQUEST_SORTS,
    ...INVITATION_SORTS,
    ...SPOT_SORTS,
    "owner",
    "visibility",
    "listings",
  ]),
] as [
  string,
  ...string[],
]

export type ListingsSearch = {
  /** The row of the left ⋮ an address opens (`lib/directory/setting-names.ts`), then leaves it. */
  setting?: DashboardSetting<"listings">
  section?: Exclude<ListingsSection, "listings">
  /** The row open on the right. */
  open?: string
  /** Opens the left ⋮ where the featured plans are, then leaves the address. Old links to the Featured plans row become it. */
  menu?: "plans"
  /** Words to find, in the row showing. */
  q?: string
  /** The row's status filter. A list of requests opens on the ones waiting. */
  status?: string
  /** Reports: listing, event or deal. */
  kind?: ReportKind
  sort?: ListingSortColumn | PromotionSortColumn | (typeof REQUEST_SORTS)[number] | (typeof INVITATION_SORTS)[number] | SpotSort | "owner" | "visibility" | "listings"
  direction?: "asc" | "desc"
  /** Listings: the range the Views column counts. */
  days?: ListingViewRange
  /** Listings: one category, picked in Filter or from a category's count. */
  category?: string
  /** Listings: one type, picked in Filter or from a type's count. */
  type?: string
  /** Listings: only the ones with no person linked to them (task people/01, Part 12). */
  people?: "none"
  /** Listings: only the ones missing this, or missing anything (Needs work in Filter). */
  gap?: NeedsWorkGap | "any"
  /** Listings: only the ones with something filled in under this section of custom fields. */
  filled?: string
  /** Featured listings: ended spots too. Without it, the ones running now. */
  spots?: "all"
  page?: number
  size?: number
}

/** Where the dashboard was, in this browser: its row, filters and open record. */
export const LISTINGS_PLACE_KEY = "directory-listings-place"

/** What each row keeps between visits (`useDashboard`). */
export const LISTINGS_FILTERS = ["status", "filled", "kind", "category", "type", "gap", "spots", "days", "sort", "direction", "size"] as const satisfies readonly (keyof ListingsSearch)[]

const ID = /^[A-Za-z0-9-]{1,36}$/

/** The address read safely: anything unknown falls back to the default. */
export function readListingsSearch(search: Record<string, unknown>): ListingsSearch {
  // Featured plans was a row until 21 Dec 2026; its old links open the ⋮ that holds the plans.
  if (search.section === "plans") return { menu: "plans" }
  // Needs work was a tab until 31 Dec 2026. It is a pick in Listings' Filter now.
  if (search.section === "needsWork") return readListingsSearch({ ...search, section: undefined, gap: search.gap ?? "any" })
  const out: ListingsSearch = {}
  const setting = readOneOf(search.setting, DASHBOARD_SETTINGS.listings)
  if (setting) out.setting = setting
  if (search.menu === "plans") out.menu = "plans"
  const section = readOneOf(search.section, LISTINGS_SECTIONS)
  if (section && section !== "listings") out.section = section
  const { open } = readOpenSearch(search)
  if (open && ID.test(open)) out.open = open
  const q = readSearchText(search.q)
  if (q) out.q = q
  const status = readOneOf(search.status, STATUSES)
  if (status) out.status = status
  const kind = readOneOf(search.kind, REPORT_KINDS)
  if (kind) out.kind = kind
  const sort = readOneOf(search.sort, SORTS)
  if (sort) out.sort = sort as ListingsSearch["sort"]
  const direction = readDirection(search.direction)
  if (direction) out.direction = direction
  const days = readListingViewRange(search.days)
  if (days !== undefined && days !== "all") out.days = days
  if (typeof search.category === "string" && ID.test(search.category)) out.category = search.category
  if (typeof search.type === "string" && ID.test(search.type)) out.type = search.type
  if (search.people === "none") out.people = "none"
  const gap = readOneOf(search.gap, NEEDS_WORK_PICKS)
  if (gap) out.gap = gap
  const filled = readFilled(search.filled)
  if (filled) out.filled = filled
  if (search.spots === "all") out.spots = "all"
  const page = readPage(search.page)
  if (page) out.page = page
  if (readOneOf(String(search.size), DASHBOARD_ROWS_PER_PAGE_OPTIONS.map(String))) out.size = Number(search.size)
  return out
}

/**
 * The address with an unknown row name taken out, or null when every row name
 * in it is real. The router hands the page the address's own values beside
 * the checked ones, so an old bookmark's `section=needs-work` (the row is
 * `needsWork`) would reach the loader as a row that does not exist and blank
 * the whole dashboard. The route sends such an address to this one instead.
 */
export function withoutUnknownSection(search: Record<string, unknown>): ListingsSearch | null {
  if (search.section === undefined || readOneOf(search.section, LISTINGS_SECTIONS)) return null
  return readListingsSearch(search)
}

export function sectionOf(search: ListingsSearch): ListingsSection {
  return search.section ?? "listings"
}

/** The address for a row picked in the Dashboards block: a fresh start in that row. */
export function sectionSearch(section: ListingsSection, keep: Partial<ListingsSearch> = {}): ListingsSearch {
  return { ...(section === "listings" ? {} : { section }), ...keep }
}

/** A status if it is one of the row's own, else nothing. */
export function statusIn<const T extends string>(value: string | undefined, allowed: readonly T[]): T | undefined {
  return value && (allowed as readonly string[]).includes(value) ? (value as T) : undefined
}

/**
 * Where an old Listings page's address goes now: the same row of the
 * dashboard, keeping the search, the filters and the open record. Claims'
 * `request=` was an owner change, which is a row of its own.
 */
export function forwardedSearch(section: ListingsSection, old: Record<string, unknown>): ListingsSearch {
  // A link to one record shows every status, so one already decided is
  // still in the list rather than left out by the waiting filter.
  if (section === "claims" && typeof old.request === "string" && ID.test(old.request)) {
    return { section: "changes", open: old.request, status: "all" }
  }
  const read = readListingsSearch({ ...old, section })
  if (read.open && !read.status && (LISTING_REQUEST_KINDS as readonly string[]).includes(section)) return { ...read, status: "all" }
  return read
}
