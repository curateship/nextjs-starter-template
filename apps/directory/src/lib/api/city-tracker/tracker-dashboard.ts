import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { type WidgetLayout, widgetSizeFields } from "@/lib/admin-dashboard/overview-widgets"
import { TRACKER_PAGE_ERRORS } from "@/lib/city-tracker/tracker-dashboard-page"
import { TRACKER_LIST_SECTIONS } from "@/lib/city-tracker/tracker-dashboard-search"
import { PAGE_MAX_LENGTH } from "@/lib/notes/page-body"
import { coverImagesSchema, coverSchema } from "@/lib/notes/page-cover"
import { adminGet, adminPost } from "@/server/guards"
import {
  getTrackerPage,
  getTrackerWidgets,
  trackerCounts,
  trackerOverview,
  saveTrackerPageBody,
  saveTrackerSections,
  saveTrackerWidgets,
  setTrackerPageCover,
  setTrackerPageLock,
  type TrackerOverview,
  type TrackerSectionCounts,
  type TrackerSections,
} from "@/server/city-tracker/tracker-dashboard"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

import { createErrorMessage } from "../error-message"

export type { TrackerOverview, TrackerSectionCounts, TrackerSections }

/**
 * The City tracker dashboard's own records (task city-tracker/01, Part 1): its left page, its
 * rows and Overview. Every one is admin only and the site's own. The places
 * themselves come from `places.ts`.
 */

export const getTrackerDashboardErrorMessage = createErrorMessage(
  {
    [TRACKER_PAGE_ERRORS.tooLong]: TRACKER_PAGE_ERRORS.tooLong,
    [TRACKER_PAGE_ERRORS.locked]: TRACKER_PAGE_ERRORS.locked,
  },
  "That did not work. Please try again."
)

const loadPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => getTrackerPage(await workspaceIdForRequest(context.user.id)))

const loadCountsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => trackerCounts(await workspaceIdForRequest(context.user.id)))

const sectionSchema = z.array(z.enum(TRACKER_LIST_SECTIONS as [string, ...string[]])).max(TRACKER_LIST_SECTIONS.length)

const saveSectionsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      hidden: sectionSchema,
      order: sectionSchema,
    })
  )
  .handler(async ({ data, context }) =>
    saveTrackerSections(await workspaceIdForRequest(context.user.id), data as TrackerSections)
  )

const savePageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ body: z.string().max(PAGE_MAX_LENGTH) }))
  .handler(async ({ data, context }) => saveTrackerPageBody(await workspaceIdForRequest(context.user.id), data.body))

const lockPageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ locked: z.boolean() }))
  .handler(async ({ data, context }) => setTrackerPageLock(await workspaceIdForRequest(context.user.id), data.locked))

const coverFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ coverUrl: coverSchema, coverImages: coverImagesSchema }))
  .handler(async ({ data, context }) =>
    setTrackerPageCover(await workspaceIdForRequest(context.user.id), {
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
  .handler(async ({ context }): Promise<WidgetLayout> => getTrackerWidgets(await workspaceIdForRequest(context.user.id)))

const saveWidgetsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ top: rowSchema, bottom: rowSchema, ...widgetSizeFields }))
  .handler(
    async ({ data, context }): Promise<WidgetLayout> => saveTrackerWidgets(await workspaceIdForRequest(context.user.id), data)
  )

const overviewFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<TrackerOverview> => trackerOverview(await workspaceIdForRequest(context.user.id)))

export function loadTrackerDashboardPage() {
  return loadPageFn()
}
/** The counts again, after something changed one of them. */
export function loadTrackerCounts() {
  return loadCountsFn()
}
export function saveTrackerDashboardSections(sections: TrackerSections) {
  return saveSectionsFn({ data: sections })
}
export function saveTrackerDashboardPage(body: string) {
  return savePageFn({ data: { body } })
}
export function lockTrackerDashboardPage(locked: boolean) {
  return lockPageFn({ data: { locked } })
}
export function setTrackerDashboardCover(cover: { coverUrl: string | null; coverImages: string[] }) {
  return coverFn({ data: cover })
}
export function loadTrackerWidgets() {
  return loadWidgetsFn()
}
export function saveTrackerWidgetLayout(layout: WidgetLayout) {
  return saveWidgetsFn({ data: layout })
}
export function loadTrackerOverview() {
  return overviewFn()
}
