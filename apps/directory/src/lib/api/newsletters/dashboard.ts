import { createServerFn } from "@tanstack/react-start"

import { adminGet, adminPost } from "@/server/guards"
import {
  getNewsletterPage,
  newsletterCounts,
  newsletterOverview,
  type NewsletterCounts,
  type NewsletterOverview,
} from "@/server/newsletters/dashboard"
import { newsletterNeeds, type NewsletterNeed } from "@/server/newsletters/needs"
import { startNewsletters } from "@/server/newsletters/start"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

export type { NewsletterCounts, NewsletterNeed, NewsletterOverview }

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
export function loadNewsletterOverview() {
  return overviewFn()
}
