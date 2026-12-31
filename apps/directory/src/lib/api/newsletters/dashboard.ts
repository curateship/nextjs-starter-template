import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { type WidgetLayout, widgetSizeFields } from "@/lib/admin-dashboard/overview-widgets"
import { NEWSLETTER_LIST_SECTIONS } from "@/lib/newsletters/dashboard-search"
import { PAGE_MAX_LENGTH } from "@/lib/notes/page-body"
import { coverImagesSchema, coverSchema } from "@/lib/notes/page-cover"
import { adminGet, adminPost } from "@/server/guards"
import {
  getNewsletterPage,
  getNewsletterWidgets,
  newsletterCounts,
  newsletterOverview,
  saveNewsletterPageBody,
  saveNewsletterSections,
  saveNewsletterWidgets,
  setNewsletterPageCover,
  setNewsletterPageLock,
  type NewsletterCounts,
  type NewsletterOverview,
  type NewsletterSections,
} from "@/server/newsletters/dashboard"
import { newsletterNeeds, type NewsletterNeed } from "@/server/newsletters/needs"
import { startNewsletters } from "@/server/newsletters/start"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

export type { NewsletterCounts, NewsletterNeed, NewsletterOverview, NewsletterSections }

/**
 * The Newsletters dashboard's own records (task newsletters/01, Parts 4 and 9):
 * its left page, its rows, Overview and Needs you. Admin only, and for the site
 * the admin has open.
 */

const loadPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => getNewsletterPage(await workspaceIdForRequest(context.user.id)))

const loadCountsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => newsletterCounts(await workspaceIdForRequest(context.user.id)))

const needsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<NewsletterNeed[]> => newsletterNeeds(await workspaceIdForRequest(context.user.id)))

const startFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .handler(async ({ context }) => startNewsletters(await workspaceIdForRequest(context.user.id), context.user.id))

const sectionSchema = z.array(z.enum(NEWSLETTER_LIST_SECTIONS as [string, ...string[]])).max(NEWSLETTER_LIST_SECTIONS.length)

const saveSectionsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ hidden: sectionSchema, order: sectionSchema }))
  .handler(async ({ data, context }) => saveNewsletterSections(await workspaceIdForRequest(context.user.id), data as NewsletterSections))

const savePageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ body: z.string().max(PAGE_MAX_LENGTH) }))
  .handler(async ({ data, context }) => saveNewsletterPageBody(await workspaceIdForRequest(context.user.id), data.body))

const lockPageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ locked: z.boolean() }))
  .handler(async ({ data, context }) => setNewsletterPageLock(await workspaceIdForRequest(context.user.id), data.locked))

const coverFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ coverUrl: coverSchema, coverImages: coverImagesSchema }))
  .handler(async ({ data, context }) =>
    setNewsletterPageCover(await workspaceIdForRequest(context.user.id), { coverUrl: data.coverUrl || null, coverImages: data.coverImages })
  )

const rowSchema = z.object({ columns: z.number().int().min(0).max(4), spots: z.array(z.string().max(80).nullable()).max(4) })

const loadWidgetsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<WidgetLayout> => getNewsletterWidgets(await workspaceIdForRequest(context.user.id)))

const saveWidgetsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ top: rowSchema, bottom: rowSchema, ...widgetSizeFields }))
  .handler(async ({ data, context }): Promise<WidgetLayout> => saveNewsletterWidgets(await workspaceIdForRequest(context.user.id), data))

const overviewFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<NewsletterOverview> => newsletterOverview(await workspaceIdForRequest(context.user.id)))

/** The left page. The first visit makes the starting template and the Friday flow (Parts 13 and 29). */
export async function loadNewsletterDashboardPage() {
  const read = await loadPageFn()
  if (read.started) return read
  await startFn()
  return loadPageFn()
}
/** The counts again, after something changed one of them. */
export function loadNewsletterCounts() {
  return loadCountsFn()
}
export function loadNewsletterNeeds() {
  return needsFn()
}
export function saveNewsletterDashboardSections(sections: NewsletterSections) {
  return saveSectionsFn({ data: sections })
}
export function saveNewsletterDashboardPage(body: string) {
  return savePageFn({ data: { body } })
}
export function lockNewsletterDashboardPage(locked: boolean) {
  return lockPageFn({ data: { locked } })
}
export function setNewsletterDashboardCover(cover: { coverUrl: string | null; coverImages: string[] }) {
  return coverFn({ data: cover })
}
export function loadNewsletterWidgets() {
  return loadWidgetsFn()
}
export function saveNewsletterWidgetLayout(layout: WidgetLayout) {
  return saveWidgetsFn({ data: layout })
}
export function loadNewsletterOverview() {
  return overviewFn()
}
