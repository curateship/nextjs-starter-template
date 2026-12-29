import { and, asc, desc, eq, gte, lte, sql } from "drizzle-orm"

import { cleanWidgetLayout, type WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import { PAGE_MAX_LENGTH, storedPageBody, type StoredPage } from "@/lib/notes/page-body"
import { readCoverImages } from "@/lib/notes/page-cover"
import {
  DEFAULT_POSTS_WIDGETS,
  defaultPostsPage,
  POSTS_PAGE_BLOCK_TYPES,
  POSTS_PAGE_ERRORS,
  POSTS_WIDGET_IDS,
  withPostsSectionsBlock,
} from "@/lib/posts/posts-dashboard-page"
import { POSTS_LIST_SECTIONS, type PostsListSection } from "@/lib/posts/posts-dashboard-search"
import { momentOnSiteDay, siteDay } from "@/lib/posts/site-day"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import {
  categories,
  categoryRelationships,
  directoryCustomSections,
} from "@/server/directory/schema"
import { siteTimeZone } from "@/server/directory/settings"
import { postViewsWeekBefore, postViewTotals } from "@/server/posts/addresses"
import {
  directoryPostPages,
  POST_CONTENT_TYPE,
  postKinds,
  postTemplates,
  postSeries,
  sitePosts,
} from "@/server/posts/schema"
import { readPostsNobodyOpens } from "@/server/posts/upkeep"

/**
 * The Posts dashboard's own records (task posts/01, Part 1): the site's left
 * page, its Dashboards block's rows and Overview's layout, every row's count,
 * the categories, and Overview's figures. The same shape as the Events dashboard's (`server/events/events-dashboard.ts`).
 * Admin only, and every read and write is the site's own.
 */

const EMPTY_PAGE = JSON.stringify({ type: "doc", content: [{ type: "paragraph" }] })

function cleanPage(text: string) {
  const stored = storedPageBody(text, POSTS_PAGE_BLOCK_TYPES) || EMPTY_PAGE
  return JSON.stringify(withPostsSectionsBlock(JSON.parse(stored)))
}

async function pageRow(workspaceId: string, database: Pick<CustomShellDb, "select">) {
  const [row] = await database
    .select()
    .from(directoryPostPages)
    .where(eq(directoryPostPages.workspaceId, workspaceId))
    .limit(1)
  return row
}

function pageOf(row: Awaited<ReturnType<typeof pageRow>>): StoredPage {
  return {
    body: row?.body ? cleanPage(row.body) : JSON.stringify(defaultPostsPage()),
    locked: row?.locked ?? false,
    coverUrl: row?.coverUrl ?? null,
    coverImages: readCoverImages(row?.coverImages),
  }
}

async function upsertPage(
  workspaceId: string,
  values: Partial<{
    body: string
    locked: boolean
    coverUrl: string | null
    coverImages: string[]
    widgets: WidgetLayout
    sections: PostsSections
  }>,
  database: CustomShellDb
) {
  const at = now()
  await database
    .insert(directoryPostPages)
    .values({ workspaceId, body: "", locked: false, coverUrl: null, coverImages: [], sections: {}, ...values, updatedAt: at })
    .onConflictDoUpdate({ target: directoryPostPages.workspaceId, set: { ...values, updatedAt: at } })
}

export async function savePostsPageBody(workspaceId: string, body: string, database: CustomShellDb = db) {
  if (body.length > PAGE_MAX_LENGTH) throw new Error(POSTS_PAGE_ERRORS.tooLong)
  const page = pageOf(await pageRow(workspaceId, database))
  if (page.locked) throw new Error(POSTS_PAGE_ERRORS.locked)
  await upsertPage(workspaceId, { body: cleanPage(body) }, database)
}

export async function setPostsPageLock(workspaceId: string, locked: boolean, database: CustomShellDb = db) {
  await upsertPage(workspaceId, { locked }, database)
}

export async function setPostsPageCover(
  workspaceId: string,
  cover: { coverUrl: string | null; coverImages: string[] },
  database: CustomShellDb = db
) {
  await upsertPage(workspaceId, cover, database)
}

/** The Dashboards block's rows left out, and their dragged order. Overview is never in either. */
export type PostsSections = { hidden: PostsListSection[]; order: PostsListSection[] }

function readSections(value: unknown): PostsListSection[] {
  if (!Array.isArray(value)) return []
  return [
    ...new Set(
      value.filter((section): section is PostsListSection => (POSTS_LIST_SECTIONS as readonly unknown[]).includes(section))
    ),
  ]
}

export async function savePostsSections(workspaceId: string, sections: PostsSections, database: CustomShellDb = db) {
  await upsertPage(
    workspaceId,
    { sections: { hidden: readSections(sections.hidden), order: readSections(sections.order) } },
    database
  )
}

export async function getPostsWidgets(
  workspaceId: string,
  database: Pick<CustomShellDb, "select"> = db
): Promise<WidgetLayout> {
  const row = await pageRow(workspaceId, database)
  return cleanWidgetLayout(row?.widgets ?? DEFAULT_POSTS_WIDGETS, POSTS_WIDGET_IDS, DEFAULT_POSTS_WIDGETS)
}

export async function savePostsWidgets(workspaceId: string, layout: unknown, database: CustomShellDb = db) {
  const cleaned = cleanWidgetLayout(layout, POSTS_WIDGET_IDS, DEFAULT_POSTS_WIDGETS)
  await upsertPage(workspaceId, { widgets: cleaned }, database)
  return cleaned
}

const total = sql<number>`count(*)::int`

/** Each row's pill: everything the row holds, whatever its tab or filter. */
export type PostsSectionCounts = Record<PostsListSection, number>

async function postsSectionCounts(
  workspaceId: string,
  database: CustomShellDb = db
): Promise<PostsSectionCounts> {
  const countOf = async (table: typeof sitePosts | typeof postSeries | typeof postKinds | typeof postTemplates) => {
    const [row] = await database.select({ total }).from(table).where(eq(table.workspaceId, workspaceId))
    return row?.total ?? 0
  }
  const [posts, series, kinds, templates, [fields]] = await Promise.all([
    countOf(sitePosts),
    countOf(postSeries),
    countOf(postKinds),
    countOf(postTemplates),
    database
      .select({ total })
      .from(directoryCustomSections)
      .where(and(eq(directoryCustomSections.workspaceId, workspaceId), eq(directoryCustomSections.kind, "post"))),
  ])
  return { posts, series, kinds, templates, fields: fields?.total ?? 0 }
}

/** The site's categories with posts in them, whatever the stage, biggest first. */
async function postCategoryCounts(workspaceId: string, database: CustomShellDb = db) {
  return database
    .select({ id: categories.id, name: categories.name, count: total })
    .from(categoryRelationships)
    .innerJoin(categories, eq(categories.id, categoryRelationships.categoryId))
    .where(
      and(eq(categoryRelationships.workspaceId, workspaceId), eq(categoryRelationships.contentType, POST_CONTENT_TYPE))
    )
    .groupBy(categories.id, categories.name)
    .orderBy(desc(total), asc(categories.name))
}

/** What the left page's blocks draw, read again after something changed one of them. */
export async function postsPageBlocks(workspaceId: string, database: CustomShellDb = db) {
  const [counts, categoryCounts] = await Promise.all([
    postsSectionCounts(workspaceId, database),
    postCategoryCounts(workspaceId, database),
  ])
  return { counts, categories: categoryCounts }
}

export type PostsPageBlocks = Awaited<ReturnType<typeof postsPageBlocks>>

export async function getPostsPage(workspaceId: string, database: CustomShellDb = db) {
  const [row, blocks] = await Promise.all([pageRow(workspaceId, database), postsPageBlocks(workspaceId, database)])
  return {
    page: pageOf(row),
    sections: { hidden: readSections(row?.sections.hidden), order: readSections(row?.sections.order) },
    ...blocks,
  }
}

/** A post whose views moved: the last 7 days against the 7 before. */
export type PostMove = { id: string; title: string; views: number; change: number }

export type PostsOverview = {
  publishedThisMonth: number
  viewsThisWeek: number
  viewsWeekBefore: number
  unfinished: { idea: number; writing: number; ready: number }
  rising: PostMove[]
  falling: PostMove[]
  nobodyOpens: { rows: { id: string; title: string; publishedAt: Date }[]; total: number }
  mostRead: { id: string; title: string; views: number }[]
}

const LIST_ROWS = 5
/** A younger post has no week before to compare with. */
const MOVES_AFTER_DAYS = 14
const DAY_MS = 24 * 60 * 60 * 1000

export async function postsOverview(
  workspaceId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<PostsOverview> {
  const timeZone = await siteTimeZone(workspaceId, database)
  const monthStart = momentOnSiteDay(timeZone, `${siteDay(timeZone, at).slice(0, 7)}-01`, "00:00")
  const live = and(eq(sitePosts.workspaceId, workspaceId), eq(sitePosts.status, "published"))
  const week = postViewTotals(workspaceId, 7, database, at)
  const before = postViewsWeekBefore(workspaceId, database, at)
  const month = postViewTotals(workspaceId, 30, database, at)
  const weekViews = sql<number>`coalesce(${week.views}, 0)::int`.mapWith(Number)
  const change = sql<number>`(coalesce(${week.views}, 0) - coalesce(${before.views}, 0))::int`.mapWith(Number)
  const sumOf = (views: typeof week.views | typeof before.views) => sql<number>`coalesce(sum(${views}), 0)::int`.mapWith(Number)

  const [published, [thisWeek], [weekBefore], drafts, moves, nobody, mostRead] = await Promise.all([
    database
      .select({ total })
      .from(sitePosts)
      .where(and(live, gte(sitePosts.publishedAt, monthStart))),
    database.select({ views: sumOf(week.views) }).from(week),
    database.select({ views: sumOf(before.views) }).from(before),
    database
      .select({ stage: sitePosts.stage, total })
      .from(sitePosts)
      .where(and(eq(sitePosts.workspaceId, workspaceId), eq(sitePosts.status, "draft")))
      .groupBy(sitePosts.stage),
    database
      .select({ id: sitePosts.id, title: sitePosts.title, views: weekViews, change })
      .from(sitePosts)
      .leftJoin(week, eq(week.postId, sitePosts.id))
      .leftJoin(before, eq(before.postId, sitePosts.id))
      .where(
        and(
          live,
          lte(sitePosts.publishedAt, new Date(at.getTime() - MOVES_AFTER_DAYS * DAY_MS)),
          sql`${change} <> 0`
        )
      )
      .orderBy(desc(change), asc(sitePosts.title)),
    readPostsNobodyOpens(workspaceId, database, at),
    database
      .select({ id: sitePosts.id, title: sitePosts.title, views: month.views })
      .from(sitePosts)
      .innerJoin(month, eq(month.postId, sitePosts.id))
      .where(and(live, sql`${month.views} > 0`))
      .orderBy(desc(month.views), asc(sitePosts.title))
      .limit(LIST_ROWS),
  ])
  const draftsAt = (stage: string) => drafts.find((row) => row.stage === stage)?.total ?? 0
  return {
    publishedThisMonth: published[0]?.total ?? 0,
    viewsThisWeek: thisWeek?.views ?? 0,
    viewsWeekBefore: weekBefore?.views ?? 0,
    unfinished: { idea: draftsAt("idea"), writing: draftsAt("writing"), ready: draftsAt("ready") },
    rising: moves.filter((post) => post.change > 0).slice(0, LIST_ROWS),
    falling: moves
      .filter((post) => post.change < 0)
      .reverse()
      .slice(0, LIST_ROWS),
    nobodyOpens: { rows: nobody.slice(0, LIST_ROWS), total: nobody.length },
    mostRead,
  }
}
