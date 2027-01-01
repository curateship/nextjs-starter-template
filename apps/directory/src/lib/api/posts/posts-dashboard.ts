import { createServerFn } from "@tanstack/react-start"

import { adminGet } from "@/server/guards"
import {
  getPostsPage,
  postsOverview,
  postsSectionCounts,
  type PostMove,
  type PostsOverview,
  type PostsSectionCounts,
} from "@/server/posts/posts-dashboard"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

export type { PostMove, PostsOverview, PostsSectionCounts }

/**
 * The Posts dashboard's own records (task posts/01, Part 1): its left page, its
 * rows and Overview. Every one is admin only and the site's own. The posts
 * themselves come from `posts.ts`, and what stands around them from `setup.ts`.
 */

const loadPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => getPostsPage(await workspaceIdForRequest(context.user.id)))

const loadCountsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => ({ counts: await postsSectionCounts(await workspaceIdForRequest(context.user.id)) }))

const overviewFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<PostsOverview> => postsOverview(await workspaceIdForRequest(context.user.id)))

export function loadPostsDashboardPage() {
  return loadPageFn()
}
/** The counts again, after something changed one of them. */
export function loadPostsCounts() {
  return loadCountsFn()
}
export function loadPostsOverview() {
  return overviewFn()
}
