import { createServerFn } from "@tanstack/react-start"

import { adminGet } from "@/server/guards"
import {
  getPeoplePage,
  peopleCounts,
  peopleOverview,
  type PeopleOverview,
  type PeopleSectionCounts,
} from "@/server/directory-people/people-dashboard"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

export type { PeopleOverview, PeopleSectionCounts }

/**
 * The People dashboard's own records (task people/01, Part 1): its left page, its
 * rows and Overview. Every one is admin only and the site's own. The people
 * themselves come from `people.ts`.
 */

const loadPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => getPeoplePage(await workspaceIdForRequest(context.user.id)))

const loadCountsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => peopleCounts(await workspaceIdForRequest(context.user.id)))

const overviewFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<PeopleOverview> => peopleOverview(await workspaceIdForRequest(context.user.id)))

export function loadPeopleDashboardPage() {
  return loadPageFn()
}
/** The counts again, after something changed one of them. */
export function loadPeopleCounts() {
  return loadCountsFn()
}
export function loadPeopleOverview() {
  return overviewFn()
}
