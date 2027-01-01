import { ALL_TAB, type OrAll, readFilled } from "@/lib/directory/all-tab"
import { DASHBOARD_SETTINGS, type DashboardSetting } from "@/lib/directory/setting-names"
import { DASHBOARD_ROWS_PER_PAGE_OPTIONS } from "@/lib/custom-shell"
import {
  TRACKER_GAPS,
  TRACKER_STAGES,
  TRACKER_STATUSES,
  type TrackerGap,
  type TrackerStage,
  type TrackerStatus,
} from "@/lib/city-tracker/tracker-fields"
import { TRACKER_SORT_COLUMNS, TRACKER_TABS, type TrackerSortColumn, type TrackerTab } from "@/lib/city-tracker/tracker-sort"
import { readListingViewRange, type ListingViewRange } from "@/lib/directory/listing-sort"
import { REQUEST_SORTS, type RequestSort } from "@/lib/directory/request-sort"
import { readOpenSearch } from "@/lib/hooks/use-open-from-link"
import { readDirection, readOneOf, readPage, readSearchText } from "@/lib/nav/list-search"

/**
 * What the City tracker dashboard's address holds (task city-tracker/01, Part
 * 1), so a reload, Back or a pasted link opens the same row, tab, filters and
 * record. Places is the row with no `section`.
 */

export const TRACKER_SECTIONS = ["overview", "places", "fields", "kinds"] as const
export type TrackerSection = (typeof TRACKER_SECTIONS)[number]

/** The rows of the Dashboards block. */
export const TRACKER_ROWS = ["overview", "places", "kinds", "fields"] as const
export type TrackerRow = (typeof TRACKER_ROWS)[number]

/** A row the Dashboards block can hide or move: every one but Overview. */
export type TrackerListSection = Exclude<TrackerRow, "overview">
export const TRACKER_LIST_SECTIONS: readonly TrackerListSection[] = ["places", "kinds", "fields"]

export const TRACKER_SECTION_LABELS: Record<TrackerSection, string> = {
  overview: "Overview",
  places: "Places",
  fields: "Custom fields",
  kinds: "Place types",
}

/** The Filter's Needs work choice: any gap, or one. */
export type TrackerGapFilter = "any" | TrackerGap

export type TrackerSearch = {
  /** The row of the left ⋮ an address opens (`lib/directory/setting-names.ts`), then leaves it. */
  setting?: DashboardSetting<"city-tracker">
  section?: Exclude<TrackerSection, "places">
  /** The record open on the right. */
  open?: string
  q?: string
  /** Places: Published is the default. */
  tab?: OrAll<Exclude<TrackerTab, "published">>
  /** Only the records with something filled in under this section of custom fields. */
  filled?: string
  status?: TrackerStatus
  stage?: TrackerStage
  /** A kind's id, or "none". */
  kind?: string
  neighbourhood?: string
  gap?: TrackerGapFilter
  days?: Exclude<ListingViewRange, "all">
  /** Needs you and Tips take a name or a wait. */
  sort?: TrackerSortColumn | RequestSort["sort"]
  direction?: "asc" | "desc"
  page?: number
  size?: number
}

/** Where the dashboard was, in this browser: its row, filters and open record. */
export const TRACKER_PLACE_KEY = "city-tracker-place"

/** What each row keeps between visits (`useDashboard`). */
export const TRACKER_FILTERS = ["tab", "filled", "status", "stage", "kind", "neighbourhood", "gap", "days", "sort", "direction", "size"] as const satisfies readonly (keyof TrackerSearch)[]

const ID = /^[A-Za-z0-9-]{1,36}$/
const readId = (value: unknown) => (typeof value === "string" && ID.test(value) ? value : undefined)

/** The address read safely: anything unknown falls back to the default. */
export function readTrackerDashboardSearch(search: Record<string, unknown>): TrackerSearch {
  const section = readOneOf(search.section, TRACKER_SECTIONS)
  const tab = readOneOf(search.tab, [...TRACKER_TABS, ALL_TAB])
  const days = readListingViewRange(search.days)
  const out: TrackerSearch = {
    setting: readOneOf(search.setting, DASHBOARD_SETTINGS["city-tracker"]),
    section: section === "places" ? undefined : section,
    open: readId(readOpenSearch(search).open),
    q: readSearchText(search.q),
    tab: tab === "published" ? undefined : tab,
    filled: readFilled(search.filled),
    status: readOneOf(search.status, TRACKER_STATUSES),
    stage: readOneOf(search.stage, TRACKER_STAGES),
    kind: readId(search.kind),
    neighbourhood: readId(search.neighbourhood),
    gap: readOneOf(search.gap, ["any", ...TRACKER_GAPS] as const),
    days: days === "all" ? undefined : days,
    sort: readOneOf(search.sort, [...TRACKER_SORT_COLUMNS, ...REQUEST_SORTS]),
    direction: readDirection(search.direction),
    page: readPage(search.page),
    size: readOneOf(String(search.size), DASHBOARD_ROWS_PER_PAGE_OPTIONS.map(String)) ? Number(search.size) : undefined,
  }
  // A key with nothing in it would still be written into the address.
  return Object.fromEntries(Object.entries(out).filter(([, value]) => value !== undefined && value !== "")) as TrackerSearch
}

/** The address with an unknown row name taken out, or null when the row name in it is real. */
export function withoutUnknownTrackerSection(search: Record<string, unknown>): TrackerSearch | null {
  if (search.section === undefined || readOneOf(search.section, TRACKER_SECTIONS)) return null
  return readTrackerDashboardSearch(search)
}

export function trackerSectionOf(search: TrackerSearch): TrackerSection {
  return search.section ?? "places"
}

/** The address for a row picked on the left: a fresh start in that row. */
export function trackerSectionSearch(section: TrackerSection): TrackerSearch {
  return section === "places" ? {} : { section }
}

/** The address for a tab of Places. What was searched for stays, so it is found in the next tab too. */
export function trackerTabSearch(tab: TrackerTab, q?: string): TrackerSearch {
  return { ...(q ? { q } : null), ...(tab === "published" ? null : { tab }) }
}
