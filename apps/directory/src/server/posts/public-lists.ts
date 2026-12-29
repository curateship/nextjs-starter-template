import { and, asc, eq, exists, ilike, inArray, or, sql, type SQL } from "drizzle-orm"

import { readListingTypeColor, type ListingTypeColor } from "@/lib/directory/listing-types"
import { siteSearchPattern } from "@/lib/pages/site-search"
import type { PostLook } from "@/lib/posts/post-settings"
import { postsPageName } from "@/lib/posts/post-settings"
import { POSTS_PAGE_SIZE, type PublicPostSort } from "@/lib/posts/post-sort"
import { siteDay } from "@/lib/posts/site-day"
import type { SitemapEntry } from "@/server/app-options"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import type { PublicSite, VisitorSite } from "@/server/directory/public"
import { cachedPublicDirectoryRead } from "@/server/directory/public-cache"
import { categories, categoryRelationships } from "@/server/directory/schema"
import { siteTimeZone } from "@/server/directory/settings"
import { postViewTotals } from "@/server/posts/addresses"
import {
  featuredPostsFirst,
  newestPostsFirst,
  postCardColumns,
  postCards,
  postIdsInCategory,
  postsArePublic,
  publishedPostsOnSite,
  type PublicPostCard,
} from "@/server/posts/cards"
import { POST_CONTENT_TYPE, postKinds, postSeries, sitePosts } from "@/server/posts/schema"
import { readPostSettings } from "@/server/posts/settings"

/**
 * The lists of posts readers see: the Posts page, a kind's page and a series'
 * page (task posts/01, Parts 6, 50 to 53 and 55). Every one selects published
 * posts only, names its columns, and follows the Posts page's own switch,
 * which the endpoint checks before any of these run.
 */

/** A choice in the band at the top. Only what has a published post is offered. */
export type PostFilterChoice = { name: string; slug: string }

export type PublicPostsPage = {
  site: PublicSite
  /** What this site calls its Posts page, and the line under it. */
  pageName: string
  pageLine: string
  look: PostLook
  /** Draw the first post large: switched on, the first page, and nothing searched, picked or re-sorted. */
  lead: boolean
  posts: PublicPostCard[]
  total: number
  page: number
  pageSize: number
  categories: PostFilterChoice[]
  kinds: PostFilterChoice[]
  /** On a kind's own page. */
  kind: (PostFilterChoice & { color: ListingTypeColor }) | null
}

export type PublicPostsQuery = {
  page?: number
  q?: string
  /** A category's address. One this site does not have finds nothing. */
  category?: string
  kind?: string
  sort?: PublicPostSort
}

/** A post whose title, summary, words or captions hold what was typed. */
export function postMatches(query: string): SQL | undefined {
  const pattern = siteSearchPattern(query)
  // `strict`, because the default way of walking a tree visits a list twice.
  const said = sql<string>`jsonb_path_query_array(${sitePosts.body},
    'strict $.** ? (@.type == "text" || exists (@.caption) || exists (@.label)).*')::text`
  return or(ilike(sitePosts.title, pattern), ilike(sitePosts.summary, pattern), ilike(said, pattern))
}

async function filterChoices(siteId: string, database: CustomShellDb) {
  const [filed, kinds] = await Promise.all([
    database
      .selectDistinct({ name: categories.name, slug: categories.slug })
      .from(categories)
      .innerJoin(
        categoryRelationships,
        and(
          eq(categoryRelationships.categoryId, categories.id),
          eq(categoryRelationships.workspaceId, siteId),
          eq(categoryRelationships.contentType, POST_CONTENT_TYPE)
        )
      )
      .innerJoin(sitePosts, and(eq(sitePosts.id, categoryRelationships.contentId), publishedPostsOnSite(siteId)))
      .where(eq(categories.workspaceId, siteId))
      .orderBy(asc(categories.name)),
    database
      .select({ name: postKinds.name, slug: postKinds.slug })
      .from(postKinds)
      .where(
        and(
          eq(postKinds.workspaceId, siteId),
          exists(
            database
              .select({ id: sitePosts.id })
              .from(sitePosts)
              .where(and(publishedPostsOnSite(siteId), eq(sitePosts.kindId, postKinds.id)))
          )
        )
      )
      .orderBy(asc(postKinds.displayOrder), asc(postKinds.name)),
  ])
  return { categories: filed, kinds }
}

async function readPublicPostsUncached(
  site: VisitorSite,
  query: PublicPostsQuery,
  database: CustomShellDb
): Promise<PublicPostsPage> {
  const page = query.page ?? 1
  const words = query.q?.trim() ?? ""
  const at = now()
  const [settings, choices, timeZone, [category], [kind]] = await Promise.all([
    readPostSettings(site.id, database),
    filterChoices(site.id, database),
    siteTimeZone(site.id, database),
    query.category
      ? database
          .select({ id: categories.id })
          .from(categories)
          .where(and(eq(categories.workspaceId, site.id), eq(categories.slug, query.category)))
          .limit(1)
      : [],
    query.kind
      ? database
          .select({ id: postKinds.id, name: postKinds.name, slug: postKinds.slug, color: postKinds.color })
          .from(postKinds)
          .where(and(eq(postKinds.workspaceId, site.id), eq(postKinds.slug, query.kind)))
          .limit(1)
      : [],
  ])

  const where = and(
    publishedPostsOnSite(site.id),
    words ? postMatches(words) : undefined,
    query.category
      ? category
        ? inArray(sitePosts.id, postIdsInCategory(site.id, category.id, database))
        : sql`false`
      : undefined,
    query.kind ? (kind ? eq(sitePosts.kindId, kind.id) : sql`false`) : undefined
  )
  const views = postViewTotals(site.id, 30, database, at)
  const base = database.select(postCardColumns).from(sitePosts)
  const offset = (page - 1) * POSTS_PAGE_SIZE
  const [rows, [countRow]] = await Promise.all([
    query.sort === "most-read"
      ? base
          .leftJoin(views, eq(views.postId, sitePosts.id))
          .where(where)
          .orderBy(sql`coalesce(${views.views}, 0) DESC`, ...newestPostsFirst)
          .limit(POSTS_PAGE_SIZE)
          .offset(offset)
      : base
          .where(where)
          .orderBy(...featuredPostsFirst(siteDay(timeZone, at)))
          .limit(POSTS_PAGE_SIZE)
          .offset(offset),
    database
      .select({ total: sql<number>`count(*)::int` })
      .from(sitePosts)
      .where(where),
  ])
  return {
    site: { name: site.name, url: site.url },
    pageName: postsPageName(settings),
    pageLine: settings.pageLine,
    look: settings.look,
    lead: settings.lead && page === 1 && !words && !query.category && !query.kind && query.sort !== "most-read",
    posts: await postCards(site.id, rows, database, at),
    total: countRow?.total ?? 0,
    page,
    pageSize: POSTS_PAGE_SIZE,
    ...choices,
    kind: kind ? { name: kind.name, slug: kind.slug, color: readListingTypeColor(kind.color) } : null,
  }
}

/** One page of a site's published posts: featured first, then newest first, unless asked for the most read. */
export function readPublicPosts(
  site: VisitorSite,
  query: PublicPostsQuery = {},
  database: CustomShellDb = db
): Promise<PublicPostsPage> {
  return cachedPublicDirectoryRead(site.id, "posts", { site: { name: site.name, url: site.url }, ...query }, () =>
    readPublicPostsUncached(site, query, database)
  )
}

/** A kind's own page. Null while it has no published post, as an address nobody has. */
export async function readPublicKindPage(
  site: VisitorSite,
  slug: string,
  query: Omit<PublicPostsQuery, "kind">,
  database: CustomShellDb = db
): Promise<PublicPostsPage | null> {
  const page = await readPublicPosts(site, { ...query, kind: slug }, database)
  return page.kinds.some((kind) => kind.slug === slug) ? page : null
}

export type PublicSeriesPage = {
  site: PublicSite
  pageName: string
  look: PostLook
  series: { title: string; slug: string; intro: string; coverImage: string }
  /** Its published parts in order. */
  posts: PublicPostCard[]
}

/** The published parts of a series, in the order he dragged them. */
export function publishedParts(siteId: string, seriesId: string) {
  return and(publishedPostsOnSite(siteId), eq(sitePosts.seriesId, seriesId))
}
export const partsInOrder = [asc(sitePosts.seriesPosition), asc(sitePosts.id)]

/** A series' own page. Null while none of its parts are published. */
export function readPublicSeries(
  site: VisitorSite,
  slug: string,
  database: CustomShellDb = db
): Promise<PublicSeriesPage | null> {
  return cachedPublicDirectoryRead(
    site.id,
    "post-series",
    { site: { name: site.name, url: site.url }, slug },
    async () => {
      const [series] = await database
        .select({
          id: postSeries.id,
          title: postSeries.title,
          slug: postSeries.slug,
          intro: postSeries.intro,
          coverImage: postSeries.coverImage,
        })
        .from(postSeries)
        .where(and(eq(postSeries.workspaceId, site.id), eq(postSeries.slug, slug)))
        .limit(1)
      if (!series) return null
      const [rows, settings] = await Promise.all([
        database
          .select(postCardColumns)
          .from(sitePosts)
          .where(publishedParts(site.id, series.id))
          .orderBy(...partsInOrder),
        readPostSettings(site.id, database),
      ])
      if (!rows.length) return null
      const { id: _id, ...shown } = series
      return {
        site: { name: site.name, url: site.url },
        pageName: postsPageName(settings),
        look: settings.look,
        series: shown,
        posts: await postCards(site.id, rows, database),
      }
    }
  )
}

/** A series' id and address when its page is up, for the home page row that shows it. */
export async function findPublicSeriesAddress(siteId: string, seriesId: string, database: CustomShellDb = db) {
  const [series] = await database
    .select({ id: postSeries.id, slug: postSeries.slug })
    .from(postSeries)
    .innerJoin(sitePosts, and(eq(sitePosts.seriesId, postSeries.id), publishedPostsOnSite(siteId)))
    .where(and(eq(postSeries.workspaceId, siteId), eq(postSeries.id, seriesId)))
    .limit(1)
  return series ?? null
}

/** The series and kinds with a page of their own: each has a published post. `updatedAt` is the newest one's. */
async function postListPages(siteId: string, kind: "series" | "post-kind", database: CustomShellDb) {
  const table = kind === "series" ? postSeries : postKinds
  const link = kind === "series" ? sitePosts.seriesId : sitePosts.kindId
  return database
    .select({
      slug: table.slug,
      updatedAt: sql<Date>`max(coalesce(${sitePosts.revisedAt}, ${sitePosts.publishedAt}))`.mapWith(sitePosts.publishedAt),
    })
    .from(table)
    .innerJoin(sitePosts, and(eq(link, table.id), publishedPostsOnSite(siteId)))
    .where(eq(table.workspaceId, siteId))
    .groupBy(table.id, table.slug)
}

export async function postListPagesThatExist(
  siteId: string,
  kind: "series" | "post-kind",
  slugs: string[],
  database: CustomShellDb = db
): Promise<string[]> {
  const up = await postListPages(siteId, kind, database)
  return up.map((row) => row.slug).filter((slug) => slugs.includes(slug))
}

/** The series and kind pages in the sitemap, while the Posts page is open to everyone. */
export async function postListSitemapEntries(
  siteId: string,
  database: CustomShellDb = db
): Promise<readonly SitemapEntry[]> {
  if (!(await postsArePublic(siteId, database))) return []
  const [series, kinds] = await Promise.all([
    postListPages(siteId, "series", database),
    postListPages(siteId, "post-kind", database),
  ])
  return [
    ...series.map((row) => ({ path: `/posts/series/${row.slug}`, updatedAt: row.updatedAt })),
    ...kinds.map((row) => ({ path: `/posts/kind/${row.slug}`, updatedAt: row.updatedAt })),
  ]
}
