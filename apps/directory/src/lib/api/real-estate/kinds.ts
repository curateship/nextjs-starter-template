import { createServerFn } from "@tanstack/react-start"

import { newTypeInput, typeIdInput, typeOrderInput, typePatchInput } from "@/lib/api/directory/type-doors"
import type { ListingTypeColor } from "@/lib/directory/listing-types"
import { REAL_ESTATE_KIND_NAME_MAX, type RealEstateKind } from "@/lib/real-estate/real-estate-kinds"
import { saveSiteOrder } from "@/server/directory/site-order"
import { adminGet, adminPost } from "@/server/guards"
import { createRealEstateKind, deleteRealEstateKind, listRealEstateKinds, updateRealEstateKind } from "@/server/real-estate/kinds"
import { realEstateKinds } from "@/server/real-estate/schema"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

export type { RealEstateKind }

/** The doors of a site's property types, all admin-only. */

const loadFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<RealEstateKind[]> => listRealEstateKinds(await workspaceIdForRequest(context.user.id)))

export function loadRealEstateKinds() {
  return loadFn()
}

const createFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(newTypeInput(REAL_ESTATE_KIND_NAME_MAX))
  .handler(async ({ data, context }) => createRealEstateKind(await workspaceIdForRequest(context.user.id), data))

export function saveNewRealEstateKind(input: { name: string; color: ListingTypeColor }) {
  return createFn({ data: input })
}

const updateFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(typePatchInput(REAL_ESTATE_KIND_NAME_MAX))
  .handler(async ({ data, context }) => updateRealEstateKind(await workspaceIdForRequest(context.user.id), data.id, data.patch))

export function saveRealEstateKind(id: string, patch: { name?: string; color?: ListingTypeColor }) {
  return updateFn({ data: { id, patch } })
}

const orderFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(typeOrderInput)
  .handler(async ({ data, context }) => saveSiteOrder(realEstateKinds, await workspaceIdForRequest(context.user.id), data.ids))

export function saveRealEstateKindOrder(ids: string[]) {
  return orderFn({ data: { ids } })
}

const deleteFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(typeIdInput)
  .handler(async ({ data, context }) => deleteRealEstateKind(await workspaceIdForRequest(context.user.id), data.id))

export function removeRealEstateKind(id: string) {
  return deleteFn({ data: { id } })
}
