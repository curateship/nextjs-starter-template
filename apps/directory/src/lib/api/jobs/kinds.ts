import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { LISTING_TYPE_COLORS, type ListingTypeColor } from "@/lib/directory/listing-types"
import { JOB_KIND_NAME_MAX, type JobKind } from "@/lib/jobs/job-kinds"
import { adminGet, adminPost } from "@/server/guards"
import { createJobKind, deleteJobKind, duplicateJobKind, listJobKinds, updateJobKind } from "@/server/jobs/kinds"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

import { describeAuthError } from "../error-message"

export type { JobKind }

/** The Kinds row's doors, all admin-only. The server's refusals are already sentences, so they pass through. */
export function getJobKindErrorMessage(error: unknown) {
  const message = typeof error === "string" ? error : error instanceof Error ? error.message : ""
  return describeAuthError(message) ?? (message || "That could not be done. Please try again.")
}

const idInput = z.object({ id: z.string().min(1).max(36) })

const loadFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<JobKind[]> => listJobKinds(await workspaceIdForRequest(context.user.id)))

export function loadJobKinds() {
  return loadFn()
}

const createFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ name: z.string().min(1).max(JOB_KIND_NAME_MAX), color: z.enum(LISTING_TYPE_COLORS) }))
  .handler(async ({ data, context }) => createJobKind(await workspaceIdForRequest(context.user.id), data))

export function saveNewJobKind(input: { name: string; color: ListingTypeColor }) {
  return createFn({ data: input })
}

const updateFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    idInput.extend({
      name: z.string().min(1).max(JOB_KIND_NAME_MAX).optional(),
      color: z.enum(LISTING_TYPE_COLORS).optional(),
    })
  )
  .handler(async ({ data: { id, ...input }, context }) =>
    updateJobKind(await workspaceIdForRequest(context.user.id), id, input)
  )

export function saveJobKind(input: { id: string; name?: string; color?: ListingTypeColor }) {
  return updateFn({ data: input })
}

const duplicateFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(idInput)
  .handler(async ({ data, context }) => duplicateJobKind(await workspaceIdForRequest(context.user.id), data.id))

export function copyJobKind(id: string) {
  return duplicateFn({ data: { id } })
}

const deleteFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(idInput)
  .handler(async ({ data, context }) => deleteJobKind(await workspaceIdForRequest(context.user.id), data.id))

export function removeJobKind(id: string) {
  return deleteFn({ data: { id } })
}
