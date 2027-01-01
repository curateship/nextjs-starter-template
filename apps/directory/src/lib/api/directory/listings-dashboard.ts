import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import {
  getListingsPage,
  listingRecordFacts,
  listingSends,
  listingsOverview,
  listingsSectionCounts,
  type ListingRecordFacts,
  type ListingsOverview,
  type ListingsSectionCounts,
} from "@/server/directory/listings-dashboard"
import { adminGet } from "@/server/guards"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

export type { ListingRecordFacts, ListingsOverview, ListingsSectionCounts }

/**
 * The Listings dashboard's own records (Tyler, 18 Nov 2026): the site's
 * left page, its Dashboards block's rows, Overview's layout and figures,
 * every row's count. Every one is admin only and the
 * site's own. Each row's records come from its own API file, as before.
 */

const loadPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => getListingsPage(await workspaceIdForRequest(context.user.id)))

const loadCountsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<{ counts: ListingsSectionCounts }> => ({
    counts: await listingsSectionCounts(await workspaceIdForRequest(context.user.id)),
  }))

const overviewFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<ListingsOverview> => listingsOverview(await workspaceIdForRequest(context.user.id)))

/** The left page, the Dashboards block's rows, and every row's count. */
export function loadListingsDashboardPage() {
  return loadPageFn()
}
/** The counts again, after something changed one of them. */
export function loadListingsCounts() {
  return loadCountsFn()
}
/** Overview's figures: featured income, placements running, plans offered, most saved and send history. */
export function loadListingsOverview() {
  return overviewFn()
}

const factsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ id: z.string().min(1).max(36) }))
  .handler(
    async ({ data, context }): Promise<ListingRecordFacts> =>
      listingRecordFacts(await workspaceIdForRequest(context.user.id), data.id)
  )

/** The listing record's claim, reports, saves, views, posts, events and deals. */
export function loadListingRecordFacts(id: string) {
  return factsFn({ data: { id } })
}

const sendsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ id: z.string().min(1).max(36) }))
  .handler(async ({ data, context }) => listingSends(await workspaceIdForRequest(context.user.id), data.id))

/** Every claim invitation sent about one listing, newest first. */
export function loadListingSends(listingId: string) {
  return sendsFn({ data: { id: listingId } })
}
