import { ALL_TAB, type OrAll, readFilled } from "@/lib/directory/all-tab"
import { DASHBOARD_SETTINGS, type DashboardSetting } from "@/lib/directory/setting-names"
import { DASHBOARD_ROWS_PER_PAGE_OPTIONS } from "@/lib/custom-shell"
import { PERSON_GAPS, type PersonGap } from "@/lib/directory-people/person-fields"
import { PEOPLE_SORT_COLUMNS, PEOPLE_TABS, type PeopleSortColumn, type PeopleTab } from "@/lib/directory-people/person-sort"
import { SPOT_SORTS, type SpotSort } from "@/lib/directory/featured-spots"
import { readListingViewRange, type ListingViewRange } from "@/lib/directory/listing-sort"
import { INVITATION_SORTS, PERSON_INVITATION_STATUSES, type InvitationSortColumn } from "@/lib/directory/invitation-sort"
import { REQUEST_SORTS, type RequestSort } from "@/lib/directory/request-sort"
import { readOpenSearch } from "@/lib/hooks/use-open-from-link"
import { readDirection, readOneOf, readPage, readSearchText } from "@/lib/nav/list-search"

/**
 * What the People dashboard's address holds (task people/01, Part 1), so a
 * reload, Back or a pasted link opens the same row, tab, filters and record.
 * People is the row with no `section`. The three in `PEOPLE_TAB_SECTIONS` belong to
 * People and open from the ⋮ after its tabs.
 */

/** Lists that start under the line of the ⋮ after the tabs (Tyler, 29 Dec 2026: "should be in the tabs", "but hide it in 3 dot dropdown"). */
export const PEOPLE_TAB_SECTIONS = ["claims", "invitations", "featured"] as const
export type PeopleTabSection = (typeof PEOPLE_TAB_SECTIONS)[number]
export const isPeopleList = (name: string): name is PeopleTabSection => (PEOPLE_TAB_SECTIONS as readonly string[]).includes(name)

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

export const PEOPLE_SECTIONS = ["overview", "people", "fields", "roles", ...PEOPLE_TAB_SECTIONS] as const
export type PeopleSection = (typeof PEOPLE_SECTIONS)[number]

/** The rows of the Dashboards block. */
export const PEOPLE_ROWS = ["overview", "people", "roles", "fields"] as const
export type PeopleRow = (typeof PEOPLE_ROWS)[number]

/** A row the Dashboards block can hide or move: every one but Overview. */
export type PeopleListSection = Exclude<PeopleRow, "overview">
export const PEOPLE_LIST_SECTIONS: readonly PeopleListSection[] = ["people", "roles", "fields"]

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
export const CLAIM_STATUSES = ["approved", "rejected", "all"] as const
export type PeopleClaimStatus = (typeof CLAIM_STATUSES)[number]

export type PeopleSearch = {
  /** The row of the left ⋮ an address opens (`lib/directory/setting-names.ts`), then leaves it. */
  setting?: DashboardSetting<"people">
  section?: Exclude<PeopleSection, "people">
  /** The record open on the right. */
  open?: string
  q?: string
  /** People: Published is the default. */
  tab?: OrAll<Exclude<PeopleTab, "published">>
  /** Only the records with something filled in under this section of custom fields. */
  filled?: string
  role?: string
  /** One listing's people. */
  place?: string
  gap?: PeopleGapFilter
  /** Whether somebody looks after their own page. */
  claimed?: "yes" | "no"
  days?: Exclude<ListingViewRange, "all">
  /** Claims: the waiting ones are the default. Invitations: every one. */
  status?: PeopleClaimStatus | (typeof PERSON_INVITATION_STATUSES)[number]
  /** Featured people: ended spots too. */
  spots?: "all"
  /** Each list takes its own columns from it. */
  sort?: PeopleSortColumn | NonNullable<RequestSort["sort"]> | InvitationSortColumn | SpotSort
  direction?: "asc" | "desc"
  page?: number
  size?: number
}

/** Where the dashboard was, in this browser: its row, filters and open record. */
export const PEOPLE_PLACE_KEY = "directory-people-place"

/** What each row keeps between visits (`useDashboard`). */
export const PEOPLE_FILTERS = ["tab", "filled", "role", "gap", "claimed", "days", "status", "spots", "sort", "direction", "size"] as const satisfies readonly (keyof PeopleSearch)[]

const ID = /^[A-Za-z0-9-]{1,36}$/

/** The address read safely: anything unknown falls back to the default. */
export function readPeopleDashboardSearch(search: Record<string, unknown>): PeopleSearch {
  const out: PeopleSearch = {}
  const setting = readOneOf(search.setting, DASHBOARD_SETTINGS.people)
  if (setting) out.setting = setting
  const section = readOneOf(search.section, PEOPLE_SECTIONS)
  if (section && section !== "people") out.section = section
  const { open } = readOpenSearch(search)
  if (open && ID.test(open)) out.open = open
  const q = readSearchText(search.q)
  if (q) out.q = q
  const tab = readOneOf(search.tab, [...PEOPLE_TABS, ALL_TAB])
  if (tab && tab !== "published") out.tab = tab
  const filled = readFilled(search.filled)
  if (filled) out.filled = filled
  if (typeof search.role === "string" && ID.test(search.role)) out.role = search.role
  if (typeof search.place === "string" && ID.test(search.place)) out.place = search.place
  const gap = readOneOf(search.gap, ["any", ...PERSON_GAPS] as const)
  if (gap) out.gap = gap
  const claimed = readOneOf(search.claimed, ["yes", "no"] as const)
  if (claimed) out.claimed = claimed
  const days = readListingViewRange(search.days)
  if (days && days !== "all") out.days = days
  const status = readOneOf(search.status, section === "invitations" ? PERSON_INVITATION_STATUSES : CLAIM_STATUSES)
  if (status) out.status = status
  if (search.spots === "all") out.spots = "all"
  const sort = readOneOf(search.sort, [...PEOPLE_SORT_COLUMNS, ...REQUEST_SORTS, ...INVITATION_SORTS, ...SPOT_SORTS])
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

/** The address for a tab of People, which keeps the words searched for, or for one of the lists its ⋮ holds. */
export function peopleTabSearch(tab: AnyPeopleTab, q?: string): PeopleSearch {
  const section = readOneOf(tab, PEOPLE_TAB_SECTIONS)
  if (section) return { section }
  const words = q ? { q } : {}
  const picked = readOneOf(tab, PEOPLE_TABS)
  return picked && picked !== "published" ? { tab: picked, ...words } : words
}
