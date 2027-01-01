import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { spotIdInput, spotQueryOf, type SpotsInput, spotsInput } from "@/lib/api/directory/featured-spots-input"
import { SIGN_UP_FILTERS, SIGN_UP_SORT_COLUMNS, type SignUpSortColumn } from "@/lib/events/events-dashboard-search"
import { revokeFeaturedEntitlement } from "@/server/directory/featured"
import { updateEvent } from "@/server/events/events"
import {
  eventsOverview,
  eventsSectionCounts,
  eventsTabCounts,
  featuredEvents,
  getEventsPage,
  listAllSignUps,
  type EventsOverview,
  type EventsSectionCounts,
  type FeaturedEventRow,
  type SignUpRow,
} from "@/server/events/events-dashboard"
import { adminGet, adminPost } from "@/server/guards"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

export type { EventsOverview, EventsSectionCounts, FeaturedEventRow, SignUpRow }

/**
 * The Events dashboard's own records (task events/37, Part 1): its left
 * page, its rows, Overview, the Sign-ups and Featured events rows. Every one
 * is admin only and the site's own. The events themselves come from
 * `events.ts`, as before.
 */

const loadPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => getEventsPage(await workspaceIdForRequest(context.user.id)))

const loadCountsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => {
    const site = await workspaceIdForRequest(context.user.id)
    const [counts, tabs] = await Promise.all([eventsSectionCounts(site), eventsTabCounts(site)])
    return { counts, tabs }
  })

const overviewFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<EventsOverview> => eventsOverview(await workspaceIdForRequest(context.user.id)))

const paging = {
  q: z.string().max(200).optional(),
  page: z.number().int().min(1).max(10_000).optional(),
  limit: z.number().int().min(1).max(200).optional(),
}

const signUpsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    z.object({
      who: z.enum(SIGN_UP_FILTERS),
      sort: z.enum(SIGN_UP_SORT_COLUMNS).optional(),
      direction: z.enum(["asc", "desc"]).optional(),
      ...paging,
    })
  )
  .handler(async ({ data, context }) => {
    const limit = data.limit ?? 50
    const page = data.page ?? 1
    const found = await listAllSignUps(await workspaceIdForRequest(context.user.id), {
      who: data.who,
      search: data.q,
      sort: data.sort,
      direction: data.direction,
      limit,
      offset: (page - 1) * limit,
    })
    return { ...found, page, pageSize: limit }
  })

const featuredFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(spotsInput)
  .handler(async ({ data, context }) => {
    const { query, page, pageSize } = spotQueryOf(data)
    return { ...(await featuredEvents(await workspaceIdForRequest(context.user.id), query)), page, pageSize }
  })

const stopFeaturingFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(spotIdInput)
  .handler(async ({ data, context }) => {
    const site = await workspaceIdForRequest(context.user.id)
    // The admin's free switch goes off on the event; a paid spot is revoked,
    // the same as on the Listings dashboard's Featured listings.
    if (data.kind === "admin") await updateEvent(site, data.id, { featured: false })
    else await revokeFeaturedEntitlement(site, data.id, context.user.id, "")
  })

export function loadEventsDashboardPage() {
  return loadPageFn()
}
/** The counts again, after something changed one of them. */
export function loadEventsCounts() {
  return loadCountsFn()
}
export function loadEventsOverview() {
  return overviewFn()
}
export function loadSignUpsPage(input: {
  who: (typeof SIGN_UP_FILTERS)[number]
  sort?: SignUpSortColumn
  direction?: "asc" | "desc"
  q?: string
  page?: number
  limit?: number
}) {
  return signUpsFn({ data: input })
}
export function loadFeaturedEventsPage(input: SpotsInput) {
  return featuredFn({ data: input })
}
/** Stops featuring one event: the admin's switch off, or a paid spot revoked with no refund. */
export function stopFeaturingEvent(input: { kind: "admin" | "paid"; id: string }) {
  return stopFeaturingFn({ data: input })
}
