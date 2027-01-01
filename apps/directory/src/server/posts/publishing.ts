import { and, eq, inArray, sql } from "drizzle-orm"

import { countBulkChange, noBulkChange, type BulkChange } from "@/lib/bulk-change"
import type { PostContent } from "@/lib/posts/post-content"
import { isYearDay, type FeaturedDates } from "@/lib/posts/post-featured"
import type { DraftStage } from "@/lib/posts/post-stages"
import { momentOnSiteDay, siteDay } from "@/lib/posts/site-day"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { categories } from "@/server/directory/schema"
import { siteTimeZone } from "@/server/directory/settings"
import {
  cleanPostContent,
  contentThatDiffers,
  lockPost,
  POST_IS_GONE,
  postSlugIsTaken,
  requireFreePostSlug,
  writeLiveContent,
  type PostContentInput,
} from "@/server/posts/content"
import { requirePostKind } from "@/server/posts/kinds"
import { sitePosts } from "@/server/posts/schema"

/**
 * How a post's changes reach readers (task posts/01, Parts 3 and 4).
 *
 * A draft is saved as it is typed. On a published post the same save goes to
 * `pending`, and only `updatePublishedPost` puts it up. The server decides
 * which from the post's own row, held for the length of the save, so a page
 * left open since before somebody published can't change what readers see.
 */

const thisPost = (workspaceId: string, id: string) =>
  and(eq(sitePosts.id, id), eq(sitePosts.workspaceId, workspaceId))

/** Saves what was typed: into the draft, or beside the live post to wait for Update. */
export async function savePostContent(
  workspaceId: string,
  id: string,
  input: PostContentInput,
  database: CustomShellDb = db
): Promise<{ waiting: boolean }> {
  const saved = await database.transaction(async (tx) => {
    const post = await lockPost(workspaceId, id, tx)
    if (!post) throw new Error(POST_IS_GONE)
    const typed = await cleanPostContent(workspaceId, input, tx)
    if (post.row.status !== "published") {
      const changed = contentThatDiffers(post.live, typed)
      if (changed) await writeLiveContent(tx, post.row, changed)
      return { waiting: false }
    }
    // Asked while he types and again on Update, because another post can take
    // the address in between.
    if (typed.slug !== undefined && typed.slug !== post.live.slug) {
      await requireFreePostSlug(workspaceId, typed.slug, id, tx)
    }
    const pending = contentThatDiffers(post.live, { ...post.pending, ...typed })
    if (JSON.stringify(pending) !== JSON.stringify(post.pending)) {
      await tx.update(sitePosts).set({ pending, updatedAt: now() }).where(thisPost(workspaceId, id))
    }
    return { waiting: pending !== null }
  })
  clearPublicDirectoryCache(workspaceId)
  return saved
}

/**
 * Update: puts the waiting change up. A small fix leaves the date readers see
 * alone, so a typo never makes a post look new.
 */
export async function updatePublishedPost(
  workspaceId: string,
  id: string,
  options: { smallFix: boolean },
  database: CustomShellDb = db
): Promise<void> {
  await database.transaction(async (tx) => {
    const post = await lockPost(workspaceId, id, tx)
    if (!post) throw new Error(POST_IS_GONE)
    if (!post.pending) return
    const slug = post.pending.slug
    if (slug !== undefined && (await postSlugIsTaken(workspaceId, slug, id, tx))) {
      throw new Error(`Another post took the address ${slug} while this change was waiting. Pick another address, then Update.`)
    }
    await writeLiveContent(tx, post.row, post.pending, {
      pending: null,
      ...(options.smallFix ? {} : { revisedAt: now() }),
    })
  })
  clearPublicDirectoryCache(workspaceId)
}

/** Throw away changes: the live post stays as readers see it. */
export async function throwAwayPending(workspaceId: string, id: string, database: CustomShellDb = db): Promise<void> {
  const [row] = await database
    .update(sitePosts)
    .set({ pending: null, updatedAt: now() })
    .where(thisPost(workspaceId, id))
    .returning({ id: sitePosts.id })
  if (!row) throw new Error(POST_IS_GONE)
}

/** Every post of the selection that is on this site, in the order asked for. */
async function onThisSite(workspaceId: string, ids: string[], database: CustomShellDb) {
  if (!ids.length) return []
  const rows = await database
    .select({ id: sitePosts.id, status: sitePosts.status })
    .from(sitePosts)
    .where(and(eq(sitePosts.workspaceId, workspaceId), inArray(sitePosts.id, ids)))
  const byId = new Map(rows.map((row) => [row.id, row]))
  return [...new Set(ids)].flatMap((id) => byId.get(id) ?? [])
}

export type PostsStatusChange = BulkChange & {
  /** Posts taken down whose waiting address another post had taken, so they kept the one they had. */
  keptAddress: string[]
}

/**
 * Publishes or takes down posts, one or a whole selection. The first publish
 * dates a post and later ones keep that date. A post taken down goes to Ready
 * and takes its waiting change with it, so nothing that was typed is lost.
 */
export async function setPostsStatus(
  workspaceId: string,
  ids: string[],
  status: "draft" | "published",
  database: CustomShellDb = db
): Promise<PostsStatusChange> {
  if (ids.length === 0) return { ...noBulkChange(), keptAddress: [] }
  const found = await onThisSite(workspaceId, ids, database)
  const same = found.filter((row) => row.status === status).map((row) => row.id)
  const toChange = found.filter((row) => row.status !== status).map((row) => row.id)
  const at = now()
  const keptAddress: string[] = []

  const done = await database.transaction(async (tx) => {
    if (status === "published") {
      if (!toChange.length) return []
      const rows = await tx
        .update(sitePosts)
        .set({
          status,
          stage: "ready",
          updatedAt: at,
          publishedAt: sql`coalesce(${sitePosts.publishedAt}, ${at.toISOString()}::timestamptz)`,
        })
        .where(and(eq(sitePosts.workspaceId, workspaceId), inArray(sitePosts.id, toChange)))
        .returning({ id: sitePosts.id })
      return rows.map((row) => row.id)
    }
    const down: string[] = []
    for (const id of toChange) {
      const post = await lockPost(workspaceId, id, tx)
      if (!post) continue
      const waiting: Partial<PostContent> = { ...post.pending }
      if (waiting.slug !== undefined && (await postSlugIsTaken(workspaceId, waiting.slug, id, tx))) {
        delete waiting.slug
        keptAddress.push(id)
      }
      await writeLiveContent(tx, post.row, waiting, { status, stage: "ready", pending: null, updatedAt: at })
      down.push(id)
    }
    return down
  })
  if (done.length) clearPublicDirectoryCache(workspaceId)
  return { ...countBulkChange(ids, done, same), keptAddress }
}

/** Moves a draft to another stage. A published post has to be taken down first, which asks. */
export async function setPostStage(
  workspaceId: string,
  id: string,
  stage: DraftStage,
  database: CustomShellDb = db
): Promise<void> {
  const [row] = await database
    .update(sitePosts)
    .set({ stage, updatedAt: now() })
    .where(and(thisPost(workspaceId, id), eq(sitePosts.status, "draft")))
    .returning({ id: sitePosts.id })
  if (!row) throw new Error("Take the post down first, then move it.")
}

export type PostPlacement = Partial<FeaturedDates> & {
  keepOffHome?: boolean
  /** The site's own day it was published, "2026-12-29", today or earlier. */
  publishedDay?: string
}

/** What works at once, with no Update: where a post shows and when it was published. */
export async function savePostPlacement(
  workspaceId: string,
  id: string,
  input: PostPlacement,
  database: CustomShellDb = db
): Promise<{ publishedAt: Date | null }> {
  const values: Partial<typeof sitePosts.$inferInsert> = { updatedAt: now() }
  if (input.featured !== undefined) values.featured = input.featured
  if (input.keepOffHome !== undefined) values.keepOffHome = input.keepOffHome
  if (input.featuredUntil !== undefined) values.featuredUntil = input.featuredUntil
  if (input.featuredFromDay !== undefined || input.featuredToDay !== undefined) {
    const from = input.featuredFromDay ?? null
    const to = input.featuredToDay ?? null
    if ((from === null) !== (to === null)) throw new Error("Pick the first day and the last day.")
    if ((from !== null && !isYearDay(from)) || (to !== null && !isYearDay(to))) throw new Error("Pick a real day.")
    values.featuredFromDay = from
    values.featuredToDay = to
  }
  // One way at a time: a last day and a season would each say when it ends.
  if (values.featuredFromDay) values.featuredUntil = null
  else if (values.featuredUntil) {
    values.featuredFromDay = null
    values.featuredToDay = null
  }

  const publishedAt = await database.transaction(async (tx) => {
    const post = await tx
      .select({ publishedAt: sitePosts.publishedAt })
      .from(sitePosts)
      .where(thisPost(workspaceId, id))
      .for("update")
    if (!post[0]) throw new Error(POST_IS_GONE)
    if (input.publishedDay !== undefined) {
      values.publishedAt = await publishedMoment(workspaceId, input.publishedDay, post[0].publishedAt, tx)
    }
    const [row] = await tx
      .update(sitePosts)
      .set(values)
      .where(thisPost(workspaceId, id))
      .returning({ publishedAt: sitePosts.publishedAt })
    return row?.publishedAt ?? null
  })
  clearPublicDirectoryCache(workspaceId)
  return { publishedAt }
}

/** The moment for a picked day: now for today, noon by the site's clock for an earlier one, and no change for the day it already has. */
async function publishedMoment(workspaceId: string, day: string, current: Date | null, tx: CustomShellDb) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day))) throw new Error("Pick a real day.")
  const timeZone = await siteTimeZone(workspaceId, tx)
  const at = now()
  const today = siteDay(timeZone, at)
  if (day > today) throw new Error("Pick today or an earlier day. A post can't be set to publish later.")
  if (current && siteDay(timeZone, current) === day) return current
  return day === today ? at : momentOnSiteDay(timeZone, day, "12:00")
}

/** "Still right": nothing changed, and somebody looked. Clears Time to check again for a year. */
export async function markPostChecked(workspaceId: string, id: string, database: CustomShellDb = db): Promise<Date> {
  const at = now()
  const [row] = await database
    .update(sitePosts)
    .set({ checkedAt: at, updatedAt: at })
    .where(and(thisPost(workspaceId, id), eq(sitePosts.status, "published")))
    .returning({ id: sitePosts.id })
  if (!row) throw new Error("Only a published post can be marked as still right.")
  clearPublicDirectoryCache(workspaceId)
  return at
}

/**
 * Turns Featured on or off for a whole selection. Turning it on has no end. A
 * post whose last day has passed counts as off, so it goes back on. One that is
 * featured every year keeps its days.
 */
export async function setPostsFeatured(
  workspaceId: string,
  ids: string[],
  featured: boolean,
  database: CustomShellDb = db
): Promise<BulkChange> {
  if (ids.length === 0) return noBulkChange()
  const [timeZone, rows] = await Promise.all([
    siteTimeZone(workspaceId, database),
    database
      .select({ id: sitePosts.id, featured: sitePosts.featured, until: sitePosts.featuredUntil })
      .from(sitePosts)
      .where(and(eq(sitePosts.workspaceId, workspaceId), inArray(sitePosts.id, ids))),
  ])
  const today = siteDay(timeZone, now())
  const alreadySo = (row: (typeof rows)[number]) =>
    row.featured === featured && !(featured && row.until !== null && row.until < today)
  const same = rows.filter(alreadySo).map((row) => row.id)
  const change = rows.filter((row) => !alreadySo(row)).map((row) => row.id)
  if (change.length) {
    await database
      .update(sitePosts)
      .set({ featured, featuredUntil: null, featuredFromDay: null, featuredToDay: null, updatedAt: now() })
      .where(and(eq(sitePosts.workspaceId, workspaceId), inArray(sitePosts.id, change)))
    clearPublicDirectoryCache(workspaceId)
  }
  return countBulkChange(ids, change, same)
}

/**
 * Changes one part of a whole selection for readers at once, and in a change
 * that is waiting too, so Update never puts the old answer back. A post whose
 * live and waiting versions both say it already comes back as the same.
 */
async function changeLiveAndWaiting(
  workspaceId: string,
  ids: string[],
  next: (content: PostContent) => Partial<PostContent>,
  database: CustomShellDb
): Promise<BulkChange> {
  const found = await onThisSite(workspaceId, ids, database)
  const done: string[] = []
  const same: string[] = []
  await database.transaction(async (tx) => {
    for (const { id } of found) {
      const post = await lockPost(workspaceId, id, tx)
      if (!post) continue
      const live = contentThatDiffers(post.live, next(post.live))
      const newLive = { ...post.live, ...live }
      const pending = post.pending
        ? contentThatDiffers(newLive, { ...post.pending, ...next({ ...post.live, ...post.pending }) })
        : null
      if (!live && JSON.stringify(pending) === JSON.stringify(post.pending)) {
        same.push(id)
        continue
      }
      await writeLiveContent(tx, post.row, live ?? {}, { pending })
      done.push(id)
    }
  })
  if (done.length) clearPublicDirectoryCache(workspaceId)
  return countBulkChange(ids, done, same)
}

/** Gives a whole selection one kind, or none. */
export async function setPostsKind(
  workspaceId: string,
  ids: string[],
  kindId: string | null,
  database: CustomShellDb = db
): Promise<BulkChange> {
  if (ids.length === 0) return noBulkChange()
  const kind = await requirePostKind(workspaceId, kindId, database)
  return changeLiveAndWaiting(workspaceId, ids, () => ({ kindId: kind }), database)
}

/** Sets exactly these categories on a selection, as the Categories cell ticks them. One that is gone is left out. */
export async function setPostsCategories(
  workspaceId: string,
  ids: string[],
  categoryIds: string[],
  database: CustomShellDb = db
): Promise<BulkChange> {
  if (ids.length === 0) return noBulkChange()
  const wanted = [...new Set(categoryIds)]
  const real = wanted.length
    ? await database
        .select({ id: categories.id })
        .from(categories)
        .where(and(eq(categories.workspaceId, workspaceId), inArray(categories.id, wanted)))
    : []
  return changeLiveAndWaiting(workspaceId, ids, () => ({ categoryIds: real.map((category) => category.id).sort() }), database)
}

/** Files a whole selection under one category, added to or in place of theirs. */
export async function filePostsUnderCategory(
  workspaceId: string,
  ids: string[],
  categoryId: string,
  mode: "add" | "replace",
  database: CustomShellDb = db
): Promise<BulkChange> {
  if (ids.length === 0) return noBulkChange()
  const [category] = await database
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.workspaceId, workspaceId), eq(categories.id, categoryId)))
    .limit(1)
  if (!category) throw new Error("That category is not on this site any more.")
  return changeLiveAndWaiting(
    workspaceId,
    ids,
    (content) => ({
      categoryIds: mode === "replace" ? [categoryId] : [...new Set([...content.categoryIds, categoryId])].sort(),
    }),
    database
  )
}
