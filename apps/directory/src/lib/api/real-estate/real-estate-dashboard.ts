import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { type WidgetLayout, widgetSizeFields } from "@/lib/admin-dashboard/overview-widgets"
import { REAL_ESTATE_PAGE_ERRORS } from "@/lib/real-estate/real-estate-dashboard-page"
import { REAL_ESTATE_LIST_SECTIONS } from "@/lib/real-estate/real-estate-dashboard-search"
import { PAGE_MAX_LENGTH } from "@/lib/notes/page-body"
import { coverImagesSchema, coverSchema } from "@/lib/notes/page-cover"
import { adminGet, adminPost } from "@/server/guards"
import {
  getRealEstatePage,
  getRealEstateWidgets,
  realEstateCounts,
  realEstateOverview,
  saveRealEstatePageBody,
  saveRealEstateSections,
  saveRealEstateWidgets,
  setRealEstatePageCover,
  setRealEstatePageLock,
  type RealEstateNeedsRow,
  type RealEstateOverview,
  type RealEstateSectionCounts,
  type RealEstateSections,
} from "@/server/real-estate/real-estate-dashboard"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

import { createErrorMessage } from "../error-message"

export type { RealEstateNeedsRow, RealEstateOverview, RealEstateSectionCounts, RealEstateSections }

/**
 * The Real estate dashboard's own records (task real-estate/01, Part 1): its left page, its
 * rows and Overview. Every one is admin only and the site's own. The properties
 * themselves come from `real-estate.ts`.
 */

export const getRealEstateDashboardErrorMessage = createErrorMessage(
  {
    [REAL_ESTATE_PAGE_ERRORS.tooLong]: REAL_ESTATE_PAGE_ERRORS.tooLong,
    [REAL_ESTATE_PAGE_ERRORS.locked]: REAL_ESTATE_PAGE_ERRORS.locked,
  },
  "That did not work. Please try again."
)

const loadPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => getRealEstatePage(await workspaceIdForRequest(context.user.id)))

const loadCountsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => realEstateCounts(await workspaceIdForRequest(context.user.id)))

const sectionSchema = z.array(z.enum(REAL_ESTATE_LIST_SECTIONS as [string, ...string[]])).max(REAL_ESTATE_LIST_SECTIONS.length)

const saveSectionsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ hidden: sectionSchema, order: sectionSchema }))
  .handler(async ({ data, context }) =>
    saveRealEstateSections(await workspaceIdForRequest(context.user.id), data as RealEstateSections)
  )

const savePageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ body: z.string().max(PAGE_MAX_LENGTH) }))
  .handler(async ({ data, context }) => saveRealEstatePageBody(await workspaceIdForRequest(context.user.id), data.body))

const lockPageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ locked: z.boolean() }))
  .handler(async ({ data, context }) => setRealEstatePageLock(await workspaceIdForRequest(context.user.id), data.locked))

const coverFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ coverUrl: coverSchema, coverImages: coverImagesSchema }))
  .handler(async ({ data, context }) =>
    setRealEstatePageCover(await workspaceIdForRequest(context.user.id), {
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
  .handler(async ({ context }): Promise<WidgetLayout> => getRealEstateWidgets(await workspaceIdForRequest(context.user.id)))

const saveWidgetsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ top: rowSchema, bottom: rowSchema, ...widgetSizeFields }))
  .handler(
    async ({ data, context }): Promise<WidgetLayout> => saveRealEstateWidgets(await workspaceIdForRequest(context.user.id), data)
  )

const overviewFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<RealEstateOverview> => realEstateOverview(await workspaceIdForRequest(context.user.id)))

export function loadRealEstateDashboardPage() {
  return loadPageFn()
}
/** The counts, Needs you and the kinds again, after something changed one of them. */
export function loadRealEstateCounts() {
  return loadCountsFn()
}
export function saveRealEstateDashboardSections(sections: RealEstateSections) {
  return saveSectionsFn({ data: sections })
}
export function saveRealEstateDashboardPage(body: string) {
  return savePageFn({ data: { body } })
}
export function lockRealEstateDashboardPage(locked: boolean) {
  return lockPageFn({ data: { locked } })
}
export function setRealEstateDashboardCover(cover: { coverUrl: string | null; coverImages: string[] }) {
  return coverFn({ data: cover })
}
export function loadRealEstateWidgets() {
  return loadWidgetsFn()
}
export function saveRealEstateWidgetLayout(layout: WidgetLayout) {
  return saveWidgetsFn({ data: layout })
}
export function loadRealEstateOverview() {
  return overviewFn()
}
