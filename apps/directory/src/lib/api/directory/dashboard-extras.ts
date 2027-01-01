import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { coverImagesSchema, coverSchema } from "@/lib/notes/page-cover"
import { readPageVisibility } from "@/server/content/pages"
import { setCoverEverywhere } from "@/server/directory/dashboard-pages"
import { adminGet, adminPost } from "@/server/guards"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

/** What the eight content dashboards share: one cover for all of them, and whether a dashboard's public page is off. */

/** The public pages with a dashboard of their own. Each can be switched off in Admin, Pages. */
const DASHBOARD_PAGES = ["/directory", "/events", "/jobs", "/posts", "/real-estate", "/people", "/city-tracker"] as const
export type DashboardPagePath = (typeof DASHBOARD_PAGES)[number]

const coverFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ coverUrl: coverSchema, coverImages: coverImagesSchema }))
  .handler(async ({ data, context }) =>
    setCoverEverywhere(await workspaceIdForRequest(context.user.id), {
      coverUrl: data.coverUrl || null,
      coverImages: data.coverImages,
    })
  )

const pageOffFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ path: z.enum(DASHBOARD_PAGES) }))
  .handler(
    async ({ data, context }) =>
      (await readPageVisibility(await workspaceIdForRequest(context.user.id), data.path)) === "off"
  )

export function saveCoverEverywhere(cover: { coverUrl: string | null; coverImages: string[] }) {
  return coverFn({ data: cover })
}

/** True while the page is switched off, so visitors see nothing the dashboard lists. */
export function loadPageOff(path: DashboardPagePath) {
  return pageOffFn({ data: { path } })
}
