import { and, asc, desc, eq, gte, lte, sql } from "drizzle-orm"

import type { PostsListSection } from "@/lib/posts/posts-dashboard-search"
import { momentOnSiteDay, siteDay } from "@/lib/posts/site-day"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { readDashboardPage } from "@/server/directory/dashboard-pages"
import { directoryCustomSections } from "@/server/directory/schema"
import { siteTimeZone } from "@/server/directory/settings"
import { postViewsWeekBefore, postViewTotals } from "@/server/posts/addresses"
import { postKinds, postTemplates, postSeries, sitePosts } from "@/server/posts/schema"
import { postsNeedingYou, readPostsNobodyOpens, readPostUpkeep } from "@/server/posts/upkeep"

/**
 * The Posts dashboard's own records (task posts/01, Part 1): the site's left
 * page, its Dashboards block's rows and Overview's layout, every row's count,
 * the categories, and Overview's figures. The same shape as the Events dashboard's (`server/events/events-dashboard.ts`).
 * Admin only, and every read and write is the site's own.
 */

const total = sql<number>`count(*)::int`

/** Each row's pill: everything the row holds, whatever its tab or filter. */
export type PostsSectionCounts = Record<PostsListSection, number>

export async function postsSectionCounts(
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

export async function getPostsPage(workspaceId: string, database: CustomShellDb = db) {
  const [kept, counts] = await Promise.all([readDashboardPage("posts", workspaceId, database), postsSectionCounts(workspaceId, database)])
  return { ...kept, counts }
}

/** A post whose views moved: the last 7 days against the 7 before. */
export type PostMove = { id: string; title: string; views: number; change: number }

export type PostsOverview = {
  /** The number on the Needs you tab. */
  waiting: number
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

  const [upkeep, published, [thisWeek], [weekBefore], drafts, moves, nobody, mostRead] = await Promise.all([
    readPostUpkeep(workspaceId, database, at),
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
    waiting: postsNeedingYou(upkeep).length,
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
