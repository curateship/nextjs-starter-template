import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import type { DashboardPageApi } from "@/components/shared/three-panel/page-panel"
import type { WidgetStore } from "@/components/shared/widgets/use-widget-layout"
import { type WidgetLayout, widgetSizeFields } from "@/lib/admin-dashboard/overview-widgets"
import { DASHBOARD_NAMES, DASHBOARD_PAGE_ERRORS, type DashboardName } from "@/lib/directory/dashboards"
import { PAGE_MAX_LENGTH } from "@/lib/notes/page-body"
import { coverImagesSchema, coverSchema } from "@/lib/notes/page-cover"
import {
  dashboardWidgets,
  saveDashboardPageBody,
  saveDashboardSections,
  saveDashboardWidgets,
  setDashboardPageCover,
  setDashboardPageLock,
} from "@/server/directory/dashboard-pages"
import { adminGet, adminPost } from "@/server/guards"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

import { createErrorMessage } from "../error-message"

/**
 * What every content dashboard saves the same way: its left page, cover, lock,
 * rows and tabs as arranged, and Overview's layout. Admin only, and for the
 * site the admin has open.
 */

export const getDashboardErrorMessage = createErrorMessage(
  {
    [DASHBOARD_PAGE_ERRORS.tooLong]: DASHBOARD_PAGE_ERRORS.tooLong,
    [DASHBOARD_PAGE_ERRORS.locked]: DASHBOARD_PAGE_ERRORS.locked,
  },
  "That did not work. Please try again."
)

const which = { name: z.enum(DASHBOARD_NAMES) }
const names = z.array(z.string().max(80)).max(40)
const cover = { coverUrl: coverSchema, coverImages: coverImagesSchema }

const savePageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ...which, body: z.string().max(PAGE_MAX_LENGTH) }))
  .handler(async ({ data, context }) => saveDashboardPageBody(data.name, await workspaceIdForRequest(context.user.id), data.body))

const lockPageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ...which, locked: z.boolean() }))
  .handler(async ({ data, context }) => setDashboardPageLock(data.name, await workspaceIdForRequest(context.user.id), data.locked))

const coverFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ...which, ...cover }))
  .handler(async ({ data: { name, coverUrl, coverImages }, context }) =>
    setDashboardPageCover(name, await workspaceIdForRequest(context.user.id), { coverUrl: coverUrl || null, coverImages })
  )

const sectionsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  // The server keeps only the dashboard's own names.
  .inputValidator(z.object({ ...which, hidden: names, order: names, tabs: names.optional() }))
  .handler(async ({ data: { name, ...sections }, context }) => saveDashboardSections(name, await workspaceIdForRequest(context.user.id), sections))

const rowSchema = z.object({
  columns: z.number().int().min(0).max(4),
  spots: z.array(z.string().max(80).nullable()).max(4),
})

const loadWidgetsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object(which))
  .handler(async ({ data, context }): Promise<WidgetLayout> => dashboardWidgets(data.name, await workspaceIdForRequest(context.user.id)))

const saveWidgetsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ...which, top: rowSchema, bottom: rowSchema, ...widgetSizeFields }))
  .handler(
    async ({ data: { name, ...layout }, context }): Promise<WidgetLayout> =>
      saveDashboardWidgets(name, await workspaceIdForRequest(context.user.id), layout)
  )

/** The doors of one dashboard that `ThreePanelDashboard` saves through. Its own file adds what it reads. */
export function dashboardDoors(name: DashboardName): {
  page: DashboardPageApi
  widgets: WidgetStore
  saveSections: (sections: { hidden: string[]; order: string[]; tabs?: string[] }) => Promise<unknown>
} {
  return {
    saveSections: (sections) => sectionsFn({ data: { name, ...sections } }),
    page: {
      save: (body) => savePageFn({ data: { name, body } }),
      lock: (locked) => lockPageFn({ data: { name, locked } }),
      setCover: (picked) => coverFn({ data: { name, ...picked } }),
      message: getDashboardErrorMessage,
    },
    widgets: {
      load: () => loadWidgetsFn({ data: { name } }),
      save: (layout) => saveWidgetsFn({ data: { name, ...layout } }),
      message: getDashboardErrorMessage,
    },
  }
}
