import { and, eq, ilike, inArray } from "drizzle-orm"

import { siteSearchPattern } from "@/lib/pages/site-search"
import { aboutText, bodyText, duringWindow, filedUnderCategory, found, idsIn, newSince, notThese, reasons, type PlaceSource } from "@/server/newsletters/sources/shared"
import { newestPostsFirst, postCardColumns, postCards, publishedPostsOnSite } from "@/server/posts/cards"
import { postKinds, POST_CONTENT_TYPE, sitePosts } from "@/server/posts/schema"

/** Posts newest first. The front page's own reader is not used: it puts featured posts on top and drops some. */
export const postsSource: PlaceSource = {
  pages: ["/posts"],

  async find({ narrow, window, limit, leaveOut, used, only, words }, context) {
    const { site, database, at } = context
    const rows = await database
      .select({ ...postCardColumns, body: sitePosts.body })
      .from(sitePosts)
      .where(
        and(
          publishedPostsOnSite(site.id),
          duringWindow(sitePosts.publishedAt, window),
          narrow.kind ? eq(sitePosts.kindId, narrow.kind) : undefined,
          narrow.category ? filedUnderCategory(POST_CONTENT_TYPE, sitePosts.id, narrow.category, context) : undefined,
          only ? inArray(sitePosts.id, [...only]) : undefined,
          words ? ilike(sitePosts.title, siteSearchPattern(words)) : undefined,
          notThese(sitePosts.id, idsIn("posts", leaveOut, used))
        )
      )
      .orderBy(...newestPostsFirst)
      .limit(limit)
    const bodies = new Map(rows.map((row) => [row.id, row.body]))
    return (await postCards(site.id, rows, database, at)).map((post) =>
      found(
        {
          block: "posts",
          id: post.id,
          name: post.title,
          path: `/posts/${post.slug}`,
          photo: post.coverImage,
          facts: [post.kind?.name ?? post.category?.name ?? "", post.readMinutes ? `${post.readMinutes} min read` : ""],
          own: post.summary,
          about: aboutText(post.summary, bodyText(bodies.get(post.id))),
          why: newSince(window),
          stamp: post.title,
        },
        context
      )
    )
  },

  async gone(ids, { site, database }) {
    const rows = await database
      .select({ id: sitePosts.id })
      .from(sitePosts)
      .where(and(eq(sitePosts.workspaceId, site.id), inArray(sitePosts.id, ids)))
    return reasons(ids, rows, () => "was taken down")
  },

  async seeAll({ kind }, { site, database }) {
    if (!kind) return "/posts"
    const [row] = await database
      .select({ slug: postKinds.slug })
      .from(postKinds)
      .where(and(eq(postKinds.workspaceId, site.id), eq(postKinds.id, kind)))
      .limit(1)
    return row ? `/posts/kind/${row.slug}` : "/posts"
  },
}
