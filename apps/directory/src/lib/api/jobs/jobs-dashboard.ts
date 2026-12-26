import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { type WidgetLayout, widgetSizeFields } from "@/lib/admin-dashboard/overview-widgets"
import { JOBS_PAGE_ERRORS } from "@/lib/jobs/jobs-dashboard-page"
import { JOBS_LIST_SECTIONS } from "@/lib/jobs/jobs-dashboard-search"
import { PAGE_MAX_LENGTH } from "@/lib/notes/page-body"
import { coverImagesSchema, coverSchema } from "@/lib/notes/page-cover"
import { adminGet, adminPost } from "@/server/guards"
import {
  getJobsPage,
  getJobsWidgets,
  jobsCounts,
  jobsOverview,
  saveJobsPageBody,
  saveJobsSections,
  saveJobsWidgets,
  setJobsPageCover,
  setJobsPageLock,
  type JobNeedsRow,
  type JobsOverview,
  type JobsSectionCounts,
  type JobsSections,
} from "@/server/jobs/jobs-dashboard"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

import { createErrorMessage } from "../error-message"

export type { JobNeedsRow, JobsOverview, JobsSectionCounts, JobsSections }

/**
 * The Jobs dashboard's own records (task jobs/01, Part 1): its left page, its
 * rows and Overview. Every one is admin only and the site's own. The jobs
 * themselves come from `jobs.ts`.
 */

export const getJobsDashboardErrorMessage = createErrorMessage(
  {
    [JOBS_PAGE_ERRORS.tooLong]: JOBS_PAGE_ERRORS.tooLong,
    [JOBS_PAGE_ERRORS.locked]: JOBS_PAGE_ERRORS.locked,
  },
  "That did not work. Please try again."
)

const loadPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => getJobsPage(await workspaceIdForRequest(context.user.id)))

const loadCountsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => jobsCounts(await workspaceIdForRequest(context.user.id)))

const sectionSchema = z.array(z.enum(JOBS_LIST_SECTIONS as [string, ...string[]])).max(JOBS_LIST_SECTIONS.length)

const saveSectionsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ hidden: sectionSchema, order: sectionSchema }))
  .handler(async ({ data, context }) =>
    saveJobsSections(await workspaceIdForRequest(context.user.id), data as JobsSections)
  )

const savePageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ body: z.string().max(PAGE_MAX_LENGTH) }))
  .handler(async ({ data, context }) => saveJobsPageBody(await workspaceIdForRequest(context.user.id), data.body))

const lockPageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ locked: z.boolean() }))
  .handler(async ({ data, context }) => setJobsPageLock(await workspaceIdForRequest(context.user.id), data.locked))

const coverFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ coverUrl: coverSchema, coverImages: coverImagesSchema }))
  .handler(async ({ data, context }) =>
    setJobsPageCover(await workspaceIdForRequest(context.user.id), {
      coverUrl: data.coverUrl || null,
      coverImages: data.coverImages,
    })
  )

const rowSchema = z.object({
  columns: z.number().int().min(0).max(4),
  spots: z.array(z.string().max(80).nullable()).max(4),
})

const loadWidgetsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<WidgetLayout> => getJobsWidgets(await workspaceIdForRequest(context.user.id)))

const saveWidgetsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ top: rowSchema, bottom: rowSchema, ...widgetSizeFields }))
  .handler(
    async ({ data, context }): Promise<WidgetLayout> => saveJobsWidgets(await workspaceIdForRequest(context.user.id), data)
  )

const overviewFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<JobsOverview> => jobsOverview(await workspaceIdForRequest(context.user.id)))

export function loadJobsDashboardPage() {
  return loadPageFn()
}
/** The counts, Needs you and the kinds again, after something changed one of them. */
export function loadJobsCounts() {
  return loadCountsFn()
}
export function saveJobsDashboardSections(sections: JobsSections) {
  return saveSectionsFn({ data: sections })
}
export function saveJobsDashboardPage(body: string) {
  return savePageFn({ data: { body } })
}
export function lockJobsDashboardPage(locked: boolean) {
  return lockPageFn({ data: { locked } })
}
export function setJobsDashboardCover(cover: { coverUrl: string | null; coverImages: string[] }) {
  return coverFn({ data: cover })
}
export function loadJobsWidgets() {
  return loadWidgetsFn()
}
export function saveJobsWidgetLayout(layout: WidgetLayout) {
  return saveWidgetsFn({ data: layout })
}
export function loadJobsOverview() {
  return overviewFn()
}
