import { DASHBOARD_ROWS_PER_PAGE_OPTIONS } from "@/lib/custom-shell"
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
  kinds: "Kinds",
  fields: "Custom fields",
}

export type JobsSearch = {
  section?: Exclude<JobsSection, "jobs">
  /** The record open on the right. */
  open?: string
  q?: string
  /** Jobs: Open (the default), Waiting, Closed or Draft. */
  tab?: Exclude<JobTab, "open">
  /** Jobs: one kind, picked in the Kinds block or the Filter. */
  kind?: string
  sort?: JobSortColumn
  direction?: "asc" | "desc"
  /** Applications: one stage. */
  stage?: Stage
  /** Applications: one job's. */
  job?: string
  page?: number
  size?: number
}

const ID = /^[A-Za-z0-9-]{1,36}$/

/** The address read safely: anything unknown falls back to the default. */
export function readJobsDashboardSearch(search: Record<string, unknown>): JobsSearch {
  const out: JobsSearch = {}
  const section = readOneOf(search.section, JOBS_SECTIONS)
  if (section && section !== "jobs") out.section = section
  const { open } = readOpenSearch(search)
  if (open && ID.test(open)) out.open = open
  const q = readSearchText(search.q)
  if (q) out.q = q
  const tab = readOneOf(search.tab, JOB_TABS)
  if (tab && tab !== "open") out.tab = tab
  if (typeof search.kind === "string" && ID.test(search.kind)) out.kind = search.kind
  const sort = readOneOf(search.sort, JOB_SORT_COLUMNS)
  if (sort) out.sort = sort
  const direction = readDirection(search.direction)
  if (direction) out.direction = direction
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
