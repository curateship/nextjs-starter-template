import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { LISTING_TYPE_COLORS, LISTING_TYPE_NAME_MAX, type ListingType, type ListingTypeColor } from "@/lib/directory/listing-types"
import {
  createListingType,
  deleteListingType,
  duplicateListingType,
  listListingTypes,
  updateListingType,
} from "@/server/directory/listing-types"
import { adminGet, adminPost } from "@/server/guards"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

import { describeAuthError } from "../error-message"

export type { ListingType }

/** The Types row's doors, all admin-only. The server's refusals are already sentences, so they pass through. */
export function getListingTypeErrorMessage(error: unknown) {
  const message = typeof error === "string" ? error : error instanceof Error ? error.message : ""
  return describeAuthError(message) ?? (message || "That could not be done. Please try again.")
}

const idInput = z.object({ id: z.string().min(1).max(36) })

const loadFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<ListingType[]> => listListingTypes(await workspaceIdForRequest(context.user.id)))

export function loadListingTypes() {
  return loadFn()
}

const createFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ name: z.string().min(1).max(LISTING_TYPE_NAME_MAX), color: z.enum(LISTING_TYPE_COLORS) }))
  .handler(async ({ data, context }) => createListingType(await workspaceIdForRequest(context.user.id), data))

export function saveNewListingType(input: { name: string; color: ListingTypeColor }) {
  return createFn({ data: input })
}

const updateFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    idInput.extend({
      name: z.string().min(1).max(LISTING_TYPE_NAME_MAX).optional(),
      color: z.enum(LISTING_TYPE_COLORS).optional(),
    })
  )
  .handler(async ({ data: { id, ...input }, context }) =>
    updateListingType(await workspaceIdForRequest(context.user.id), id, input)
  )

export function saveListingType(input: { id: string; name?: string; color?: ListingTypeColor }) {
  return updateFn({ data: input })
}

const duplicateFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(idInput)
  .handler(async ({ data, context }) => duplicateListingType(await workspaceIdForRequest(context.user.id), data.id))

export function copyListingType(id: string) {
  return duplicateFn({ data: { id } })
}

const deleteFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(idInput)
  .handler(async ({ data, context }) => deleteListingType(await workspaceIdForRequest(context.user.id), data.id))

export function removeListingType(id: string) {
  return deleteFn({ data: { id } })
}
