import { createServerFn } from "@tanstack/react-start"

import { adminGet } from "@/server/guards"
import {
  getRealEstatePage,
  realEstateCounts,
  realEstateOverview,
  type RealEstateOverview,
  type RealEstateSectionCounts,
} from "@/server/real-estate/real-estate-dashboard"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

export type { RealEstateOverview, RealEstateSectionCounts }

/**
 * The Real estate dashboard's own records (task real-estate/01, Part 1): its left page, its
 * rows and Overview. Every one is admin only and the site's own. The properties
 * themselves come from `real-estate.ts`.
 */

const loadPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => getRealEstatePage(await workspaceIdForRequest(context.user.id)))

const loadCountsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => realEstateCounts(await workspaceIdForRequest(context.user.id)))

const overviewFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<RealEstateOverview> => realEstateOverview(await workspaceIdForRequest(context.user.id)))

export function loadRealEstateDashboardPage() {
  return loadPageFn()
}
/** The counts, Needs you and the kinds again, after something changed one of them. */
export function loadRealEstateCounts() {
  return loadCountsFn()
}
export function loadRealEstateOverview() {
  return overviewFn()
}
