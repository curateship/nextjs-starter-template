import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { type WidgetLayout, widgetSizeFields } from "@/lib/admin-dashboard/overview-widgets"
import { PEOPLE_PAGE_ERRORS } from "@/lib/directory-people/people-dashboard-page"
import { ALL_PEOPLE_TABS, PEOPLE_LIST_SECTIONS } from "@/lib/directory-people/people-dashboard-search"
import { PAGE_MAX_LENGTH } from "@/lib/notes/page-body"
import { coverImagesSchema, coverSchema } from "@/lib/notes/page-cover"
import { adminGet, adminPost } from "@/server/guards"
import {
  getPeoplePage,
  getPeopleWidgets,
  peopleCounts,
  peopleOverview,
  savePeoplePageBody,
  savePeopleSections,
  savePeopleWidgets,
  setPeoplePageCover,
  setPeoplePageLock,
  type PeopleOverview,
  type PeopleSectionCounts,
  type PeopleSections,
} from "@/server/directory-people/people-dashboard"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

import { createErrorMessage } from "../error-message"

export type { PeopleOverview, PeopleSectionCounts, PeopleSections }

/**
 * The People dashboard's own records (task people/01, Part 1): its left page, its
 * rows and Overview. Every one is admin only and the site's own. The people
 * themselves come from `people.ts`.
 */

export const getPeopleDashboardErrorMessage = createErrorMessage(
  {
    [PEOPLE_PAGE_ERRORS.tooLong]: PEOPLE_PAGE_ERRORS.tooLong,
    [PEOPLE_PAGE_ERRORS.locked]: PEOPLE_PAGE_ERRORS.locked,
  },
  "That did not work. Please try again."
)

const loadPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => getPeoplePage(await workspaceIdForRequest(context.user.id)))

const loadCountsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => peopleCounts(await workspaceIdForRequest(context.user.id)))

const sectionSchema = z.array(z.enum(PEOPLE_LIST_SECTIONS as [string, ...string[]])).max(PEOPLE_LIST_SECTIONS.length)

const saveSectionsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      hidden: sectionSchema,
      order: sectionSchema,
      tabs: z.array(z.enum(ALL_PEOPLE_TABS as [string, ...string[]])).max(ALL_PEOPLE_TABS.length),
    })
  )
  .handler(async ({ data, context }) =>
    savePeopleSections(await workspaceIdForRequest(context.user.id), data as PeopleSections)
  )

const savePageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ body: z.string().max(PAGE_MAX_LENGTH) }))
  .handler(async ({ data, context }) => savePeoplePageBody(await workspaceIdForRequest(context.user.id), data.body))

const lockPageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ locked: z.boolean() }))
  .handler(async ({ data, context }) => setPeoplePageLock(await workspaceIdForRequest(context.user.id), data.locked))

const coverFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ coverUrl: coverSchema, coverImages: coverImagesSchema }))
  .handler(async ({ data, context }) =>
    setPeoplePageCover(await workspaceIdForRequest(context.user.id), {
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
  .handler(async ({ context }): Promise<WidgetLayout> => getPeopleWidgets(await workspaceIdForRequest(context.user.id)))

const saveWidgetsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ top: rowSchema, bottom: rowSchema, ...widgetSizeFields }))
  .handler(
    async ({ data, context }): Promise<WidgetLayout> => savePeopleWidgets(await workspaceIdForRequest(context.user.id), data)
  )

const overviewFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<PeopleOverview> => peopleOverview(await workspaceIdForRequest(context.user.id)))

export function loadPeopleDashboardPage() {
  return loadPageFn()
}
/** The counts again, after something changed one of them. */
export function loadPeopleCounts() {
  return loadCountsFn()
}
export function savePeopleDashboardSections(sections: PeopleSections) {
  return saveSectionsFn({ data: sections })
}
export function savePeopleDashboardPage(body: string) {
  return savePageFn({ data: { body } })
}
export function lockPeopleDashboardPage(locked: boolean) {
  return lockPageFn({ data: { locked } })
}
export function setPeopleDashboardCover(cover: { coverUrl: string | null; coverImages: string[] }) {
  return coverFn({ data: cover })
}
export function loadPeopleWidgets() {
  return loadWidgetsFn()
}
export function savePeopleWidgetLayout(layout: WidgetLayout) {
  return saveWidgetsFn({ data: layout })
}
export function loadPeopleOverview() {
  return overviewFn()
}
