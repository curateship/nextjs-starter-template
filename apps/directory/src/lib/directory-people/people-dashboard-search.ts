import { DASHBOARD_ROWS_PER_PAGE_OPTIONS } from "@/lib/custom-shell"
import { PERSON_GAPS, type PersonGap } from "@/lib/directory-people/person-fields"
import { PEOPLE_SORT_COLUMNS, PEOPLE_TABS, type PeopleSortColumn, type PeopleTab } from "@/lib/directory-people/person-sort"
import { readListingViewRange, type ListingViewRange } from "@/lib/directory/listing-sort"
import { withMissing } from "@/lib/directory/listings-dashboard-search"
import { readOpenSearch } from "@/lib/hooks/use-open-from-link"
import { readDirection, readOneOf, readPage, readSearchText } from "@/lib/nav/list-search"

/**
 * What the People dashboard's address holds (task people/01, Part 1), so a
 * reload, Back or a pasted link opens the same row, tab, filters and record.
 * People is the row with no `section`. Roles has no row on the left: the ⋮
 * beside "People" opens it. The three in `PEOPLE_TAB_SECTIONS` belong to
 * People and open from the ⋮ after its tabs.
 */

/** Lists that start under the line of the ⋮ after the tabs (Tyler, 29 Dec 2026: "should be in the tabs", "but hide it in 3 dot dropdown"). */
export const PEOPLE_TAB_SECTIONS = ["claims", "invitations", "featured"] as const
export type PeopleTabSection = (typeof PEOPLE_TAB_SECTIONS)[number]

/** One tab of the People header: a tab of People itself, or a list that belongs under it. */
export type AnyPeopleTab = PeopleTab | PeopleTabSection
/** Every tab, in the order a site starts with. */
export const ALL_PEOPLE_TABS: readonly AnyPeopleTab[] = [...PEOPLE_TABS, ...PEOPLE_TAB_SECTIONS]
/**
 * How many of them the header shows; the rest are under the line in its ⋮,
 * where the order is dragged as Listings' is (Tyler, 30 Dec 2026: "missing
 * draggable like listings").
 */
export const PEOPLE_TABS_SHOWN = PEOPLE_TABS.length

/** The People header's tabs in the site's dragged order, every tab there once. */
export function peopleTabOrder(saved: readonly AnyPeopleTab[]): AnyPeopleTab[] {
  return withMissing(ALL_PEOPLE_TABS, saved)
}

export const PEOPLE_SECTIONS = ["overview", "people", "fields", "roles", ...PEOPLE_TAB_SECTIONS] as const
export type PeopleSection = (typeof PEOPLE_SECTIONS)[number]

/** The rows of the Dashboards block. */
export const PEOPLE_ROWS = ["overview", "people", "fields"] as const
export type PeopleRow = (typeof PEOPLE_ROWS)[number]

/** A row the Dashboards block can hide or move: every one but Overview. */
export type PeopleListSection = Exclude<PeopleRow, "overview">
export const PEOPLE_LIST_SECTIONS: readonly PeopleListSection[] = ["people", "fields"]

export const PEOPLE_SECTION_LABELS: Record<PeopleSection, string> = {
  overview: "Overview",
  people: "People",
  fields: "Custom fields",
  roles: "Roles",
  claims: "Claims",
  invitations: "Invitations",
  featured: "Featured people",
}

/** The Filter's Needs work choice: any gap, or one. */
export type PeopleGapFilter = "any" | PersonGap

/** Claims that aren't waiting any more, or every one. */
const CLAIM_STATUSES = ["approved", "rejected", "all"] as const
export type PeopleClaimStatus = (typeof CLAIM_STATUSES)[number]

export type PeopleSearch = {
  section?: Exclude<PeopleSection, "people">
  /** The record open on the right. */
  open?: string
  q?: string
  /** People: Published is the default. */
  tab?: Exclude<PeopleTab, "published">
  role?: string
  /** One listing's people. */
  place?: string
  gap?: PeopleGapFilter
  /** Whether somebody looks after their own page. */
  claimed?: "yes" | "no"
  days?: Exclude<ListingViewRange, "all">
  /** Claims: the waiting ones are the default. */
  status?: PeopleClaimStatus
  /** Featured people: ended spots too. */
  spots?: "all"
  sort?: PeopleSortColumn
  direction?: "asc" | "desc"
  page?: number
  size?: number
}

const ID = /^[A-Za-z0-9-]{1,36}$/

/** The address read safely: anything unknown falls back to the default. */
export function readPeopleDashboardSearch(search: Record<string, unknown>): PeopleSearch {
  const out: PeopleSearch = {}
  const section = readOneOf(search.section, PEOPLE_SECTIONS)
  if (section && section !== "people") out.section = section
  const { open } = readOpenSearch(search)
  if (open && ID.test(open)) out.open = open
  const q = readSearchText(search.q)
  if (q) out.q = q
  const tab = readOneOf(search.tab, PEOPLE_TABS)
  if (tab && tab !== "published") out.tab = tab
  if (typeof search.role === "string" && ID.test(search.role)) out.role = search.role
  if (typeof search.place === "string" && ID.test(search.place)) out.place = search.place
  const gap = readOneOf(search.gap, ["any", ...PERSON_GAPS] as const)
  if (gap) out.gap = gap
  const claimed = readOneOf(search.claimed, ["yes", "no"] as const)
  if (claimed) out.claimed = claimed
  const days = readListingViewRange(search.days)
  if (days && days !== "all") out.days = days
  const status = readOneOf(search.status, CLAIM_STATUSES)
  if (status) out.status = status
  if (search.spots === "all") out.spots = "all"
  const sort = readOneOf(search.sort, PEOPLE_SORT_COLUMNS)
  if (sort) out.sort = sort
  const direction = readDirection(search.direction)
  if (direction) out.direction = direction
  const page = readPage(search.page)
  if (page) out.page = page
  if (readOneOf(String(search.size), DASHBOARD_ROWS_PER_PAGE_OPTIONS.map(String))) out.size = Number(search.size)
  return out
}

/** The address with an unknown row name taken out, or null when the row name in it is real. */
export function withoutUnknownPeopleSection(search: Record<string, unknown>): PeopleSearch | null {
  if (search.section === undefined || readOneOf(search.section, PEOPLE_SECTIONS)) return null
  return readPeopleDashboardSearch(search)
}

export function peopleSectionOf(search: PeopleSearch): PeopleSection {
  return search.section ?? "people"
}

/** The address for a row picked on the left: a fresh start in that row. */
export function peopleSectionSearch(section: PeopleSection): PeopleSearch {
  return section === "people" ? {} : { section }
}

/** The address for a tab of People, or for one of the lists its ⋮ holds. */
export function peopleTabSearch(tab: AnyPeopleTab): PeopleSearch {
  const section = readOneOf(tab, PEOPLE_TAB_SECTIONS)
  if (section) return { section }
  const picked = readOneOf(tab, PEOPLE_TABS)
  return picked && picked !== "published" ? { tab: picked } : {}
}
