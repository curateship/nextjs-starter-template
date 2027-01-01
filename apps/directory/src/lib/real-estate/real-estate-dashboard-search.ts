import { ALL_TAB, type OrAll, readFilled } from "@/lib/directory/all-tab"
import { DASHBOARD_SETTINGS, type DashboardSetting } from "@/lib/directory/setting-names"
import { DASHBOARD_ROWS_PER_PAGE_OPTIONS } from "@/lib/custom-shell"
import { SPOT_FILTERS, SPOT_SORTS, type SpotFilter, type SpotSort } from "@/lib/directory/featured-spots"
import { VISITOR_SORT_COLUMNS, type VisitorSortColumn } from "@/lib/directory/visitor-sort"
import { type ListingViewRange, readListingViewRange } from "@/lib/directory/listing-sort"
import { readOpenSearch } from "@/lib/hooks/use-open-from-link"
import { readDirection, readOneOf, readPage, readSearchText } from "@/lib/nav/list-search"
import { ENQUIRY_STAGES } from "@/lib/real-estate/enquiry-fields"
import { DEALS, type Deal } from "@/lib/real-estate/real-estate-fields"
import { RENTAL_STAGES } from "@/lib/real-estate/rental-application-fields"
import {
  REAL_ESTATE_SORT_COLUMNS,
  REAL_ESTATE_TABS,
  type RealEstateSortColumn,
  type RealEstateTab,
} from "@/lib/real-estate/real-estate-sort"

/**
 * What the Real estate dashboard's address holds (task real-estate/01, Part
 * 1), so a reload, Back or a pasted link opens the same row, the same tab and
 * filters, and the same open record. Properties is the row with no `section`,
 * so `/admin/real-estate` alone lands on it, and an unknown `section=` opens
 * it too.
 */

export const REAL_ESTATE_SECTIONS = [
  "overview",
  "properties",
  "enquiries",
  "viewings",
  "applications",
  "featured",
  "kinds",
  "fields",
] as const
export type RealEstateSection = (typeof REAL_ESTATE_SECTIONS)[number]

/** What the left panel counts and arranges: every one but Overview and what the tabs' ⋮ holds. */
export type RealEstateListSection = Exclude<RealEstateSection, "overview" | "featured">
export const REAL_ESTATE_LIST_SECTIONS: readonly RealEstateListSection[] = [
  "properties",
  "enquiries",
  "viewings",
  "applications",
  "kinds",
  "fields",
]

/**
 * Every tab of the Properties header, in the order a site starts with.
 * Featured properties is in its ⋮. It was a row on the left until 31 Dec 2026.
 */
export const REAL_ESTATE_LIST_TABS = [...REAL_ESTATE_TABS, "featured"] as const
export type RealEstateListTab = (typeof REAL_ESTATE_LIST_TABS)[number]

/** What visitors sent about properties: one Messages row on the left, and a tab each over its lists. */
export const MESSAGE_SECTIONS = ["enquiries", "viewings", "applications"] as const
export type MessageSection = (typeof MESSAGE_SECTIONS)[number]
export const isMessages = (section: string | undefined): section is MessageSection => MESSAGE_SECTIONS.some((each) => each === section)

export const REAL_ESTATE_SECTION_LABELS: Record<RealEstateSection, string> = {
  overview: "Overview",
  properties: "Properties",
  enquiries: "Enquiries",
  viewings: "Viewings",
  applications: "Rental applications",
  featured: "Featured properties",
  kinds: "Property types",
  fields: "Custom fields",
}

export type RealEstateSearch = {
  /** The row of the left ⋮ an address opens (`lib/directory/setting-names.ts`), then leaves it. */
  setting?: DashboardSetting<"real-estate">
  section?: Exclude<RealEstateSection, "properties">
  /** The record open on the right. */
  open?: string
  q?: string
  /** Properties: Active (the default), Needs you, Ended or Draft. */
  tab?: OrAll<Exclude<RealEstateTab, "active">>
  /** Only the records with something filled in under this section of custom fields. */
  filled?: string
  /** Properties: one kind, picked in the Kinds block or the Filter. */
  kind?: string
  /** Properties: only those for sale, or only those for rent. */
  deal?: Deal
  /** Enquiries and Rental applications: one stage. Each row reads it with its own stages. */
  stage?: string
  /** Enquiries, Viewings and Rental applications: one property's only. */
  property?: string
  /** Viewings: the ones whose time has passed. Without it, the ones to come. */
  when?: "passed"
  /** Featured properties: ended spots too. Without it, the ones running now. */
  spots?: Exclude<SpotFilter, "running">
  /** Properties: the days its views are counted over. Without it, all time. */
  days?: Exclude<ListingViewRange, "all">
  /** The column of the row showing: the messages have their own. */
  sort?: RealEstateSortColumn | VisitorSortColumn | SpotSort
  direction?: "asc" | "desc"
  page?: number
  size?: number
}

/** Where the dashboard was, in this browser: its row, filters and open record. */
export const REAL_ESTATE_PLACE_KEY = "directory-real-estate-place"

/** What each row keeps between visits (`useDashboard`). */
export const REAL_ESTATE_FILTERS = ["tab", "filled", "kind", "deal", "stage", "when", "spots", "days", "sort", "direction", "size"] as const satisfies readonly (keyof RealEstateSearch)[]

const ID = /^[A-Za-z0-9-]{1,36}$/

/** Every stage either row has. A stage the row showing does not have is read as no stage. */
const PEOPLE_STAGES: readonly string[] = [...new Set<string>([...ENQUIRY_STAGES, ...RENTAL_STAGES])]

/** The address read safely: anything unknown falls back to the default. */
export function readRealEstateDashboardSearch(search: Record<string, unknown>): RealEstateSearch {
  const out: RealEstateSearch = {}
  const setting = readOneOf(search.setting, DASHBOARD_SETTINGS["real-estate"])
  if (setting) out.setting = setting
  const section = readOneOf(search.section, REAL_ESTATE_SECTIONS)
  if (section && section !== "properties") out.section = section
  const { open } = readOpenSearch(search)
  if (open && ID.test(open)) out.open = open
  const q = readSearchText(search.q)
  if (q) out.q = q
  const tab = readOneOf(search.tab, [...REAL_ESTATE_TABS, ALL_TAB])
  if (tab && tab !== "active") out.tab = tab
  const filled = readFilled(search.filled)
  if (filled) out.filled = filled
  if (typeof search.kind === "string" && ID.test(search.kind)) out.kind = search.kind
  const deal = readOneOf(search.deal, DEALS)
  if (deal) out.deal = deal
  const stage = readOneOf(search.stage, PEOPLE_STAGES)
  if (stage) out.stage = stage
  if (typeof search.property === "string" && ID.test(search.property)) out.property = search.property
  if (search.when === "passed") out.when = "passed"
  const spots = readOneOf(search.spots, SPOT_FILTERS)
  if (spots && spots !== "running") out.spots = spots
  const days = readListingViewRange(search.days)
  if (days !== undefined && days !== "all") out.days = days
  const sort = readOneOf(search.sort, isMessages(section) ? VISITOR_SORT_COLUMNS : section === "featured" ? SPOT_SORTS : REAL_ESTATE_SORT_COLUMNS)
  if (sort) out.sort = sort
  const direction = readDirection(search.direction)
  if (direction) out.direction = direction
  const page = readPage(search.page)
  if (page) out.page = page
  if (readOneOf(String(search.size), DASHBOARD_ROWS_PER_PAGE_OPTIONS.map(String))) out.size = Number(search.size)
  return out
}

/**
 * The address with an unknown row name taken out, or null when every row name
 * in it is real. The Listings dashboard's `withoutUnknownSection` says why.
 */
export function withoutUnknownRealEstateSection(search: Record<string, unknown>): RealEstateSearch | null {
  if (search.section === undefined || readOneOf(search.section, REAL_ESTATE_SECTIONS)) return null
  return readRealEstateDashboardSearch(search)
}

export function realEstateSectionOf(search: RealEstateSearch): RealEstateSection {
  return search.section ?? "properties"
}

/** The address for a row picked in the Dashboards block: a fresh start in that row. */
export function realEstateSectionSearch(section: RealEstateSection, keep: Partial<RealEstateSearch> = {}): RealEstateSearch {
  return { ...(section === "properties" ? {} : { section }), ...keep }
}
