import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { LISTING_TYPE_COLORS, type ListingTypeColor } from "@/lib/directory/listing-types"
import { REAL_ESTATE_KIND_NAME_MAX, type RealEstateKind } from "@/lib/real-estate/real-estate-kinds"
import { adminGet, adminPost } from "@/server/guards"
import { createRealEstateKind, deleteRealEstateKind, duplicateRealEstateKind, listRealEstateKinds, updateRealEstateKind } from "@/server/real-estate/kinds"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

import { describeAuthError } from "../error-message"

export type { RealEstateKind }

/** The Kinds row's doors, all admin-only. The server's refusals are already sentences, so they pass through. */
export function getRealEstateKindErrorMessage(error: unknown) {
  const message = typeof error === "string" ? error : error instanceof Error ? error.message : ""
  return describeAuthError(message) ?? (message || "That could not be done. Please try again.")
}

const idInput = z.object({ id: z.string().min(1).max(36) })

const loadFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<RealEstateKind[]> => listRealEstateKinds(await workspaceIdForRequest(context.user.id)))

export function loadRealEstateKinds() {
  return loadFn()
}

const createFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ name: z.string().min(1).max(REAL_ESTATE_KIND_NAME_MAX), color: z.enum(LISTING_TYPE_COLORS) }))
  .handler(async ({ data, context }) => createRealEstateKind(await workspaceIdForRequest(context.user.id), data))

export function saveNewRealEstateKind(input: { name: string; color: ListingTypeColor }) {
  return createFn({ data: input })
}

const updateFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    idInput.extend({
      name: z.string().min(1).max(REAL_ESTATE_KIND_NAME_MAX).optional(),
      color: z.enum(LISTING_TYPE_COLORS).optional(),
    })
  )
  .handler(async ({ data: { id, ...input }, context }) =>
    updateRealEstateKind(await workspaceIdForRequest(context.user.id), id, input)
  )

export function saveRealEstateKind(input: { id: string; name?: string; color?: ListingTypeColor }) {
  return updateFn({ data: input })
}

const duplicateFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(idInput)
  .handler(async ({ data, context }) => duplicateRealEstateKind(await workspaceIdForRequest(context.user.id), data.id))

export function copyRealEstateKind(id: string) {
  return duplicateFn({ data: { id } })
}

const deleteFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(idInput)
  .handler(async ({ data, context }) => deleteRealEstateKind(await workspaceIdForRequest(context.user.id), data.id))

export function removeRealEstateKind(id: string) {
  return deleteFn({ data: { id } })
}
