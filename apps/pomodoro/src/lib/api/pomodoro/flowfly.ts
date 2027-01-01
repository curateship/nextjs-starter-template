import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { createErrorMessage } from "../error-message"
import { type WidgetLayout, widgetSizeFields } from "@/lib/admin-dashboard/overview-widgets"
import { PAGE_MAX_LENGTH } from "@/lib/notes/page-body"
import { coverImagesSchema, coverSchema } from "@/lib/notes/page-cover"
import { FLOWFLY_PAGE_ERRORS } from "@/lib/pomodoro/flowfly-page"
import { ADMIN_PAGE_SIZE_MAX, NEED_SORT_COLUMNS } from "@/lib/pomodoro/admin-lists"
import { ALL_FLOWFLY_TABS, FLOWFLY_LIST_SECTIONS } from "@/lib/pomodoro/flowfly-search"
import { adminGet, adminPost } from "@/server/guards"
import {
  readAdminRoomRecord,
  listFlowflyNeeds,
  readAdminTaskRecord,
  readFlowflyCounts,
  readFlowflyOverview,
  type AdminRoomRecord,
  type AdminTaskRecord,
  type FlowflyCounts,
  type FlowflyNeed,
  type FlowflyOverview,
} from "@/server/pomodoro/flowfly-overview"
import {
  getFlowflyPageAndSections,
  getFlowflyWidgets,
  saveFlowflyPageBody,
  saveFlowflySections,
  saveFlowflyWidgets,
  setFlowflyPageCover,
  setFlowflyPageLock,
  type FlowflySections,
} from "@/server/pomodoro/flowfly-page"
import { readDashboardRowsPerPage } from "@/server/shell-settings"

export type { AdminRoomRecord, AdminTaskRecord, FlowflyCounts, FlowflyNeed, FlowflyOverview }

/**
 * The Flowfly admin dashboard's own doors (Tyler, 13 Nov 2026): each admin's
 * left page and Overview layout, the counts, the Needs you tab, and the Overview figures. Every one is admin only, and the page ones
 * are the signed-in admin's own.
 */

export const getFlowflyErrorMessage = createErrorMessage(
  {
    [FLOWFLY_PAGE_ERRORS.tooLong]: FLOWFLY_PAGE_ERRORS.tooLong,
    [FLOWFLY_PAGE_ERRORS.locked]: FLOWFLY_PAGE_ERRORS.locked,
  },
  "That did not work. Please try again."
)

const loadPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => {
    const [page, counts] = await Promise.all([getFlowflyPageAndSections(context.user.id), readFlowflyCounts()])
    return { ...page, counts }
  })

const sectionSchema = z.array(z.enum(FLOWFLY_LIST_SECTIONS as [string, ...string[]])).max(FLOWFLY_LIST_SECTIONS.length)

const tabSchema = z.array(z.enum(ALL_FLOWFLY_TABS as [string, ...string[]])).max(ALL_FLOWFLY_TABS.length)

const saveSectionsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ hidden: sectionSchema, order: sectionSchema, tabs: tabSchema.default([]) }))
  .handler(async ({ data, context }) => saveFlowflySections(context.user.id, data as FlowflySections))

const savePageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ body: z.string().max(PAGE_MAX_LENGTH) }))
  .handler(async ({ data, context }) => saveFlowflyPageBody(context.user.id, data.body))

const lockPageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ locked: z.boolean() }))
  .handler(async ({ data, context }) => setFlowflyPageLock(context.user.id, data.locked))

const coverFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ coverUrl: coverSchema, coverImages: coverImagesSchema }))
  .handler(async ({ data, context }) => setFlowflyPageCover(context.user.id, data))

const rowSchema = z.object({
  columns: z.number().int().min(0).max(4),
  spots: z.array(z.string().max(80).nullable()).max(4),
})

const loadWidgetsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<WidgetLayout> => getFlowflyWidgets(context.user.id))

const saveWidgetsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ top: rowSchema, bottom: rowSchema, ...widgetSizeFields }))
  .handler(async ({ data, context }): Promise<WidgetLayout> => saveFlowflyWidgets(context.user.id, data))

const countsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async (): Promise<FlowflyCounts> => readFlowflyCounts())

const needsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    z.object({
      sort: z.enum(NEED_SORT_COLUMNS).optional(),
      direction: z.enum(["asc", "desc"]).optional(),
      page: z.number().int().min(1).max(10_000).default(1),
      /** Left out, the site's own number of rows. */
      pageSize: z.number().int().min(5).max(ADMIN_PAGE_SIZE_MAX).optional(),
      /** Only this one, for an open record that isn't on the page showing. */
      id: z.string().trim().min(1).max(64).optional(),
    })
  )
  .handler(async ({ data }) => {
    const pageSize = data.pageSize ?? (await readDashboardRowsPerPage())
    return { list: await listFlowflyNeeds({ ...data, pageSize }), pageSize }
  })

const overviewFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async (): Promise<FlowflyOverview> => readFlowflyOverview())

const taskRecordFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ taskId: z.string().uuid() }))
  .handler(async ({ data }): Promise<AdminTaskRecord | null> => readAdminTaskRecord(data.taskId))

const roomRecordFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ roomId: z.string().uuid() }))
  .handler(async ({ data }): Promise<AdminRoomRecord | null> => readAdminRoomRecord(data.roomId))

/** One room's reports, invitations, bans and weekly rule, for its record on the right. */
export function loadFlowflyRoom(roomId: string) {
  return roomRecordFn({ data: { roomId } })
}

/** One task's steps, tags, due date and runs, for its record on the right. */
export function loadFlowflyTask(taskId: string) {
  return taskRecordFn({ data: { taskId } })
}

/** The left page, what was hidden and dragged on it, and the counts. */
export function loadFlowflyPage() {
  return loadPageFn()
}
export function saveFlowflyPageSections(sections: { hidden: string[]; order: string[]; tabs?: string[] }) {
  return saveSectionsFn({ data: sections })
}
export function saveFlowflyPage(body: string) {
  return savePageFn({ data: { body } })
}
export function lockFlowflyPage(locked: boolean) {
  return lockPageFn({ data: { locked } })
}
export function setFlowflyPageCoverPhoto(cover: { coverUrl: string | null; coverImages: string[] }) {
  return coverFn({ data: cover })
}
export function loadFlowflyWidgets() {
  return loadWidgetsFn()
}
export function saveFlowflyWidgetLayout(layout: WidgetLayout) {
  return saveWidgetsFn({ data: layout })
}
/** The counts alone, read again after every change. */
export async function loadFlowflyCounts() {
  return { counts: await countsFn() }
}
/** Reports, shared files and held lines waiting, the longest wait first. */
export function loadFlowflyNeeds(data: Parameters<typeof needsFn>[0]["data"]) {
  return needsFn({ data })
}
/** The five Overview widgets' figures. */
export function loadFlowflyOverview() {
  return overviewFn()
}
