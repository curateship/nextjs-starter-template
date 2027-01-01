import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { type InvitationSort, invitationSortInput, type InvitationStatus, invitationStatusInput } from "@/lib/directory/invitation-sort"
import { enforceRateLimit } from "@/server/auth/rate-limit"
import {
  INVITATIONS_AT_ONCE,
  listInvitations,
  sendInvitations,
  type InvitationsPage,
  type InvitationsSent,
  type PersonInvitation,
} from "@/server/directory-people/invitations"
import { adminGet, adminPost } from "@/server/guards"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

export type { InvitationsPage, InvitationsSent, PersonInvitation }

/** The admin's doors to the Invitations list (task people/01, Part 53). Nothing is sent unless an admin clicks Send. */

const loadFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    z.object({
      search: z.string().max(200).optional(),
      page: z.number().int().min(1).max(10_000).optional(),
      limit: z.number().int().min(1).max(200).optional(),
      status: invitationStatusInput,
      ...invitationSortInput,
    })
  )
  .handler(async ({ data, context }): Promise<InvitationsPage> =>
    listInvitations(await workspaceIdForRequest(context.user.id), data)
  )

export function loadInvitations(input: { search?: string; status?: InvitationStatus; page?: number; limit?: number } & InvitationSort) {
  return loadFn({ data: input })
}

const sendFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ personIds: z.array(z.string().min(1).max(36)).min(1).max(INVITATIONS_AT_ONCE) }))
  .handler(async ({ data, context }): Promise<InvitationsSent> => {
    // Outreach's own count: both write to people who never asked to hear from the site.
    await enforceRateLimit(`directory-outreach:${context.user.id}`, { maxAttempts: 10, windowSeconds: 15 * 60 })
    return sendInvitations(await workspaceIdForRequest(context.user.id), context.user.id, data.personIds)
  })

/** One email for each person picked, never twice to one address about one page. */
export function inviteToClaim(personIds: string[]) {
  return sendFn({ data: { personIds } })
}
