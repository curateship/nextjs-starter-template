import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { DASHBOARD_ROWS_PER_PAGE_OPTIONS } from "@/lib/custom-shell"
import { NEWSLETTER_SORT_COLUMNS, NEWSLETTER_VIEWS } from "@/lib/newsletters/dashboard-search"
import { db } from "@/server/db"
import { adminGet, adminPost } from "@/server/guards"
import { placeChanges, type PlaceChange } from "@/server/newsletters/changes"
import { siteContext } from "@/server/newsletters/context"
import { addDraftJob, dismissDraftJob, findDraftJob, openDraftJobs, startDraftJob, type NewsletterJob } from "@/server/newsletters/jobs"
import { listNewsletters, newsletterDetails, setNewsletterSkipped, type NewsletterRow } from "@/server/newsletters/newsletters"
import { getWorkspaceBroadcast } from "@/server/email/broadcasts"
import { parseStoredBlocks } from "@/lib/broadcasts/blocks"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

/** The Newsletters tab, writing a draft, and what a draft's Details say (Parts 4, 5, 27, 28, 30 and 47). */

/** A draft being written, or one that couldn't be, as the list draws it above its rows. */
export type NewsletterJobRow = Pick<NewsletterJob, "id" | "error" | "createdAt" | "templateId"> & { status: "writing" | "failed" }

const jobRow = ({ id, status, error, createdAt, templateId }: NewsletterJob): NewsletterJobRow => ({ id, error, createdAt, templateId, status: status === "failed" ? "failed" : "writing" })

export type { NewsletterRow }
export type NewslettersPage = { rows: NewsletterRow[]; total: number; jobs: NewsletterJobRow[] }

const listSchema = z.object({
  view: z.enum(NEWSLETTER_VIEWS),
  words: z.string().max(200).optional(),
  sort: z.enum(NEWSLETTER_SORT_COLUMNS),
  direction: z.enum(["asc", "desc"]),
  page: z.number().int().min(1).max(10_000),
  size: z.union(DASHBOARD_ROWS_PER_PAGE_OPTIONS.map((size) => z.literal(size)) as [z.ZodLiteral<number>, z.ZodLiteral<number>]),
})

const listFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(listSchema)
  .handler(async ({ data, context }): Promise<NewslettersPage> => {
    const workspaceId = await workspaceIdForRequest(context.user.id)
    const { page, size, ...rest } = data
    const [list, jobs] = await Promise.all([listNewsletters(workspaceId, { ...rest, limit: size, offset: (page - 1) * size }), openDraftJobs(workspaceId)])
    return { ...list, jobs: jobs.map(jobRow) }
  })

const idSchema = z.object({ id: z.string().trim().min(1).max(36) })

const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

const writeFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ templateId: z.string().trim().max(36).nullable(), chosen: z.object({ from: DAY, to: DAY }).nullable() }))
  .handler(async ({ data, context }): Promise<NewsletterJobRow> => {
    if (data.chosen && data.chosen.to < data.chosen.from) throw new Error("BAD_DATES")
    const workspaceId = await workspaceIdForRequest(context.user.id)
    const job = await addDraftJob({ workspaceId, ...data, userId: context.user.id, writtenBy: "admin" })
    startDraftJob(job.id)
    return jobRow(job)
  })

const jobFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(idSchema)
  .handler(async ({ data, context }) => {
    const job = await findDraftJob(await workspaceIdForRequest(context.user.id), data.id)
    return job && { status: job.status as "writing" | "failed" | "done", error: job.error, broadcastId: job.broadcastId }
  })

const dismissFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(idSchema)
  .handler(async ({ data, context }) => dismissDraftJob(await workspaceIdForRequest(context.user.id), data.id))

const detailsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(idSchema)
  .handler(async ({ data, context }) => {
    const details = await newsletterDetails(await workspaceIdForRequest(context.user.id), data.id)
    if (!details) throw new Error("NEWSLETTER_NOT_FOUND")
    return details
  })

/** What changed on the site since a draft was written. A sent one is what it was. */
const changesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(idSchema)
  .handler(async ({ data, context }): Promise<PlaceChange[]> => {
    const workspaceId = await workspaceIdForRequest(context.user.id)
    const row = await getWorkspaceBroadcast(workspaceId, data.id)
    if (!row || row.sentAt) return []
    return placeChanges(parseStoredBlocks(row.blocks), await siteContext(workspaceId, db))
  })

const skipFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(idSchema.extend({ skipped: z.boolean() }))
  .handler(async ({ data, context }) => setNewsletterSkipped(await workspaceIdForRequest(context.user.id), data.id, data.skipped))

export type NewsletterDetails = Awaited<ReturnType<typeof loadNewsletterDetails>>
export type { PlaceChange }

export function loadNewsletters(input: z.input<typeof listSchema>) {
  return listFn({ data: input })
}
/** Starts writing. The draft shows in the list when it is done. */
export function writeNewsletterDraft(input: { templateId: string | null; chosen: { from: string; to: string } | null }) {
  return writeFn({ data: input })
}
export function loadNewsletterJob(id: string) {
  return jobFn({ data: { id } })
}
export function dismissNewsletterJob(id: string) {
  return dismissFn({ data: { id } })
}
export function loadNewsletterDetails(id: string) {
  return detailsFn({ data: { id } })
}
export function loadNewsletterChanges(id: string) {
  return changesFn({ data: { id } })
}
export function skipNewsletter(id: string, skipped: boolean) {
  return skipFn({ data: { id, skipped } })
}
