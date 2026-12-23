import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { FEATURED_PROPERTY_FILTERS, type FeaturedPropertyFilter, type FeaturedPropertyRow } from "@/lib/real-estate/real-estate-featured"
import { adminGet, adminPost } from "@/server/guards"
import { featuredProperties, setRealEstateFeatured, stopFeaturingProperty } from "@/server/real-estate/featured-properties"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

/**
 * The admin's doors to featured properties (task real-estate/01, Parts 42
 * and 43): the Featured properties row, its "End the spot", and the Featured
 * line on an open property. Every one is admin only and the site's own. An
 * agent's own Feature button goes through `api/directory/featured.ts`, with
 * the other paid spots.
 */

const idInput = z.string().min(1).max(36)

export type FeaturedPropertiesPage = { rows: FeaturedPropertyRow[]; total: number; page: number; pageSize: number }

const loadFeaturedFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    z.object({
      spots: z.enum(FEATURED_PROPERTY_FILTERS),
      q: z.string().max(200).optional(),
      page: z.number().int().min(1).max(10_000).optional(),
      limit: z.number().int().min(1).max(200).optional(),
    })
  )
  .handler(async ({ data, context }): Promise<FeaturedPropertiesPage> => {
    const pageSize = data.limit ?? 50
    const page = data.page ?? 1
    const found = await featuredProperties(await workspaceIdForRequest(context.user.id), {
      spots: data.spots,
      search: data.q,
      limit: pageSize,
      offset: (page - 1) * pageSize,
    })
    return { ...found, page, pageSize }
  })

/** One page of the Featured properties row. */
export function loadFeaturedPropertiesPage(input: { spots: FeaturedPropertyFilter; q?: string; page?: number; limit?: number }) {
  return loadFeaturedFn({ data: input })
}

const stopFeaturingFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ kind: z.enum(["admin", "paid"]), id: idInput }))
  .handler(async ({ data, context }) =>
    stopFeaturingProperty(await workspaceIdForRequest(context.user.id), data, context.user.id)
  )

/** Ends one spot: the admin's switch off, or a paid spot revoked with no refund. */
export function endFeaturedPropertySpot(input: { kind: "admin" | "paid"; id: string }) {
  return stopFeaturingFn({ data: input })
}

const setFeaturedFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: idInput, on: z.boolean() }))
  .handler(async ({ data, context }) =>
    setRealEstateFeatured(await workspaceIdForRequest(context.user.id), data.id, data.on)
  )

/** The admin's free Featured switch on one property that is up. */
export function setPropertyFeatured(id: string, on: boolean) {
  return setFeaturedFn({ data: { id, on } })
}
