import { and, asc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm"

import { copyName } from "@/lib/directory/copy-name"
import { slugFromTitle } from "@/lib/directory/slugs"
import type { ListingViewRange } from "@/lib/directory/listing-sort"
import { readListingStatus, type ListingStatus } from "@/lib/directory/listing-status"
import { readListingTypeColor, type ListingTypeColor } from "@/lib/directory/listing-types"
import { siteSearchPattern } from "@/lib/pages/site-search"
import { postStageOf, type PostStage } from "@/lib/posts/post-stages"
import { emptyPostDocument, postDocumentListingIds, type PostDocument } from "@/lib/posts/post-blocks"
import type { PostBody } from "@/lib/posts/post-body"
import type { PostContent } from "@/lib/posts/post-content"
import type { FeaturedDates } from "@/lib/posts/post-featured"
import { MAX_POST_TITLE } from "@/lib/posts/post-limits"
import { postDefaultSort, postSortDirection, type PostSortColumn } from "@/lib/posts/post-sort"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import {
  categoryIdsFor,
  categoriesFor,
  deleteCategoryRowsFor,
} from "@/server/directory/content-categories"
import { listCustomSections } from "@/server/directory/custom-sections"
import { filledIn } from "@/server/directory/custom-sections"
import { forgetAddressesOf, releaseAddress } from "@/server/directory/old-addresses"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { categoryRelationships, directoryListings } from "@/server/directory/schema"
import { firstFreeSlug } from "@/server/directory/slug-rules"
import { postViewTotals, takePostAddress } from "@/server/posts/addresses"
import {
  cleanPostContent,
  cleanPostTitle,
  livePostContent,
  lockPost,
  POST_IS_GONE,
  POST_NOUN,
  postSlugIsTaken,
  readPendingContent,
  typedCover,
  typedTitle,
  writeLiveContent,
} from "@/server/posts/content"
import { POST_CONTENT_TYPE, postKinds, postSeries, sitePosts, type PostRow } from "@/server/posts/schema"

/**
 * The admin's side of posts. Every read and write takes the site first and
 * filters on it, so one site's posts never reach another site's screen.
 *
 * What a post says is read and written in `content.ts`, and how a change
 * reaches readers is in `publishing.ts`.
 */

export type PostStatus = "draft" | "published"

/** One post with its live content. What is waiting is beside it, in `PostForEdit`. */
export type SitePost = Omit<PostContent, "categoryIds" | "customValues"> &
  FeaturedDates & {
    id: string
    status: PostStatus
    stage: PostStage
    keepOffHome: boolean
    seriesId: string | null
    publishedAt: Date | null
    revisedAt: Date | null
    checkedAt: Date | null
    createdAt: Date
    updatedAt: Date
  }

/** A row of the Posts list, as the admin last typed it. */
export type PostSummary = FeaturedDates & {
  id: string
  title: string
  slug: string
  coverImage: string
  status: PostStatus
  stage: PostStage
  kind: { id: string; name: string; color: ListingTypeColor } | null
  series: { id: string; title: string } | null
  categories: string[]
  categoryIds: string[]
  publishedAt: Date | null
  /** On a published post, the last Update readers were told about, or null. On a draft, the last time it was worked on. */
  updated: Date | null
  /** A change on a published post is waiting for Update. */
  waiting: boolean
  views: number
}

/** A listing as the editor's card picker and card preview show it. */
export type ListingChoice = {
  id: string
  title: string
  status: ListingStatus
  featuredImage: string
  /** The street address line shown on the listing, or empty. */
  address: string
}

function toPost(row: PostRow): SitePost {
  const { categoryIds: _categoryIds, customValues: _customValues, ...content } = livePostContent(row, [], [])
  return {
    ...content,
    id: row.id,
    status: row.status === "published" ? "published" : "draft",
    stage: postStageOf(row),
    featured: row.featured,
    featuredUntil: row.featuredUntil,
    featuredFromDay: row.featuredFromDay,
    featuredToDay: row.featuredToDay,
    keepOffHome: row.keepOffHome,
    seriesId: row.seriesId,
    publishedAt: row.publishedAt,
    revisedAt: row.revisedAt,
    checkedAt: row.checkedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

/** The one place a post is before it is published, or that it is up. */
function atStage(stage: PostStage): SQL | undefined {
  return stage === "published"
    ? eq(sitePosts.status, "published")
    : and(eq(sitePosts.status, "draft"), eq(sitePosts.stage, stage))
}

export type PostListOptions = {
  search?: string
  stage?: PostStage
  kindId?: string
  /** Posts readers see under it, not ones waiting to join it. */
  categoryId?: string
  seriesId?: string
  /** Only the ones with something under this section of custom fields. */
  filled?: string
  /** Only these posts, such as the ones that need work. With no sort asked for, they stay in this order. */
  only?: string[]
  /** The posts that need an admin, in order: what the Missing heading sorts by. The rest come after them. */
  needing?: string[]
  sort?: PostSortColumn
  direction?: "asc" | "desc"
  /** Which window the Views column counts. All time when left out. */
  viewDays?: ListingViewRange
  limit?: number
  offset?: number
}

function postFilters(workspaceId: string, options: PostListOptions, database: CustomShellDb): SQL | undefined {
  const search = options.search?.trim()
  const pattern = search ? siteSearchPattern(search) : null
  return and(
    eq(sitePosts.workspaceId, workspaceId),
    // By the name the list shows, and by the one readers still see.
    pattern ? or(ilike(typedTitle, pattern), ilike(sitePosts.title, pattern), ilike(sitePosts.slug, pattern)) : undefined,
    options.stage ? atStage(options.stage) : undefined,
    options.kindId ? eq(sitePosts.kindId, options.kindId) : undefined,
    options.seriesId ? eq(sitePosts.seriesId, options.seriesId) : undefined,
    options.filled ? filledIn(sitePosts.customValues, options.filled) : undefined,
    options.only ? (options.only.length ? inArray(sitePosts.id, options.only) : sql`false`) : undefined,
    options.categoryId
      ? inArray(
          sitePosts.id,
          database
            .select({ id: categoryRelationships.contentId })
            .from(categoryRelationships)
            .where(
              and(
                eq(categoryRelationships.workspaceId, workspaceId),
                eq(categoryRelationships.contentType, POST_CONTENT_TYPE),
                eq(categoryRelationships.categoryId, options.categoryId)
              )
            )
        )
      : undefined
  )
}

export async function listPosts(
  workspaceId: string,
  options: PostListOptions = {},
  database: CustomShellDb = db
): Promise<{ posts: PostSummary[]; total: number }> {
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 200)
  const offset = Math.max(options.offset ?? 0, 0)
  const where = postFilters(workspaceId, options, database)

  const sort = options.sort ?? postDefaultSort(options.stage ?? "writing")
  // With no direction given, the way the screen's arrow shows on a fresh list.
  const way = sql.raw((options.direction ?? postSortDirection(sort)) === "asc" ? "ASC" : "DESC")
  // Counted here rather than in the browser, because the page holds one page
  // of posts: sorting what already arrived would shuffle those rows and leave
  // the rest of the list where it was.
  const viewTotals = postViewTotals(workspaceId, options.viewDays ?? "all", database)
  const views = sql<number>`coalesce(${viewTotals.views}, 0)::int`.mapWith(Number)
  const updated = sql<Date | null>`CASE WHEN ${sitePosts.status} = 'published' THEN ${sitePosts.revisedAt} ELSE ${sitePosts.updatedAt} END`.mapWith(
    sitePosts.updatedAt
  )
  const placeIn = (ids: string[]) =>
    sql`array_position(ARRAY[${sql.join(
      ids.map((id) => sql`${id}`),
      sql`, `
    )}]::text[], ${sitePosts.id}::text)`
  const needing = options.needing ?? []
  const column = {
    title: sql`lower(${typedTitle})`,
    missing: sql`coalesce(${placeIn(needing)}, ${needing.length + 1}::int)`,
    kind: sql`lower(${postKinds.name})`,
    published: sql`${sitePosts.publishedAt}`,
    views: sql`${views}`,
    updated,
  }[sort]

  const [found, [countRow]] = await Promise.all([
    database
      .select({
        id: sitePosts.id,
        title: typedTitle,
        slug: sitePosts.slug,
        coverImage: typedCover,
        status: sitePosts.status,
        stage: sitePosts.stage,
        featured: sitePosts.featured,
        featuredUntil: sitePosts.featuredUntil,
        featuredFromDay: sitePosts.featuredFromDay,
        featuredToDay: sitePosts.featuredToDay,
        kindId: postKinds.id,
        kindName: postKinds.name,
        kindColor: postKinds.color,
        seriesId: postSeries.id,
        seriesTitle: postSeries.title,
        publishedAt: sitePosts.publishedAt,
        updated,
        waiting: sql<boolean>`${sitePosts.pending} IS NOT NULL`,
        views,
      })
      .from(sitePosts)
      .leftJoin(viewTotals, eq(viewTotals.postId, sitePosts.id))
      .leftJoin(postKinds, eq(postKinds.id, sitePosts.kindId))
      .leftJoin(postSeries, eq(postSeries.id, sitePosts.seriesId))
      .where(where)
      // A post with no date or no kind goes last whichever way the list runs,
      // and the id breaks ties, so a page boundary never shows a post twice.
      .orderBy(
        options.only?.length && !options.sort
          ? placeIn(options.only)
          : sql`${column} ${way} NULLS LAST`,
        asc(sitePosts.id)
      )
      .limit(limit)
      .offset(offset),
    database
      .select({ total: sql<number>`count(*)::int` })
      .from(sitePosts)
      .where(where),
  ])

  const filed = await categoriesFor(
    workspaceId,
    POST_CONTENT_TYPE,
    found.map((row) => row.id),
    database
  )
  return {
    posts: found.map(({ kindId, kindName, kindColor, seriesId, seriesTitle, ...row }) => ({
      ...row,
      status: row.status === "published" ? "published" : "draft",
      stage: postStageOf(row),
      waiting: Boolean(row.waiting),
      kind: kindId && kindName !== null ? { id: kindId, name: kindName, color: readListingTypeColor(kindColor) } : null,
      series: seriesId && seriesTitle !== null ? { id: seriesId, title: seriesTitle } : null,
      categories: (filed.get(row.id) ?? []).map((category) => category.name),
      categoryIds: (filed.get(row.id) ?? []).map((category) => category.id),
    })),
    total: countRow?.total ?? 0,
  }
}

/** Every post these find, over all the pages, for Select. */
export async function matchingPostIds(workspaceId: string, options: PostListOptions, database: CustomShellDb = db): Promise<string[]> {
  const rows = await database.select({ id: sitePosts.id }).from(sitePosts).where(postFilters(workspaceId, options, database))
  return rows.map((row) => row.id)
}

/** How many posts each of Filter's Type, Category and Series choices would leave, with the other filters kept on. */
export async function postFilterCounts(
  workspaceId: string,
  options: PostListOptions,
  database: CustomShellDb = db
): Promise<Record<"kind" | "category" | "series", Record<string, number>>> {
  const but = (off: PostListOptions) => postFilters(workspaceId, { ...options, ...off }, database)
  const named = (rows: { id: string | null; total: number }[]) => Object.fromEntries(rows.map((row) => [row.id ?? "", row.total]))
  const total = sql<number>`count(*)`.mapWith(Number)
  const [kinds, filed, series] = await Promise.all([
    database.select({ id: sitePosts.kindId, total }).from(sitePosts).where(but({ kindId: undefined })).groupBy(sitePosts.kindId),
    database
      .select({ id: categoryRelationships.categoryId, total })
      .from(categoryRelationships)
      .innerJoin(sitePosts, eq(sitePosts.id, categoryRelationships.contentId))
      .where(
        and(
          but({ categoryId: undefined }),
          eq(categoryRelationships.workspaceId, workspaceId),
          eq(categoryRelationships.contentType, POST_CONTENT_TYPE)
        )
      )
      .groupBy(categoryRelationships.categoryId),
    database.select({ id: sitePosts.seriesId, total }).from(sitePosts).where(but({ seriesId: undefined })).groupBy(sitePosts.seriesId),
  ])
  return { kind: named(kinds), category: named(filed), series: named(series) }
}

/** How many posts are at each stage, for the tabs. */
export async function countPostsByStage(
  workspaceId: string,
  options: PostListOptions = {},
  database: CustomShellDb = db
): Promise<Record<PostStage, number>> {
  const { stage: _stage, ...rest } = options
  const rows = await database
    .select({ status: sitePosts.status, stage: sitePosts.stage, total: sql<number>`count(*)::int` })
    .from(sitePosts)
    .where(postFilters(workspaceId, rest, database))
    .groupBy(sitePosts.status, sitePosts.stage)
  const counts: Record<PostStage, number> = { published: 0, ready: 0, writing: 0, idea: 0 }
  for (const row of rows) counts[postStageOf(row)] += row.total
  return counts
}

/** What the open post is made of: what readers see, and what he has typed over it. */
export type PostWithContent = {
  post: SitePost
  /** What readers see, or the draft itself. */
  live: PostContent
  /** The live content with the waiting change over it: what the editor shows. */
  working: PostContent
  waiting: boolean
}

export async function findPostContent(
  workspaceId: string,
  id: string,
  database: CustomShellDb = db
): Promise<PostWithContent | null> {
  const [row] = await database
    .select()
    .from(sitePosts)
    .where(and(eq(sitePosts.id, id), eq(sitePosts.workspaceId, workspaceId)))
    .limit(1)
  if (!row) return null
  const [categoryIds, sections] = await Promise.all([
    categoryIdsFor(workspaceId, POST_CONTENT_TYPE, id, database),
    listCustomSections(workspaceId, database, "post"),
  ])
  const live = livePostContent(row, categoryIds, sections)
  const pending = readPendingContent(row.pending, sections)
  return { post: toPost(row), live, working: { ...live, ...pending }, waiting: pending !== null }
}

/** A new post: a title, a free address from it, born a draft. */
export async function createPost(
  workspaceId: string,
  input: {
    title: string
    stage?: Exclude<PostStage, "published">
    /** Words to start from, such as a template's. */
    body?: PostDocument
  },
  database: CustomShellDb = db
): Promise<SitePost> {
  const title = cleanPostTitle(input.title)
  const isTaken = (candidate: string) => postSlugIsTaken(workspaceId, candidate, null, database)
  // A title with nothing an address can hold, like one in Chinese, still gets one.
  const slug = await firstFreeSlug(slugFromTitle(title) || "post", isTaken, POST_NOUN)

  return database.transaction(async (tx) => {
    const at = now()
    const [row] = await tx
      .insert(sitePosts)
      .values({
        id: uuid(),
        workspaceId,
        title,
        slug,
        stage: input.stage ?? "writing",
        body: emptyPostDocument(),
        createdAt: at,
        updatedAt: at,
      })
      .returning()
    if (!row) throw new Error("The post was not created.")
    await releaseAddress(tx, workspaceId, "post", [row.slug])
    await takePostAddress(tx, workspaceId, row.id, row.slug, at)
    const content = await cleanPostContent(workspaceId, { body: input.body }, tx)
    return toPost(Object.keys(content).length ? await writeLiveContent(tx, row, content) : row)
  })
}


/**
 * A draft copy with everything the post says, the waiting change included. It
 * has a fresh address, no views and no published date, and is in no series.
 */
export async function duplicatePost(
  workspaceId: string,
  id: string,
  database: CustomShellDb = db
): Promise<{ id: string }> {
  const source = await findPostContent(workspaceId, id, database)
  if (!source) throw new Error(POST_IS_GONE)
  const { title, slug: _slug, ...content } = source.working
  return database.transaction(async (tx) => {
    const made = await createPost(
      workspaceId,
      { title: copyName(title, MAX_POST_TITLE) },
      tx
    )
    const post = await lockPost(workspaceId, made.id, tx)
    if (!post) throw new Error(POST_IS_GONE)
    await writeLiveContent(tx, post.row, content)
    return { id: made.id }
  })
}

/**
 * One request for the whole selection. The category rows go in the same
 * transaction: the relationship table has no foreign key to a post, so the
 * database would not remove them on its own.
 */
export async function deletePosts(
  workspaceId: string,
  ids: string[],
  database: CustomShellDb = db
): Promise<{ done: string[]; kept: string[] }> {
  if (ids.length === 0) return { done: [], kept: [] }

  const done = await database.transaction(async (tx) => {
    const deleted = await tx
      .delete(sitePosts)
      .where(
        and(eq(sitePosts.workspaceId, workspaceId), inArray(sitePosts.id, ids))
      )
      .returning({ id: sitePosts.id, slug: sitePosts.slug })
    const removed = deleted.map((row) => row.id)
    await deleteCategoryRowsFor(workspaceId, POST_CONTENT_TYPE, removed, tx)
    // A deleted post's old addresses stop forwarding.
    await forgetAddressesOf(
      tx,
      workspaceId,
      "post",
      deleted.map((row) => row.slug)
    )
    return removed
  })

  if (done.length) clearPublicDirectoryCache(workspaceId)
  const doneSet = new Set(done)
  return { done, kept: ids.filter((id) => !doneSet.has(id)) }
}

const listingChoiceColumns = {
  id: directoryListings.id,
  title: directoryListings.title,
  status: directoryListings.status,
  featuredImage: directoryListings.featuredImage,
  address: sql<string>`coalesce(${directoryListings.contactLinks}->>'address', '')`,
}

function toChoice(row: {
  id: string
  title: string
  status: string
  featuredImage: string
  address: string
}): ListingChoice {
  return { ...row, status: readListingStatus(row.status) }
}

/** One of this site's listings as the pickers show it, or null. */
export async function listingChoice(
  workspaceId: string,
  id: string,
  database: CustomShellDb = db
): Promise<ListingChoice | null> {
  const [row] = await database
    .select(listingChoiceColumns)
    .from(directoryListings)
    .where(
      and(
        eq(directoryListings.workspaceId, workspaceId),
        eq(directoryListings.id, id)
      )
    )
    .limit(1)
  return row ? toChoice(row) : null
}

/** This site's listings whose title matches, for the card picker. */
export async function searchListingChoices(
  workspaceId: string,
  search: string,
  database: CustomShellDb = db,
  /** Left out, a draft and a closed listing are offered too, each marked. */
  only?: ListingStatus
): Promise<ListingChoice[]> {
  const text = search.trim()
  const rows = await database
    .select(listingChoiceColumns)
    .from(directoryListings)
    .where(
      and(
        eq(directoryListings.workspaceId, workspaceId),
        text ? ilike(directoryListings.title, siteSearchPattern(text)) : undefined,
        only ? eq(directoryListings.status, only) : undefined
      )
    )
    .orderBy(asc(directoryListings.title), asc(directoryListings.id))
    .limit(20)
  return rows.map(toChoice)
}

/** The listings a post's cards point at, so the editor can name each card. */
export async function listingChoicesForBody(
  workspaceId: string,
  body: PostBody | PostDocument,
  database: CustomShellDb = db
): Promise<ListingChoice[]> {
  const ids = postDocumentListingIds(body)
  if (ids.length === 0) return []
  const rows = await database
    .select(listingChoiceColumns)
    .from(directoryListings)
    .where(
      and(
        eq(directoryListings.workspaceId, workspaceId),
        inArray(directoryListings.id, ids)
      )
    )
  return rows.map(toChoice)
}
