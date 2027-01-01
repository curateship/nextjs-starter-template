import { createServerFn } from "@tanstack/react-start"

import { newTypeInput, typeIdInput, typeOrderInput, typePatchInput } from "@/lib/api/directory/type-doors"
import { LISTING_TYPE_NAME_MAX, type ListingType, type ListingTypeColor } from "@/lib/directory/listing-types"
import { createListingType, deleteListingType, listListingTypes, updateListingType } from "@/server/directory/listing-types"
import { directoryListingTypes } from "@/server/directory/schema"
import { saveSiteOrder } from "@/server/directory/site-order"
import { adminGet, adminPost } from "@/server/guards"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

export type { ListingType }

/** The doors of a site's listing types, all admin-only. */

const loadFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<ListingType[]> => listListingTypes(await workspaceIdForRequest(context.user.id)))

export function loadListingTypes() {
  return loadFn()
}

const createFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(newTypeInput(LISTING_TYPE_NAME_MAX))
  .handler(async ({ data, context }) => createListingType(await workspaceIdForRequest(context.user.id), data))

export function saveNewListingType(input: { name: string; color: ListingTypeColor }) {
  return createFn({ data: input })
}

const updateFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(typePatchInput(LISTING_TYPE_NAME_MAX))
  .handler(async ({ data, context }) => updateListingType(await workspaceIdForRequest(context.user.id), data.id, data.patch))

export function saveListingType(id: string, patch: { name?: string; color?: ListingTypeColor }) {
  return updateFn({ data: { id, patch } })
}

const orderFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(typeOrderInput)
  .handler(async ({ data, context }) => saveSiteOrder(directoryListingTypes, await workspaceIdForRequest(context.user.id), data.ids))

export function saveListingTypeOrder(ids: string[]) {
  return orderFn({ data: { ids } })
}

const deleteFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(typeIdInput)
  .handler(async ({ data, context }) => deleteListingType(await workspaceIdForRequest(context.user.id), data.id))

export function removeListingType(id: string) {
  return deleteFn({ data: { id } })
}
