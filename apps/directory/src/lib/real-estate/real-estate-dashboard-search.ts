import { DASHBOARD_ROWS_PER_PAGE_OPTIONS } from "@/lib/custom-shell"
import { readOpenSearch } from "@/lib/hooks/use-open-from-link"
import { readDirection, readOneOf, readPage, readSearchText } from "@/lib/nav/list-search"
import { ENQUIRY_STAGES } from "@/lib/real-estate/enquiry-fields"
import { FEATURED_PROPERTY_FILTERS, type FeaturedPropertyFilter } from "@/lib/real-estate/real-estate-featured"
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

/** A row the Dashboards block can hide or move: every one but Overview. */
export type RealEstateListSection = Exclude<RealEstateSection, "overview">
export const REAL_ESTATE_LIST_SECTIONS: readonly RealEstateListSection[] = [
  "properties",
  "enquiries",
  "viewings",
  "applications",
  "featured",
  "kinds",
  "fields",
]

export const REAL_ESTATE_SECTION_LABELS: Record<RealEstateSection, string> = {
  overview: "Overview",
  properties: "Properties",
  enquiries: "Enquiries",
  viewings: "Viewings",
  applications: "Rental applications",
  featured: "Featured properties",
  kinds: "Kinds",
  fields: "Custom fields",
}

export type RealEstateSearch = {
  section?: Exclude<RealEstateSection, "properties">
  /** The record open on the right. */
  open?: string
  q?: string
  /** Properties: Active (the default), Waiting, Ended or Draft. */
  tab?: Exclude<RealEstateTab, "active">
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
  spots?: Exclude<FeaturedPropertyFilter, "running">
  sort?: RealEstateSortColumn
  direction?: "asc" | "desc"
  page?: number
  size?: number
}

const ID = /^[A-Za-z0-9-]{1,36}$/

/** Every stage either row has. A stage the row showing does not have is read as no stage. */
const PEOPLE_STAGES: readonly string[] = [...new Set<string>([...ENQUIRY_STAGES, ...RENTAL_STAGES])]

/** The address read safely: anything unknown falls back to the default. */
export function readRealEstateDashboardSearch(search: Record<string, unknown>): RealEstateSearch {
  const out: RealEstateSearch = {}
  const section = readOneOf(search.section, REAL_ESTATE_SECTIONS)
  if (section && section !== "properties") out.section = section
  const { open } = readOpenSearch(search)
  if (open && ID.test(open)) out.open = open
  const q = readSearchText(search.q)
  if (q) out.q = q
  const tab = readOneOf(search.tab, REAL_ESTATE_TABS)
  if (tab && tab !== "active") out.tab = tab
  if (typeof search.kind === "string" && ID.test(search.kind)) out.kind = search.kind
  const deal = readOneOf(search.deal, DEALS)
  if (deal) out.deal = deal
  const stage = readOneOf(search.stage, PEOPLE_STAGES)
  if (stage) out.stage = stage
  if (typeof search.property === "string" && ID.test(search.property)) out.property = search.property
  if (search.when === "passed") out.when = "passed"
  const spots = readOneOf(search.spots, FEATURED_PROPERTY_FILTERS)
  if (spots && spots !== "running") out.spots = spots
  const sort = readOneOf(search.sort, REAL_ESTATE_SORT_COLUMNS)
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
