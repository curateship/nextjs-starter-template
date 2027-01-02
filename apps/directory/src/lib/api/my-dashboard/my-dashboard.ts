import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import type { AccountMenu } from "@/lib/my-dashboard/entries"
import { isAdmin } from "@/server/auth/security"
import { adminGet, userGet } from "@/server/guards"
import { businessOf, myFrame, type MyBusiness, type MyFrame } from "@/server/my-dashboard/frame"
import { readHelpPage, type HelpPage } from "@/server/my-dashboard/help"
import { noticeLinks } from "@/server/my-dashboard/notices"
import { siteSummary, type SiteSummary } from "@/server/my-dashboard/site-summary"
import { dashboardSiteId } from "@/server/my-dashboard/who"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

import { createErrorMessage } from "../error-message"

export type { HelpPage, MyBusiness, MyFrame, SiteSummary }

export const getMyDashboardErrorMessage = createErrorMessage({}, "This page could not be loaded. Please try again.")

const myFrameFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(({ context }): Promise<MyFrame> => myFrame(context.user))

/** The left list's entries for the signed-in member, and the business they look after. */
export function loadMyFrame() {
  return myFrameFn()
}

const accountMenuFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }): Promise<AccountMenu> => {
    const siteId = await dashboardSiteId(context.user)
    return {
      ownsBusiness: siteId !== null && (await businessOf(context.user.id, siteId)) !== null,
      runsSite: isAdmin(context.user),
    }
  })

/** Whether the account menu on the public pages has My business in it, and Site dashboard. */
export function loadAccountMenu() {
  return accountMenuFn()
}

const helpFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }): Promise<HelpPage | null> => {
    const siteId = await dashboardSiteId(context.user)
    return siteId ? readHelpPage(siteId) : null
  })

/** The Help page the admin wrote, or null while there is none. */
export function loadHelpPage() {
  return helpFn()
}

const siteSummaryFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<SiteSummary> => siteSummary(await workspaceIdForRequest(context.user.id)))

/** The admin's one page: what waits on each dashboard, and the last 30 days. Admin only, and the site the admin has open. */
export function loadSiteSummary() {
  return siteSummaryFn()
}

const noticeLinksFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ ids: z.array(z.string().min(1).max(36)).max(100) }))
  .handler(({ data, context }) => noticeLinks(context.user.id, data.ids))

/** Where each of these notices in the bell goes. One that is not the reader's own is left out. */
export function loadNoticeLinks(ids: string[]) {
  return noticeLinksFn({ data: { ids } })
}
