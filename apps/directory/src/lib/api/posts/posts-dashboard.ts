import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { type WidgetLayout, widgetSizeFields } from "@/lib/admin-dashboard/overview-widgets"
import { PAGE_MAX_LENGTH } from "@/lib/notes/page-body"
import { coverImagesSchema, coverSchema } from "@/lib/notes/page-cover"
import { POSTS_PAGE_ERRORS } from "@/lib/posts/posts-dashboard-page"
import { POSTS_LIST_SECTIONS } from "@/lib/posts/posts-dashboard-search"
import { adminGet, adminPost } from "@/server/guards"
import {
  getPostsPage,
  getPostsWidgets,
  postsOverview,
  postsPageBlocks,
  savePostsPageBody,
  savePostsSections,
  savePostsWidgets,
  setPostsPageCover,
  setPostsPageLock,
  type PostMove,
  type PostsOverview,
  type PostsPageBlocks,
  type PostsSectionCounts,
  type PostsSections,
} from "@/server/posts/posts-dashboard"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

import { createErrorMessage } from "../error-message"

export type { PostMove, PostsOverview, PostsPageBlocks, PostsSectionCounts, PostsSections }

/**
 * The Posts dashboard's own records (task posts/01, Part 1): its left page, its
 * rows and Overview. Every one is admin only and the site's own. The posts
 * themselves come from `posts.ts`, and what stands around them from `setup.ts`.
 */

export const getPostsDashboardErrorMessage = createErrorMessage(
  {
    [POSTS_PAGE_ERRORS.tooLong]: POSTS_PAGE_ERRORS.tooLong,
    [POSTS_PAGE_ERRORS.locked]: POSTS_PAGE_ERRORS.locked,
  },
  "That did not work. Please try again."
)

const loadPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => getPostsPage(await workspaceIdForRequest(context.user.id)))

const loadBlocksFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<PostsPageBlocks> => postsPageBlocks(await workspaceIdForRequest(context.user.id)))

const sectionSchema = z.array(z.enum(POSTS_LIST_SECTIONS as [string, ...string[]])).max(POSTS_LIST_SECTIONS.length)

const saveSectionsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ hidden: sectionSchema, order: sectionSchema }))
  .handler(async ({ data, context }) =>
    savePostsSections(await workspaceIdForRequest(context.user.id), data as PostsSections)
  )

const savePageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ body: z.string().max(PAGE_MAX_LENGTH) }))
  .handler(async ({ data, context }) => savePostsPageBody(await workspaceIdForRequest(context.user.id), data.body))

const lockPageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ locked: z.boolean() }))
  .handler(async ({ data, context }) => setPostsPageLock(await workspaceIdForRequest(context.user.id), data.locked))

const coverFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ coverUrl: coverSchema, coverImages: coverImagesSchema }))
  .handler(async ({ data, context }) =>
    setPostsPageCover(await workspaceIdForRequest(context.user.id), {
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
  .handler(async ({ context }): Promise<WidgetLayout> => getPostsWidgets(await workspaceIdForRequest(context.user.id)))

const saveWidgetsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ top: rowSchema, bottom: rowSchema, ...widgetSizeFields }))
  .handler(
    async ({ data, context }): Promise<WidgetLayout> => savePostsWidgets(await workspaceIdForRequest(context.user.id), data)
  )

const overviewFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<PostsOverview> => postsOverview(await workspaceIdForRequest(context.user.id)))

export function loadPostsDashboardPage() {
  return loadPageFn()
}
/** The counts and the left page's blocks again, after something changed one of them. */
export function loadPostsPageBlocks() {
  return loadBlocksFn()
}
export function savePostsDashboardSections(sections: PostsSections) {
  return saveSectionsFn({ data: sections })
}
export function savePostsDashboardPage(body: string) {
  return savePageFn({ data: { body } })
}
export function lockPostsDashboardPage(locked: boolean) {
  return lockPageFn({ data: { locked } })
}
export function setPostsDashboardCover(cover: { coverUrl: string | null; coverImages: string[] }) {
  return coverFn({ data: cover })
}
export function loadPostsWidgets() {
  return loadWidgetsFn()
}
export function savePostsWidgetLayout(layout: WidgetLayout) {
  return saveWidgetsFn({ data: layout })
}
export function loadPostsOverview() {
  return overviewFn()
}
