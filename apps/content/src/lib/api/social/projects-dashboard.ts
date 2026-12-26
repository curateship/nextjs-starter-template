import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { type WidgetLayout, widgetSizeFields } from "@/lib/admin-dashboard/overview-widgets"
import { PAGE_MAX_LENGTH } from "@/lib/notes/page-body"
import { coverImagesSchema, coverSchema } from "@/lib/notes/page-cover"
import { PROJECTS_PAGE_ERRORS } from "@/lib/social/projects-dashboard-page"
import { PROJECTS_LIST_SECTIONS } from "@/lib/social/projects-dashboard-search"
import { adminGet, adminPost } from "@/server/guards"
import { readResults, type ResultsDays, type ResultsRow } from "@/server/social/results"
import { LAST_PAGE_HREF_MAX, type LastProjectsPage } from "@/lib/content-app/last-projects-page"
import {
  forgetLastProjectsPage,
  getProjectsPageAndSections,
  readLastProjectsPage,
  saveLastProjectsPage,
  getProjectsWidgets,
  listPostsNeedingYou,
  saveProjectsPageBody,
  saveProjectsSections,
  saveProjectsWidgets,
  setCommentingPausedEverywhere,
  setProjectsPageCover,
  setProjectsPageLock,
  type CommentingState,
  type PostsNeedingYou,
  type ProjectsSections,
} from "@/server/social/projects-dashboard"
import { COMMENTING_NETWORKS, type CommentingNetwork } from "@/lib/social/sides"

import { createErrorMessage } from "../error-message"

export type { CommentingState, PostsNeedingYou, ProjectsSections }

/**
 * The Projects dashboard's own records (Tyler, 12 Nov 2026): each person's
 * left page and Overview layout, and the posts that need them. Every one is
 * admin only and the signed-in person's own.
 */

export const getProjectsDashboardErrorMessage = createErrorMessage(
  {
    [PROJECTS_PAGE_ERRORS.tooLong]: PROJECTS_PAGE_ERRORS.tooLong,
    [PROJECTS_PAGE_ERRORS.locked]: PROJECTS_PAGE_ERRORS.locked,
  },
  "Something went wrong with the Projects dashboard. Check your connection and try again."
)

const loadPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => getProjectsPageAndSections(context.user.id))

const sectionSchema = z.array(z.enum(PROJECTS_LIST_SECTIONS as [string, ...string[]])).max(PROJECTS_LIST_SECTIONS.length)

const saveSectionsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ hidden: sectionSchema, order: sectionSchema }))
  .handler(async ({ data, context }) => saveProjectsSections(context.user.id, data as ProjectsSections))

const savePageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ body: z.string().max(PAGE_MAX_LENGTH) }))
  .handler(async ({ data, context }) => saveProjectsPageBody(context.user.id, data.body))

const lockPageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ locked: z.boolean() }))
  .handler(async ({ data, context }) => setProjectsPageLock(context.user.id, data.locked))

const coverFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ coverUrl: coverSchema, coverImages: coverImagesSchema }))
  .handler(async ({ data, context }) => setProjectsPageCover(context.user.id, data))

const rowSchema = z.object({
  columns: z.number().int().min(0).max(4),
  spots: z.array(z.string().max(80).nullable()).max(4),
})

const loadWidgetsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<WidgetLayout> => getProjectsWidgets(context.user.id))

const saveWidgetsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ top: rowSchema, bottom: rowSchema, ...widgetSizeFields }))
  .handler(async ({ data, context }): Promise<WidgetLayout> => saveProjectsWidgets(context.user.id, data))

const resultsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ days: z.union([z.literal(7), z.literal(30)]) }))
  .handler(async ({ context, data }): Promise<ResultsRow[]> => readResults(context.user.id, data.days))

/** What went out on each project and network in the last 7 or 30 days, with its likes and replies, for Overview's Results. */
export function loadResults(days: ResultsDays) {
  return resultsFn({ data: { days } })
}

const postsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<PostsNeedingYou[]> => listPostsNeedingYou(context.user.id))

const pauseEverywhereFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ network: z.enum(COMMENTING_NETWORKS), paused: z.boolean() }))
  .handler(async ({ data, context }): Promise<CommentingNetwork[]> =>
    setCommentingPausedEverywhere(context.user.id, data.network, data.paused)
  )

/** Pauses or resumes one network's commenting on every project, from its block's ⋮. Answers with every network paused so. */
export function pauseCommentingEverywhere(network: CommentingNetwork, paused: boolean) {
  return pauseEverywhereFn({ data: { network, paused } })
}

/** The left page, the Dashboards block's hidden sections and order, and what the commenting blocks draw from. */
export function loadProjectsPage() {
  return loadPageFn()
}
export function saveProjectsPageSections(sections: ProjectsSections) {
  return saveSectionsFn({ data: sections })
}
export function saveProjectsPage(body: string) {
  return savePageFn({ data: { body } })
}
export function lockProjectsPage(locked: boolean) {
  return lockPageFn({ data: { locked } })
}
export function setProjectsPageCoverPhoto(cover: { coverUrl: string | null; coverImages: string[] }) {
  return coverFn({ data: cover })
}
export function loadProjectsWidgets() {
  return loadWidgetsFn()
}
export function saveProjectsWidgetLayout(layout: WidgetLayout) {
  return saveWidgetsFn({ data: layout })
}
/** Every project's failed posts and unsent drafts, network by network, for Overview. */
export function loadPostsNeedingYou() {
  return postsFn()
}

export type { ResultsDays, ResultsRow }

const lastPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<LastProjectsPage | null> => readLastProjectsPage(context.user.id))

const saveLastPageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({ href: z.string().max(LAST_PAGE_HREF_MAX), cameFrom: z.string().max(LAST_PAGE_HREF_MAX).nullable() })
  )
  .handler(async ({ data, context }) => saveLastProjectsPage(context.user.id, data))

const forgetLastPageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .handler(async ({ context }) => forgetLastProjectsPage(context.user.id))

/** The page Projects in the left menu goes back to, kept for every computer (coming-back.md). */
export function loadLastProjectsPage() {
  return lastPageFn()
}
export function keepLastProjectsPage(page: LastProjectsPage) {
  return saveLastPageFn({ data: page })
}
export function dropLastProjectsPage() {
  return forgetLastPageFn()
}
