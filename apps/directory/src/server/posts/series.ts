import { and, asc, count, desc, eq, ilike, inArray, isNull, max, ne, or, sql } from "drizzle-orm"

import { slugFromTitle } from "@/lib/directory/slugs"
import { siteSearchPattern } from "@/lib/pages/site-search"
import { MAX_SERIES_INTRO, MAX_SERIES_POSTS, MAX_SERIES_TITLE } from "@/lib/posts/post-limits"
import {
  seriesSortDirection,
  SERIES_POST_CHOICES,
  type PostSeriesRow,
  type SeriesForEdit,
  type SeriesJoin,
  type SeriesPostChoice,
  type SeriesSortColumn,
} from "@/lib/posts/post-series"
import { postStageOf } from "@/lib/posts/post-stages"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { forgetAddressesOf, releaseAddress, saveKeepingOldAddress } from "@/server/directory/old-addresses"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { firstFreeSlug, requireFreeSlug } from "@/server/directory/slug-rules"
import { typedCover, typedTitle } from "@/server/posts/content"
import { postSeries, sitePosts } from "@/server/posts/schema"

/**
 * Series as the admin works on them (task posts/01, Part 6).
 *
 * The only thing joining a post to a series is `posts.series_id`, so a post is
 * in one at most, and deleting a series leaves its posts alone. Moving a post
 * out of another series has to be agreed to first, whoever asks. Joining,
 * leaving and the order all work at once: they say where a post shows, not
 * what it says. What a visitor reads is in `public-lists.ts`.
 */

const SERIES_NOUN = { one: "series", many: "series" }
const GONE = "That series no longer exists."
const POST_GONE = "That post is not on this site any more."
const COPY_SUFFIX = " (copy)"

const thisSeries = (workspaceId: string, id: string) =>
  and(eq(postSeries.id, id), eq(postSeries.workspaceId, workspaceId))

function cleanTitle(raw: string): string {
  const title = raw.trim().slice(0, MAX_SERIES_TITLE)
  if (!title) throw new Error("A series needs a title.")
  return title
}

async function slugIsTaken(workspaceId: string, slug: string, exceptId: string | null, database: CustomShellDb) {
  const [row] = await database
    .select({ id: postSeries.id })
    .from(postSeries)
    .where(
      and(
        eq(postSeries.workspaceId, workspaceId),
        eq(postSeries.slug, slug),
        exceptId ? ne(postSeries.id, exceptId) : undefined
      )
    )
    .limit(1)
  return Boolean(row)
}

export async function listPostSeries(
  workspaceId: string,
  options: {
    search?: string
    sort?: SeriesSortColumn
    direction?: "asc" | "desc"
    limit?: number
    offset?: number
  } = {},
  database: CustomShellDb = db
): Promise<{ series: PostSeriesRow[]; total: number }> {
  const search = options.search?.trim()
  const where = and(
    eq(postSeries.workspaceId, workspaceId),
    search
      ? or(ilike(postSeries.title, siteSearchPattern(search)), ilike(postSeries.slug, siteSearchPattern(search)))
      : undefined
  )
  const posts = sql<number>`count(${sitePosts.id})::int`
  const sort = options.sort ?? "updated"
  const column = { title: sql`lower(${postSeries.title})`, posts, updated: sql`${postSeries.updatedAt}` }[sort]
  const [series, [total]] = await Promise.all([
    database
      .select({
        id: postSeries.id,
        title: postSeries.title,
        slug: postSeries.slug,
        intro: postSeries.intro,
        coverImage: postSeries.coverImage,
        updatedAt: postSeries.updatedAt,
        posts,
        published: sql<number>`(count(*) filter (where ${sitePosts.status} = 'published'))::int`,
      })
      .from(postSeries)
      .leftJoin(sitePosts, eq(sitePosts.seriesId, postSeries.id))
      .where(where)
      .groupBy(postSeries.id)
      // The id breaks ties, so a page boundary never shows one twice.
      .orderBy((options.direction ?? seriesSortDirection(sort)) === "asc" ? asc(column) : desc(column), asc(postSeries.id))
      .limit(Math.min(Math.max(options.limit ?? 50, 1), 200))
      .offset(Math.max(options.offset ?? 0, 0)),
    database.select({ total: count() }).from(postSeries).where(where),
  ])
  return { series, total: total?.total ?? 0 }
}

/** Every series on the site to pick from, A to Z. */
export function seriesChoices(workspaceId: string, database: CustomShellDb = db) {
  return database
    .select({ id: postSeries.id, title: postSeries.title })
    .from(postSeries)
    .where(eq(postSeries.workspaceId, workspaceId))
    .orderBy(asc(postSeries.title), asc(postSeries.id))
}

/** One series with its posts in order, or null when it is not on this site. */
export async function findSeriesForEdit(
  workspaceId: string,
  id: string,
  database: CustomShellDb = db
): Promise<SeriesForEdit | null> {
  const [[row], posts] = await Promise.all([
    database.select().from(postSeries).where(thisSeries(workspaceId, id)).limit(1),
    database
      .select({
        id: sitePosts.id,
        title: typedTitle,
        coverImage: typedCover,
        status: sitePosts.status,
        stage: sitePosts.stage,
      })
      .from(sitePosts)
      .where(and(eq(sitePosts.workspaceId, workspaceId), eq(sitePosts.seriesId, id)))
      .orderBy(asc(sitePosts.seriesPosition), asc(sitePosts.id)),
  ])
  if (!row) return null
  const { workspaceId: _site, createdAt: _made, ...series } = row
  return {
    series,
    posts: posts.map(({ status, stage, ...post }) => ({ ...post, stage: postStageOf({ status, stage }) })),
  }
}

/** The one way a series is made, new or copied. */
async function insertSeries(
  workspaceId: string,
  values: { title: string; intro?: string; coverImage?: string },
  database: CustomShellDb
): Promise<{ id: string }> {
  const slug = await firstFreeSlug(
    slugFromTitle(values.title) || "series",
    (candidate) => slugIsTaken(workspaceId, candidate, null, database),
    SERIES_NOUN
  )
  const at = now()
  const id = uuid()
  await database.transaction(async (tx) => {
    await tx.insert(postSeries).values({ id, workspaceId, ...values, slug, createdAt: at, updatedAt: at })
    await releaseAddress(tx, workspaceId, "series", [slug])
  })
  return { id }
}

export function createPostSeries(workspaceId: string, input: { title: string }, database: CustomShellDb = db) {
  return insertSeries(workspaceId, { title: cleanTitle(input.title) }, database)
}

/** The words and the cover, at a fresh address, with none of the posts: a post is in one series at most. */
export async function duplicatePostSeries(workspaceId: string, id: string, database: CustomShellDb = db) {
  const [source] = await database.select().from(postSeries).where(thisSeries(workspaceId, id)).limit(1)
  if (!source) throw new Error(GONE)
  return insertSeries(
    workspaceId,
    {
      title: `${source.title.slice(0, MAX_SERIES_TITLE - COPY_SUFFIX.length)}${COPY_SUFFIX}`,
      intro: source.intro,
      coverImage: source.coverImage,
    },
    database
  )
}

export async function updatePostSeries(
  workspaceId: string,
  id: string,
  input: { title?: string; slug?: string; intro?: string; coverImage?: string },
  database: CustomShellDb = db
): Promise<void> {
  const values: Partial<typeof postSeries.$inferInsert> = { updatedAt: now() }
  if (input.title !== undefined) values.title = cleanTitle(input.title)
  if (input.intro !== undefined) values.intro = input.intro.trim().slice(0, MAX_SERIES_INTRO)
  if (input.coverImage !== undefined) values.coverImage = input.coverImage.trim().slice(0, 600)
  if (input.slug !== undefined) {
    values.slug = input.slug.trim()
    await requireFreeSlug(values.slug, (candidate) => slugIsTaken(workspaceId, candidate, id, database), SERIES_NOUN)
  }
  const row = await saveKeepingOldAddress(
    database,
    { siteId: workspaceId, kind: "series", changesAddress: values.slug !== undefined },
    async (tx) => {
      const [before] = await tx.select({ slug: postSeries.slug }).from(postSeries).where(thisSeries(workspaceId, id))
      return before?.slug ?? null
    },
    async (tx) => {
      const [updated] = await tx.update(postSeries).set(values).where(thisSeries(workspaceId, id)).returning()
      return updated
    }
  )
  if (!row) throw new Error(GONE)
  clearPublicDirectoryCache(workspaceId)
}

/** One request for the whole selection; `kept` is what was already gone. The posts stay. */
export async function deletePostSeries(
  workspaceId: string,
  ids: string[],
  database: CustomShellDb = db
): Promise<{ done: string[]; kept: string[] }> {
  if (!ids.length) return { done: [], kept: [] }
  const deleted = await database.transaction(async (tx) => {
    const rows = await tx
      .delete(postSeries)
      .where(and(eq(postSeries.workspaceId, workspaceId), inArray(postSeries.id, ids)))
      .returning({ id: postSeries.id, slug: postSeries.slug })
    await forgetAddressesOf(
      tx,
      workspaceId,
      "series",
      rows.map((row) => row.slug)
    )
    return rows.map((row) => row.id)
  })
  if (deleted.length) clearPublicDirectoryCache(workspaceId)
  return { done: deleted, kept: ids.filter((id) => !deleted.includes(id)) }
}

/** Its page changed with its posts. */
async function touch(workspaceId: string, ids: string[], tx: CustomShellDb) {
  await tx
    .update(postSeries)
    .set({ updatedAt: now() })
    .where(and(eq(postSeries.workspaceId, workspaceId), inArray(postSeries.id, [...new Set(ids)])))
}

/** Puts the posts in the order he dragged them. One that left the series since is passed over. */
export async function orderSeriesPosts(
  workspaceId: string,
  seriesId: string,
  postIds: string[],
  database: CustomShellDb = db
): Promise<void> {
  await database.transaction(async (tx) => {
    const [series] = await tx.select().from(postSeries).where(thisSeries(workspaceId, seriesId)).for("update")
    if (!series) throw new Error(GONE)
    const held = await tx
      .select({ id: sitePosts.id })
      .from(sitePosts)
      .where(and(eq(sitePosts.workspaceId, workspaceId), eq(sitePosts.seriesId, seriesId)))
      .orderBy(asc(sitePosts.seriesPosition), asc(sitePosts.id))
    const inIt = new Set(held.map((row) => row.id))
    // One added in another tab since the drag keeps its place at the end.
    const order = [...new Set([...postIds.filter((id) => inIt.has(id)), ...held.map((row) => row.id)])]
    for (const [position, id] of order.entries()) {
      await tx.update(sitePosts).set({ seriesPosition: position }).where(eq(sitePosts.id, id))
    }
    await touch(workspaceId, [seriesId], tx)
  })
  clearPublicDirectoryCache(workspaceId)
}

/**
 * Adds posts to the end of a series. One already in another series is moved
 * only with `agreed`; without it the answer says what would move, so he can be
 * asked.
 */
export async function addPostsToSeries(
  workspaceId: string,
  seriesId: string,
  postIds: string[],
  options: { agreed?: boolean } = {},
  database: CustomShellDb = db
): Promise<SeriesJoin> {
  const wanted = [...new Set(postIds)]
  const answer = await database.transaction(async (tx): Promise<SeriesJoin> => {
    // Held until the end, so two adds at once can't both pass the limit.
    const [series] = await tx.select().from(postSeries).where(thisSeries(workspaceId, seriesId)).for("update")
    if (!series) throw new Error(GONE)
    const found = wanted.length
      ? await tx
          .select({ id: sitePosts.id, title: typedTitle, seriesId: sitePosts.seriesId, from: postSeries.title })
          .from(sitePosts)
          .leftJoin(postSeries, eq(postSeries.id, sitePosts.seriesId))
          .where(and(eq(sitePosts.workspaceId, workspaceId), inArray(sitePosts.id, wanted)))
      : []
    if (!found.length) throw new Error(POST_GONE)
    const joining = wanted.flatMap((id) => found.filter((row) => row.id === id && row.seriesId !== seriesId))
    const moving = joining.flatMap((row) => (row.from === null ? [] : [{ title: row.title, from: row.from }]))
    if (moving.length && !options.agreed) return { kind: "asks", series: series.title, moving }
    if (!joining.length) return { kind: "added", ids: [] }

    const [held] = await tx
      .select({ posts: count(), last: max(sitePosts.seriesPosition) })
      .from(sitePosts)
      .where(eq(sitePosts.seriesId, seriesId))
    const already = held?.posts ?? 0
    if (already + joining.length > MAX_SERIES_POSTS) {
      throw new Error(`A series holds up to ${MAX_SERIES_POSTS} posts. ${series.title} has ${already} already.`)
    }
    for (const [index, post] of joining.entries()) {
      await tx
        .update(sitePosts)
        .set({ seriesId, seriesPosition: (held?.last ?? -1) + 1 + index })
        .where(eq(sitePosts.id, post.id))
    }
    await touch(workspaceId, [seriesId, ...joining.flatMap((row) => row.seriesId ?? [])], tx)
    return { kind: "added", ids: joining.map((row) => row.id) }
  })
  if (answer.kind === "added" && answer.ids.length) clearPublicDirectoryCache(workspaceId)
  return answer
}

/** Takes a post out of whichever series it is in. The post itself is not changed. */
export async function takePostOutOfSeries(
  workspaceId: string,
  postId: string,
  database: CustomShellDb = db
): Promise<void> {
  await database.transaction(async (tx) => {
    const thisPost = and(eq(sitePosts.id, postId), eq(sitePosts.workspaceId, workspaceId))
    const [post] = await tx.select({ seriesId: sitePosts.seriesId }).from(sitePosts).where(thisPost)
    if (!post) throw new Error(POST_GONE)
    if (!post.seriesId) return
    await tx.update(sitePosts).set({ seriesId: null, seriesPosition: 0 }).where(thisPost)
    await touch(workspaceId, [post.seriesId], tx)
  })
  clearPublicDirectoryCache(workspaceId)
}

/**
 * The posts "Add a post" offers, newest work first. With nothing typed, the
 * series' own are left out; a search finds them, so somebody looking for one
 * is told it is already in.
 */
export async function searchPostsForSeries(
  workspaceId: string,
  seriesId: string,
  rawQuery: string,
  database: CustomShellDb = db
): Promise<SeriesPostChoice[]> {
  const query = rawQuery.trim()
  const rows = await database
    .select({
      id: sitePosts.id,
      title: typedTitle,
      coverImage: typedCover,
      status: sitePosts.status,
      stage: sitePosts.stage,
      seriesId: postSeries.id,
      seriesTitle: postSeries.title,
    })
    .from(sitePosts)
    .leftJoin(postSeries, eq(postSeries.id, sitePosts.seriesId))
    .where(
      and(
        eq(sitePosts.workspaceId, workspaceId),
        query
          ? ilike(typedTitle, siteSearchPattern(query))
          : or(isNull(sitePosts.seriesId), ne(sitePosts.seriesId, seriesId))
      )
    )
    .orderBy(desc(sitePosts.updatedAt), asc(sitePosts.id))
    .limit(SERIES_POST_CHOICES)
  return rows.map(({ status, stage, seriesId: inId, seriesTitle, ...post }) => ({
    ...post,
    stage: postStageOf({ status, stage }),
    series: inId && seriesTitle !== null ? { id: inId, title: seriesTitle } : null,
  }))
}
