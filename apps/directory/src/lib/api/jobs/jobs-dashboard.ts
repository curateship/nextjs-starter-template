import { createServerFn } from "@tanstack/react-start"

import { adminGet } from "@/server/guards"
import {
  getJobsPage,
  jobsCounts,
  jobsOverview,
  type JobsOverview,
  type JobsSectionCounts,
} from "@/server/jobs/jobs-dashboard"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

export type { JobsOverview, JobsSectionCounts }

/**
 * The Jobs dashboard's own records (task jobs/01, Part 1): its left page, its
 * rows and Overview. Every one is admin only and the site's own. The jobs
 * themselves come from `jobs.ts`.
 */

const loadPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => getJobsPage(await workspaceIdForRequest(context.user.id)))

const loadCountsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => jobsCounts(await workspaceIdForRequest(context.user.id)))

const overviewFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<JobsOverview> => jobsOverview(await workspaceIdForRequest(context.user.id)))

export function loadJobsDashboardPage() {
  return loadPageFn()
}
/** The counts, Needs you and the kinds again, after something changed one of them. */
export function loadJobsCounts() {
  return loadCountsFn()
}
export function loadJobsOverview() {
  return overviewFn()
}
