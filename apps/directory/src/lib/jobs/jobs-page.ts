import { startDateText } from "@/lib/jobs/job-fields"
import { readPage, readSearchText } from "@/lib/nav/list-search"

/**
 * The Jobs page's address, read the same way by the route and the endpoint:
 * the page number and what was typed. The filters come with Part 23.
 */

export const JOBS_PAGE_SIZE = 24

/** How many open jobs a closed job's page offers instead. */
export const SIMILAR_JOBS_COUNT = 3

export type JobsPageSearch = {
  page?: number
  /** A job, a place, a kind or a neighbourhood. */
  q?: string
}

/** Anything unexpected is dropped, so a mistyped address shows every job. */
export function readJobsSearch(search: Record<string, unknown>): JobsPageSearch {
  const read: JobsPageSearch = { page: readPage(search.page), q: readSearchText(search.q) }
  return Object.fromEntries(Object.entries(read).filter(([, value]) => value !== undefined)) as JobsPageSearch
}

/** "/jobs?q=cook&page=2", keys in one fixed order. */
export function jobsListHref(search: JobsPageSearch): string {
  const params = new URLSearchParams()
  if (search.q) params.set("q", search.q)
  if (search.page && search.page > 1) params.set("page", String(search.page))
  const query = params.toString()
  return query ? `/jobs?${query}` : "/jobs"
}

const DAY_MS = 24 * 60 * 60 * 1000

/** "Posted today", "Posted yesterday", "Posted Dec 3, 2026", from two of the site's own days. */
export function postedText(openedDay: string, today: string): string {
  const days = Math.round((Date.parse(today) - Date.parse(openedDay)) / DAY_MS)
  if (days <= 0) return "Posted today"
  return days === 1 ? "Posted yesterday" : `Posted ${startDateText(openedDay)}`
}
