import { and, asc, eq, inArray, or, sql } from "drizzle-orm"

import { cleanPostDocument, postDocumentLinks, postDocumentListingIds } from "@/lib/posts/post-blocks"
import { postFirstSentence } from "@/lib/posts/first-sentence"
import { postStageOf, type PostStage } from "@/lib/posts/post-stages"
import {
  isTimeToCheck,
  NOBODY_OPENS_DAYS,
  postGaps,
  whyPostNeedsYou,
  type PostGap,
  type PostShow,
} from "@/lib/posts/post-upkeep"
import { siteDay } from "@/lib/posts/site-day"
import type { PostContent } from "@/lib/posts/post-content"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { categoryRelationships } from "@/server/directory/schema"
import { siteTimeZone } from "@/server/directory/settings"
import { postViewTotals } from "@/server/posts/addresses"
import { brokenOwnLinks, shownListingIds } from "@/server/posts/own-links"
import { POST_CONTENT_TYPE, sitePosts } from "@/server/posts/schema"

/**
 * Which posts need an admin: Needs work, Time to check again and Nobody opens
 * (task posts/01, Parts 29, 30, 31 and 38). Read from the small columns kept
 * on every save, so no list ever opens every post's words. Only a post with a
 * change waiting has that change opened, because its amber lines are about
 * what he sees in the editor.
 */

export type PostUpkeep = {
  id: string
  title: string
  stage: PostStage
  /** A change on a published post is waiting for Update. */
  waiting: boolean
  /** Empty for a post with nothing missing, and for an Idea or a Writing one. */
  gaps: PostGap[]
  timeToCheck: boolean
  /** When it was last published, updated or checked. Null on one never published. */
  lastLooked: Date | null
  updatedAt: Date
}

/** Every Ready and Published post with what it needs, oldest looked at first. */
export async function readPostUpkeep(
  workspaceId: string,
  database: CustomShellDb = db,
  at: Date = now(),
  /** Only these posts, for a page of the list. */
  only?: string[]
): Promise<PostUpkeep[]> {
  if (only && !only.length) return []
  const [timeZone, posts, filed] = await Promise.all([
    siteTimeZone(workspaceId, database),
    database
      .select({
        id: sitePosts.id,
        title: sitePosts.title,
        status: sitePosts.status,
        stage: sitePosts.stage,
        coverImage: sitePosts.coverImage,
        coverVideo: sitePosts.coverVideo,
        summary: sitePosts.summary,
        firstSentence: sitePosts.firstSentence,
        links: sitePosts.links,
        listingIds: sitePosts.listingIds,
        pending: sitePosts.pending,
        featuredFromDay: sitePosts.featuredFromDay,
        featuredToDay: sitePosts.featuredToDay,
        publishedAt: sitePosts.publishedAt,
        revisedAt: sitePosts.revisedAt,
        checkedAt: sitePosts.checkedAt,
        updatedAt: sitePosts.updatedAt,
      })
      .from(sitePosts)
      .where(
        and(
          eq(sitePosts.workspaceId, workspaceId),
          or(eq(sitePosts.status, "published"), eq(sitePosts.stage, "ready")),
          only ? inArray(sitePosts.id, only) : undefined
        )
      )
      .orderBy(
        sql`greatest(${sitePosts.publishedAt}, ${sitePosts.revisedAt}, ${sitePosts.checkedAt}) ASC NULLS LAST`,
        asc(sitePosts.id)
      ),
    database
      .select({ postId: categoryRelationships.contentId, total: sql<number>`count(*)::int` })
      .from(categoryRelationships)
      .where(
        and(eq(categoryRelationships.workspaceId, workspaceId), eq(categoryRelationships.contentType, POST_CONTENT_TYPE))
      )
      .groupBy(categoryRelationships.contentId),
  ])
  const inCategories = new Map(filed.map((row) => [row.postId, row.total]))
  const typed = posts.map(({ pending, ...post }) => {
    const waiting = (pending ?? {}) as Partial<PostContent>
    const body = waiting.body ? cleanPostDocument(waiting.body) : null
    return {
      ...post,
      waiting: pending !== null,
      title: waiting.title ?? post.title,
      coverImage: waiting.coverImage ?? post.coverImage,
      coverVideo: waiting.coverVideo ?? post.coverVideo,
      summary: waiting.summary ?? post.summary,
      firstSentence: body ? postFirstSentence(body) : post.firstSentence,
      links: body ? postDocumentLinks(body) : post.links,
      listingIds: body ? postDocumentListingIds(body) : post.listingIds,
      categories: waiting.categoryIds?.length ?? inCategories.get(post.id) ?? 0,
    }
  })
  const [broken, shown] = await Promise.all([
    brokenOwnLinks(
      workspaceId,
      typed.flatMap((post) => post.links),
      database
    ),
    shownListingIds(workspaceId, [...new Set(typed.flatMap((post) => post.listingIds))], database),
  ])
  const today = siteDay(timeZone, at)
  return typed.map((post) => {
    const looked = [post.publishedAt, post.revisedAt, post.checkedAt].flatMap((each) => each?.getTime() ?? [])
    const lastLooked = post.publishedAt ? new Date(Math.max(...looked)) : null
    return {
      id: post.id,
      title: post.title,
      stage: postStageOf(post),
      waiting: post.waiting,
      gaps: postGaps({
        ...post,
        hiddenCards: post.listingIds.filter((id) => !shown.has(id)).length,
        brokenLinks: post.links.filter((link) => broken.has(link)).length,
      }),
      timeToCheck:
        post.status === "published" &&
        lastLooked !== null &&
        isTimeToCheck({ ...post, lastLooked: siteDay(timeZone, lastLooked) }, today),
      lastLooked,
      updatedAt: post.updatedAt,
    }
  })
}

/** Published for over 30 days, with no views in the last 30. Oldest first. */
export async function readPostsNobodyOpens(
  workspaceId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<{ id: string; title: string; publishedAt: Date }[]> {
  const month = postViewTotals(workspaceId, NOBODY_OPENS_DAYS, database, at)
  const rows = await database
    .select({ id: sitePosts.id, title: sitePosts.title, publishedAt: sitePosts.publishedAt })
    .from(sitePosts)
    .leftJoin(month, eq(month.postId, sitePosts.id))
    .where(
      and(
        eq(sitePosts.workspaceId, workspaceId),
        eq(sitePosts.status, "published"),
        sql`${sitePosts.publishedAt} < ${new Date(at.getTime() - NOBODY_OPENS_DAYS * 24 * 60 * 60 * 1000).toISOString()}::timestamptz`,
        sql`coalesce(${month.views}, 0) = 0`
      )
    )
    .orderBy(asc(sitePosts.publishedAt), asc(sitePosts.id))
  return rows.flatMap((row) => (row.publishedAt ? [{ ...row, publishedAt: row.publishedAt }] : []))
}

/**
 * The posts on the Needs you tab, in its order: at Ready first, the one left
 * longest on top, then published ones with a change waiting for Update, then
 * ones with something missing, then ones due a look.
 */
export function postsNeedingYou(posts: readonly PostUpkeep[]): string[] {
  const needing = posts.filter((post) => whyPostNeedsYou(post).length > 0)
  const up = needing.filter((post) => post.stage === "published")
  return [
    ...needing
      .filter((post) => post.stage === "ready")
      .sort((a, b) => a.updatedAt.getTime() - b.updatedAt.getTime()),
    ...up.filter((post) => post.waiting),
    ...up.filter((post) => !post.waiting && post.gaps.length),
    ...up.filter((post) => !post.waiting && !post.gaps.length),
  ].map(({ id }) => id)
}

/** The posts one of the Filter's Show choices keeps, in the order they are worth looking at. */
export async function postsToShow(
  workspaceId: string,
  show: PostShow,
  database: CustomShellDb = db,
  at: Date = now(),
  /** Every post's upkeep, when the caller has read it already. */
  read?: PostUpkeep[]
): Promise<string[]> {
  if (show === "nobody-opens") {
    return (await readPostsNobodyOpens(workspaceId, database, at)).map(({ id }) => id)
  }
  const posts = read ?? (await readPostUpkeep(workspaceId, database, at))
  return posts.filter((post) => (show === "needs-work" ? post.gaps.length : post.timeToCheck)).map(({ id }) => id)
}

/** What the open post's words point at that readers can't reach, for its amber lines and the look at a draft. */
export async function unreachableIn(
  workspaceId: string,
  body: PostContent["body"],
  database: CustomShellDb = db
): Promise<{ hiddenListingIds: string[]; brokenLinks: string[] }> {
  const ids = postDocumentListingIds(body)
  const links = postDocumentLinks(body)
  const [shown, broken] = await Promise.all([
    shownListingIds(workspaceId, ids, database),
    brokenOwnLinks(workspaceId, links, database),
  ])
  return { hiddenListingIds: ids.filter((id) => !shown.has(id)), brokenLinks: links.filter((link) => broken.has(link)) }
}
