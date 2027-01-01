import { createServerFn } from "@tanstack/react-start"

import { adminGet } from "@/server/guards"
import {
  getTrackerPage,
  trackerCounts,
  trackerOverview,
  type TrackerOverview,
  type TrackerSectionCounts,
} from "@/server/city-tracker/tracker-dashboard"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

export type { TrackerOverview, TrackerSectionCounts }

/**
 * The City tracker dashboard's own records (task city-tracker/01, Part 1): its left page, its
 * rows and Overview. Every one is admin only and the site's own. The places
 * themselves come from `places.ts`.
 */

const loadPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => getTrackerPage(await workspaceIdForRequest(context.user.id)))

const loadCountsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => trackerCounts(await workspaceIdForRequest(context.user.id)))

const overviewFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<TrackerOverview> => trackerOverview(await workspaceIdForRequest(context.user.id)))

export function loadTrackerDashboardPage() {
  return loadPageFn()
}
/** The counts again, after something changed one of them. */
export function loadTrackerCounts() {
  return loadCountsFn()
}
export function loadTrackerOverview() {
  return overviewFn()
}
