import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { describeAuthError } from "@/lib/api/error-message"
import { type InvitationSort, invitationSortInput, type InvitationStatus, invitationStatusInput } from "@/lib/directory/invitation-sort"
import { enforceRateLimit } from "@/server/auth/rate-limit"
import { db } from "@/server/db"
import {
  OUTREACH_KINDS,
  outreachListings,
  sendClaimOutreach,
  type OutreachKind,
} from "@/server/directory/outreach"
import { adminGet, adminPost } from "@/server/guards"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

export function getOutreachErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : ""
  if (message.includes("ENCRYPTION_NOT_CONFIGURED")) {
    return "This server cannot make a safe unsubscribe link. Add its secret encryption key before sending."
  }
  if (message.includes("RATE_LIMITED")) {
    return "Too many invitations were requested. Wait a few minutes and try again."
  }
  return (
    describeAuthError(message) ??
    (message || "Invitations are unavailable right now. Please try again.")
  )
}

const loadOutreachFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    z.object({
      search: z.string().max(120).optional(),
      page: z.number().int().min(1).max(10_000).optional(),
      limit: z.number().int().min(1).max(200).optional(),
      status: invitationStatusInput,
      ...invitationSortInput,
    })
  )
  .handler(async ({ data: { search, status, page = 1, limit: pageSize = 50, sort, direction }, context }) => {
    const site = await workspaceIdForRequest(context.user.id)
    const ready = await outreachListings(site, { search, status, sort, direction, limit: pageSize, offset: (page - 1) * pageSize })
    return { ...ready, page, pageSize }
  })

/** One page of the listings whose owners can be invited. */
export function loadOutreach(input: { search?: string; status?: InvitationStatus; page?: number; limit?: number } & InvitationSort = {}) {
  return loadOutreachFn({ data: input })
}

const sendOutreachFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      listingIds: z.array(z.string().uuid()).min(1).max(50),
      kind: z.enum(OUTREACH_KINDS).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    await enforceRateLimit(`directory-outreach:${context.user.id}`, {
      maxAttempts: 10,
      windowSeconds: 15 * 60,
    })
    return sendClaimOutreach(
      await workspaceIdForRequest(context.user.id),
      context.user.id,
      data.listingIds,
      db,
      data.kind
    )
  })

/** One email per listing: to claim it, or, with `"property"`, to post its properties. */
export function sendOutreach(listingIds: string[], kind: OutreachKind = "claim") {
  return sendOutreachFn({ data: { listingIds, kind } })
}

export type {
  OutreachKind,
  OutreachListing,
  OutreachSendResult,
} from "@/server/directory/outreach"
