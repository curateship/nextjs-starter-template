import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { CONTACT_SEGMENT_STATUSES } from "@/lib/contacts/contact-segments"
import { DASHBOARD_ROWS_PER_PAGE_OPTIONS } from "@/lib/custom-shell"
import { SUBSCRIBER_SORT_COLUMNS } from "@/lib/newsletters/dashboard-search"
import { adminGet, adminPost } from "@/server/guards"
import { addSubscriber, listSubscribers, takeOffNewsletter, type SubscriberRow } from "@/server/newsletters/subscribers"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

/** The Subscribers row (Parts 7 and 8): the CRM's people with the tag "Newsletter". */

export type { SubscriberRow }

const listSchema = z.object({
  words: z.string().max(200).optional(),
  sort: z.enum(SUBSCRIBER_SORT_COLUMNS),
  direction: z.enum(["asc", "desc"]),
  page: z.number().int().min(1).max(10_000),
  size: z.number().int().refine((size) => (DASHBOARD_ROWS_PER_PAGE_OPTIONS as readonly number[]).includes(size)),
})

const listFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(listSchema)
  .handler(async ({ data: { page, size, ...rest }, context }) =>
    listSubscribers(await workspaceIdForRequest(context.user.id), { ...rest, limit: size, offset: (page - 1) * size })
  )

const addFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      email: z.string().trim().email().max(255),
      firstName: z.string().trim().max(255).nullish(),
      lastName: z.string().trim().max(255).nullish(),
      tags: z.array(z.string().trim().min(1).max(60)).max(50).optional(),
      status: z.enum(CONTACT_SEGMENT_STATUSES).optional(),
    })
  )
  .handler(async ({ data, context }) => addSubscriber(await workspaceIdForRequest(context.user.id), data))

const offFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ids: z.array(z.string().min(1).max(36)).min(1).max(500) }))
  .handler(async ({ data, context }) => takeOffNewsletter(await workspaceIdForRequest(context.user.id), data.ids))

export type SubscribersPage = Awaited<ReturnType<typeof loadSubscribers>>

export function loadSubscribers(input: z.input<typeof listSchema>) {
  return listFn({ data: input })
}
/** Somebody the CRM has already keeps the tags they have. */
export function addNewsletterSubscriber(input: { email: string; firstName?: string | null; lastName?: string | null; tags?: string[]; status?: (typeof CONTACT_SEGMENT_STATUSES)[number] }) {
  return addFn({ data: input })
}
/** Takes the tag off and leaves the person in the CRM. */
export function takeOffNewsletterList(ids: string[]) {
  return offFn({ data: { ids } })
}
