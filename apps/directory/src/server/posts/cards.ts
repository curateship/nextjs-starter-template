import { and, asc, desc, eq, inArray, isNotNull, sql, type SQL } from "drizzle-orm"

import { readListingTypeColor } from "@/lib/directory/listing-types"
import { formatUtcDate } from "@/lib/format/format-time"
import { readVideoLink } from "@/lib/notes/video-links"
import { postSummaryOr } from "@/lib/posts/first-sentence"
import { POST_TAG_DAYS, type PostCard, type PostTag } from "@/lib/posts/post-card"
import { siteDay } from "@/lib/posts/site-day"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { readPageVisibility } from "@/server/content/pages"
import { categories, categoryRelationships } from "@/server/directory/schema"
import { siteTimeZone } from "@/server/directory/settings"
import { postViewTotals } from "@/server/posts/addresses"
import { postCategoryPins, postKinds, sitePosts, POST_CONTENT_TYPE } from "@/server/posts/schema"

/**
 * A post as a card in a list, and the one rule for which posts a visitor may
 * see: published, on this site.
 *
 * Its own file so the directory's category page can show posts without the
 * directory's public reads and the posts reads importing each other.
 */

export type PublicPostCard = PostCard

/**
 * The columns a card is made from, named one by one. A post's row also holds
 * the change waiting for Update (`pending`), which no visitor may be sent, so
 * nothing public ever selects the whole row.
 */
export const postCardColumns = {
  id: sitePosts.id,
  title: sitePosts.title,
  cardTitle: sitePosts.cardTitle,
  slug: sitePosts.slug,
  summary: sitePosts.summary,
  firstSentence: sitePosts.firstSentence,
  coverImage: sitePosts.coverImage,
  coverVideo: sitePosts.coverVideo,
  coverFocusX: sitePosts.coverFocusX,
  coverFocusY: sitePosts.coverFocusY,
  kindId: sitePosts.kindId,
  publishedAt: sitePosts.publishedAt,
  revisedAt: sitePosts.revisedAt,
  readMinutes: sitePosts.readMinutes,
}

export type PostCardRow = {
  [Column in keyof typeof postCardColumns]: (typeof postCardColumns)[Column]["_"]["notNull"] extends true
    ? (typeof postCardColumns)[Column]["_"]["data"]
    : (typeof postCardColumns)[Column]["_"]["data"] | null
}

/** Published, on this site. The whole of what a visitor may read. */
export function publishedPostsOnSite(siteId: string) {
  return and(eq(sitePosts.workspaceId, siteId), eq(sitePosts.status, "published"))
}

/** Newest first, with the id breaking ties so pages never overlap. */
export const newestPostsFirst = [desc(sitePosts.publishedAt), asc(sitePosts.id)]

/**
 * Whether a post is featured on this day of the site's, for the database: the
 * same rule as `isFeaturedOn` in `lib/posts/post-featured.ts`. Worked out when
 * a page is read, so nothing has to run at midnight to end one.
 */
export function featuredOnDay(day: string): SQL<boolean> {
  const yearDay = day.slice(5)
  return sql<boolean>`(${sitePosts.featured} AND CASE
    WHEN ${sitePosts.featuredFromDay} IS NOT NULL AND ${sitePosts.featuredToDay} IS NOT NULL THEN CASE
      WHEN ${sitePosts.featuredFromDay} <= ${sitePosts.featuredToDay}
        THEN ${yearDay} BETWEEN ${sitePosts.featuredFromDay} AND ${sitePosts.featuredToDay}
      ELSE ${yearDay} >= ${sitePosts.featuredFromDay} OR ${yearDay} <= ${sitePosts.featuredToDay} END
    ELSE ${sitePosts.featuredUntil} IS NULL OR ${sitePosts.featuredUntil} >= ${day}::date END)`
}

/**
 * Featured posts first, newest first among themselves, then the rest newest
 * first. With no post featured this is exactly `newestPostsFirst`. Only the
 * Posts page, a kind's page and a front page row read it. A category page, the
 * feed and "More to read" stay newest first.
 */
export function featuredPostsFirst(day: string) {
  return [desc(featuredOnDay(day)), ...newestPostsFirst]
}

/** "New" for a week after it goes out, then "Updated" for a week after an Update that was not a small fix. */
function tagOf(row: Pick<PostCardRow, "revisedAt">, publishedAt: Date, at: Date): PostTag | null {
  const recent = (moment: Date) => at.getTime() - moment.getTime() < POST_TAG_DAYS * 24 * 60 * 60 * 1000
  if (recent(publishedAt)) return "new"
  return row.revisedAt && row.revisedAt > publishedAt && recent(row.revisedAt) ? "updated" : null
}

/** "Sep 17, 2026" by the site's own clock. */
export function siteDayText(timeZone: string, at: Date): string {
  return formatUtcDate(siteDay(timeZone, at))
}

/**
 * A list's rows as cards, with the kinds and the categories read in one query
 * each rather than one per card.
 */
export async function postCards(
  siteId: string,
  posts: PostCardRow[],
  database: CustomShellDb,
  at: Date = now()
): Promise<PublicPostCard[]> {
  if (posts.length === 0) return []
  const kindIds = [...new Set(posts.flatMap((post) => post.kindId ?? []))]
  const [timeZone, filed, kinds] = await Promise.all([
    siteTimeZone(siteId, database),
    database
      .select({
        contentId: categoryRelationships.contentId,
        name: categories.name,
        slug: categories.slug,
        photo: categories.featuredImage,
      })
      .from(categoryRelationships)
      .innerJoin(categories, eq(categories.id, categoryRelationships.categoryId))
      .where(
        and(
          eq(categoryRelationships.workspaceId, siteId),
          eq(categoryRelationships.contentType, POST_CONTENT_TYPE),
          inArray(
            categoryRelationships.contentId,
            posts.map((post) => post.id)
          )
        )
      )
      // Primary first, so the first row for a post is the one it is shown under
      // and the rest are its other categories.
      .orderBy(desc(categoryRelationships.isPrimary), asc(categories.name)),
    kindIds.length
      ? database
          .select({ id: postKinds.id, name: postKinds.name, slug: postKinds.slug, color: postKinds.color })
          .from(postKinds)
          .where(and(eq(postKinds.workspaceId, siteId), inArray(postKinds.id, kindIds)))
      : [],
  ])

  const category = new Map<string, { name: string; slug: string }>()
  const photo = new Map<string, string>()
  for (const row of filed) {
    if (!category.has(row.contentId)) category.set(row.contentId, { name: row.name, slug: row.slug })
    if (row.photo && !photo.has(row.contentId)) photo.set(row.contentId, row.photo)
  }
  const kindById = new Map(
    kinds.map((kind) => [kind.id, { name: kind.name, slug: kind.slug, color: readListingTypeColor(kind.color) }])
  )
  return posts.map((post) => {
    // The database refuses a published post with no date. Only the admin's
    // look at a draft gets here without one.
    const publishedAt = post.publishedAt ?? at
    const still = post.coverVideo ? (readVideoLink(post.coverVideo)?.stillUrl ?? "") : ""
    return {
      id: post.id,
      title: post.cardTitle || post.title,
      slug: post.slug,
      summary: postSummaryOr(post.summary, post.firstSentence),
      coverImage: post.coverImage || still || (photo.get(post.id) ?? ""),
      // The dot was put on the post's own photo, so a borrowed one keeps its middle.
      coverFocus: post.coverImage ? { x: post.coverFocusX, y: post.coverFocusY } : { x: 50, y: 50 },
      publishedAt,
      publishedOn: siteDayText(timeZone, publishedAt),
      readMinutes: post.readMinutes,
      kind: post.kindId ? (kindById.get(post.kindId) ?? null) : null,
      category: category.get(post.id) ?? null,
      tag: tagOf(post, publishedAt, at),
    }
  })
}

/**
 * Whether this visitor may open the Posts page: "everyone" when it is open to
 * all, "members" when it is kept for members and they are signed in, and null
 * otherwise. `isSignedIn` is only asked in the members case. The same shape as
 * `eventsAccessFor`, for the same reason: a home page row of posts leads to
 * that page, so it is left off when the page is shut.
 */
export async function postsAccessFor(
  siteId: string,
  isSignedIn: () => Promise<boolean>,
  database: CustomShellDb = db
): Promise<"everyone" | "members" | null> {
  const visibility = await readPageVisibility(siteId, "/posts", database)
  if (visibility === "everyone") return "everyone"
  if (visibility === "members" && (await isSignedIn())) return "members"
  return null
}

/**
 * Whether posts may appear in places anyone can read without signing in: the
 * sitemap, search, the feed and category pages. Only when the Posts page is
 * open to everyone. A Posts page switched off or kept for members is not
 * advertised.
 */
export async function postsArePublic(siteId: string, database: CustomShellDb = db): Promise<boolean> {
  return (await readPageVisibility(siteId, "/posts", database)) === "everyone"
}

/** The ids of the posts filed under one category, as a subquery. */
export function postIdsInCategory(siteId: string, categoryId: string, database: CustomShellDb) {
  return database
    .select({ id: categoryRelationships.contentId })
    .from(categoryRelationships)
    .where(
      and(
        eq(categoryRelationships.workspaceId, siteId),
        eq(categoryRelationships.contentType, POST_CONTENT_TYPE),
        eq(categoryRelationships.categoryId, categoryId)
      )
    )
}

/** What a front page row of posts shows. */
export type PostsRowPick =
  /** Every published post, or one category's. Most read counts the last 7 days, and posts with no views fill the end. */
  | { from: "all"; order: "newest" | "most-read"; categoryId: string | null }
  /** Exactly these posts in this order. One that is not published leaves a gap that closes by itself. */
  | { from: "picked"; postIds: string[] }
  /** One series, its parts in order. */
  | { from: "series"; seriesId: string }

/**
 * The posts for a front page row. A post kept off the home page is in none of
 * them, except a row where the admin picked that post by hand. A featured post
 * outside the row's category stays out of it, because the row is about that
 * category.
 */
export async function frontPageRowPosts(
  siteId: string,
  limit: number,
  pick: PostsRowPick,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<PublicPostCard[]> {
  if (pick.from === "picked") {
    if (!pick.postIds.length) return []
    const rows = await database
      .select(postCardColumns)
      .from(sitePosts)
      .where(and(publishedPostsOnSite(siteId), inArray(sitePosts.id, pick.postIds)))
    const byId = new Map(rows.map((row) => [row.id, row]))
    return postCards(
      siteId,
      pick.postIds.flatMap((id) => byId.get(id) ?? []).slice(0, limit),
      database,
      at
    )
  }

  const shown = and(publishedPostsOnSite(siteId), eq(sitePosts.keepOffHome, false))
  if (pick.from === "series") {
    const rows = await database
      .select(postCardColumns)
      .from(sitePosts)
      .where(and(shown, eq(sitePosts.seriesId, pick.seriesId)))
      .orderBy(asc(sitePosts.seriesPosition), asc(sitePosts.id))
      .limit(limit)
    return postCards(siteId, rows, database, at)
  }

  const where = and(
    shown,
    pick.categoryId ? inArray(sitePosts.id, postIdsInCategory(siteId, pick.categoryId, database)) : undefined
  )
  if (pick.order === "most-read") {
    const week = postViewTotals(siteId, 7, database, at)
    const rows = await database
      .select(postCardColumns)
      .from(sitePosts)
      .leftJoin(week, eq(week.postId, sitePosts.id))
      .where(where)
      .orderBy(sql`coalesce(${week.views}, 0) DESC`, ...newestPostsFirst)
      .limit(limit)
    return postCards(siteId, rows, database, at)
  }
  const rows = await database
    .select(postCardColumns)
    .from(sitePosts)
    .where(where)
    .orderBy(...featuredPostsFirst(siteDay(await siteTimeZone(siteId, database), at)))
    .limit(limit)
  return postCards(siteId, rows, database, at)
}

/**
 * The published posts filed under one category, for its page: the pinned one
 * first, then the newest, and how many there are in all.
 */
export async function publicPostsInCategory(
  siteId: string,
  categoryId: string,
  limit: number,
  database: CustomShellDb = db
): Promise<{ posts: PublicPostCard[]; total: number }> {
  const where = and(
    publishedPostsOnSite(siteId),
    inArray(sitePosts.id, postIdsInCategory(siteId, categoryId, database))
  )
  const [rows, [count]] = await Promise.all([
    database
      .select(postCardColumns)
      .from(sitePosts)
      .leftJoin(
        postCategoryPins,
        and(eq(postCategoryPins.postId, sitePosts.id), eq(postCategoryPins.categoryId, categoryId))
      )
      .where(where)
      .orderBy(desc(isNotNull(postCategoryPins.postId)), ...newestPostsFirst)
      .limit(limit),
    database
      .select({ total: sql<number>`count(*)::int` })
      .from(sitePosts)
      .where(where),
  ])
  return { posts: await postCards(siteId, rows, database), total: count?.total ?? 0 }
}
