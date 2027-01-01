import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { LISTING_REQUEST_KINDS, type ListingNeed, type ListingRequestKind } from "@/lib/directory/listing-requests"
import { requestSortInput, type RequestSort } from "@/lib/directory/request-sort"
import { listingNeeds, listingRequest, type ListingRequest } from "@/server/directory/listing-requests"
import { adminGet } from "@/server/guards"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

export type { ListingRequest }

/** Listings' Needs you tab, and any one request read alone. Admin only, and always the site the admin has open. */

export type ListingNeedsPage = { needs: ListingNeed[]; total: number; page: number; pageSize: number }

const loadNeedsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    z.object({
      search: z.string().max(120).optional(),
      page: z.number().int().min(1).max(10_000).optional(),
      limit: z.number().int().min(1).max(200).optional(),
      ...requestSortInput,
    })
  )
  .handler(async ({ data: { page = 1, limit: pageSize = 50, ...options }, context }): Promise<ListingNeedsPage> => {
    const site = await workspaceIdForRequest(context.user.id)
    return { ...(await listingNeeds(site, { ...options, limit: pageSize, offset: (page - 1) * pageSize })), page, pageSize }
  })

export function loadListingNeeds(input: { search?: string; page?: number; limit?: number } & RequestSort) {
  return loadNeedsFn({ data: input })
}

const loadOneFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ kind: z.enum(LISTING_REQUEST_KINDS).optional(), id: z.string().min(1).max(36) }))
  .handler(async ({ data, context }): Promise<ListingRequest | null> =>
    listingRequest(await workspaceIdForRequest(context.user.id), data.id, data.kind)
  )

export function loadListingRequest(id: string, kind?: ListingRequestKind) {
  return loadOneFn({ data: { id, kind } })
}
