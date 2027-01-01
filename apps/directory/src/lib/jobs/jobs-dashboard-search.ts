import { ALL_TAB, type OrAll, readFilled } from "@/lib/directory/all-tab"
import { DASHBOARD_SETTINGS, type DashboardSetting } from "@/lib/directory/setting-names"
import { DASHBOARD_ROWS_PER_PAGE_OPTIONS } from "@/lib/custom-shell"
import { type ListingViewRange, readListingViewRange } from "@/lib/directory/listing-sort"
import { VISITOR_SORT_COLUMNS, type VisitorSortColumn } from "@/lib/directory/visitor-sort"
import { readOpenSearch } from "@/lib/hooks/use-open-from-link"
import { STAGES, type Stage } from "@/lib/jobs/application-fields"
import { JOB_SORT_COLUMNS, JOB_TABS, type JobSortColumn, type JobTab } from "@/lib/jobs/job-sort"
import { readDirection, readOneOf, readPage, readSearchText } from "@/lib/nav/list-search"

/**
 * What the Jobs dashboard's address holds (task jobs/01, Part 1), so a reload,
 * Back or a pasted link opens the same row, the same tab and filters, and the
 * same open record. Jobs is the row with no `section`, so `/admin/jobs` alone
 * lands on it. Release 2 adds Featured jobs and Hiring seasons before Custom
 * fields.
 */

export const JOBS_SECTIONS = ["overview", "jobs", "applications", "kinds", "fields"] as const
export type JobsSection = (typeof JOBS_SECTIONS)[number]

/** A row the Dashboards block can hide or move: every one but Overview. */
export type JobsListSection = Exclude<JobsSection, "overview">
export const JOBS_LIST_SECTIONS: readonly JobsListSection[] = ["jobs", "applications", "kinds", "fields"]

export const JOBS_SECTION_LABELS: Record<JobsSection, string> = {
  overview: "Overview",
  jobs: "Jobs",
  applications: "Applications",
  kinds: "Job types",
  fields: "Custom fields",
}

export type JobsSearch = {
  /** The row of the left ⋮ an address opens (`lib/directory/setting-names.ts`), then leaves it. */
  setting?: DashboardSetting<"jobs">
  section?: Exclude<JobsSection, "jobs">
  /** The record open on the right. */
  open?: string
  q?: string
  /** Jobs: Open (the default), Waiting, Closed or Draft. */
  tab?: OrAll<Exclude<JobTab, "open">>
  /** Only the records with something filled in under this section of custom fields. */
  filled?: string
  /** Jobs: one kind, picked in the Kinds block or the Filter. */
  kind?: string
  /** The column of the row showing: Applications has its own. */
  sort?: JobSortColumn | VisitorSortColumn
  direction?: "asc" | "desc"
  /** Jobs: the days Views are counted over. Without it, all time. */
  days?: Exclude<ListingViewRange, "all">
  /** Applications: one stage. */
  stage?: Stage
  /** Applications: one job's. */
  job?: string
  page?: number
  size?: number
}

/** Where the dashboard was, in this browser: its row, filters and open record. */
export const JOBS_PLACE_KEY = "directory-jobs-place"

/** What each row keeps between visits (`useDashboard`). */
export const JOBS_FILTERS = ["tab", "filled", "kind", "stage", "days", "sort", "direction", "size"] as const satisfies readonly (keyof JobsSearch)[]

const ID = /^[A-Za-z0-9-]{1,36}$/

/** The address read safely: anything unknown falls back to the default. */
export function readJobsDashboardSearch(search: Record<string, unknown>): JobsSearch {
  const out: JobsSearch = {}
  const setting = readOneOf(search.setting, DASHBOARD_SETTINGS.jobs)
  if (setting) out.setting = setting
  const section = readOneOf(search.section, JOBS_SECTIONS)
  if (section && section !== "jobs") out.section = section
  const { open } = readOpenSearch(search)
  if (open && ID.test(open)) out.open = open
  const q = readSearchText(search.q)
  if (q) out.q = q
  const tab = readOneOf(search.tab, [...JOB_TABS, ALL_TAB])
  if (tab && tab !== "open") out.tab = tab
  const filled = readFilled(search.filled)
  if (filled) out.filled = filled
  if (typeof search.kind === "string" && ID.test(search.kind)) out.kind = search.kind
  const sort = readOneOf(search.sort, section === "applications" ? VISITOR_SORT_COLUMNS : JOB_SORT_COLUMNS)
  if (sort) out.sort = sort
  const direction = readDirection(search.direction)
  if (direction) out.direction = direction
  const days = readListingViewRange(search.days)
  if (days !== undefined && days !== "all") out.days = days
  const stage = readOneOf(search.stage, STAGES)
  if (stage) out.stage = stage
  if (typeof search.job === "string" && ID.test(search.job)) out.job = search.job
  const page = readPage(search.page)
  if (page) out.page = page
  if (readOneOf(String(search.size), DASHBOARD_ROWS_PER_PAGE_OPTIONS.map(String))) out.size = Number(search.size)
  return out
}

/**
 * The address with an unknown row name taken out, or null when every row name
 * in it is real. The Listings dashboard's `withoutUnknownSection` says why.
 */
export function withoutUnknownJobsSection(search: Record<string, unknown>): JobsSearch | null {
  if (search.section === undefined || readOneOf(search.section, JOBS_SECTIONS)) return null
  return readJobsDashboardSearch(search)
}

export function jobsSectionOf(search: JobsSearch): JobsSection {
  return search.section ?? "jobs"
}

/** The address for a row picked in the Dashboards block: a fresh start in that row. */
export function jobsSectionSearch(section: JobsSection, keep: Partial<JobsSearch> = {}): JobsSearch {
  return { ...(section === "jobs" ? {} : { section }), ...keep }
}
