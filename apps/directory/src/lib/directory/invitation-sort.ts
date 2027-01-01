import { z } from "zod"

/**
 * What both lists of invitations, Listings' and People's, are sorted by: the
 * name, or the day the invitation went. Named once for the address, the door
 * and the server.
 */
export const INVITATION_SORTS = ["name", "invited"] as const
export type InvitationSortColumn = (typeof INVITATION_SORTS)[number]

export const invitationSortInput = { sort: z.enum(INVITATION_SORTS).optional(), direction: z.enum(["asc", "desc"]).optional() }

export type InvitationSort = { sort?: InvitationSortColumn; direction?: "asc" | "desc" }

/** Where an invitation stands, for the list's Filter. */
export const INVITATION_STATUSES = ["ready", "sent", "failed", "opted_out"] as const
export type InvitationStatus = (typeof INVITATION_STATUSES)[number]
/** People has no Failed: one that didn't go is Ready again. */
export const PERSON_INVITATION_STATUSES = ["ready", "sent", "opted_out"] as const
export const invitationStatusInput = z.enum(INVITATION_STATUSES).optional()

/** A list's order from its address. Names start at A, and dates at the newest. */
export function invitationSortOf(search: { sort?: string; direction?: "asc" | "desc" }) {
  const sort = INVITATION_SORTS.find((each) => each === search.sort) ?? "name"
  return { sort, direction: search.direction ?? invitationSortDirection(sort) }
}

export const invitationSortDirection = (sort: InvitationSortColumn) => (sort === "invited" ? ("desc" as const) : ("asc" as const))
