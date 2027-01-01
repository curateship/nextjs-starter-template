import { and, asc, eq, gt, gte, inArray, lt, notInArray, sql, type SQLWrapper } from "drizzle-orm"

import type { ListingViewRange } from "@/lib/directory/listing-sort"
import type { PostViews, PostViewSpan } from "@/lib/posts/post-views"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { customShellTrafficDailyFacts } from "@/server/schema"
import { trafficDay } from "@/server/traffic"

/**
 * How often each page under one address, such as "/people/", was opened, read
 * from the site's own daily counts, as a listing's are. Views from before an
 * address changed stay with the old address.
 */

const DAY_MS = 24 * 60 * 60 * 1000

/** The first of the last `days` days, today being one of them, as the daily counts write it. */
export function firstDayOf(days: number, at: Date) {
  return trafficDay(new Date(at.getTime() - (days - 1) * DAY_MS))
}

/** One row per address with a view in the range, to join on the record's address. */
export function pageViewTotals(path: string, workspaceId: string, days: ListingViewRange, database: CustomShellDb = db, at: Date = now()) {
  const facts = customShellTrafficDailyFacts
  return database
    .select({
      slug: sql<string>`substr(${facts.key}, ${path.length + 1}::int)`.as("page_slug"),
      views: sql<number>`sum(${facts.views})`.as("page_views"),
    })
    .from(facts)
    .where(
      and(
        eq(facts.workspaceId, workspaceId),
        eq(facts.dimension, "path"),
        sql`${facts.key} like ${`${path}%`}`,
        days === "all" ? undefined : gte(facts.day, firstDayOf(days, at))
      )
    )
    .groupBy(facts.key)
    .as("page_view_totals")
}

/**
 * One record's views, to sort a list by. The site's totals are added up once and
 * looked up by `slug` for each row, so a list of any length reads them once.
 */
export function pageViewsOf(path: string, workspaceId: string, slug: SQLWrapper, days: ListingViewRange, database: CustomShellDb = db, at: Date = now()) {
  const totals = pageViewTotals(path, workspaceId, days, database, at)
  return sql<number>`coalesce(((select jsonb_object_agg(page_slug, page_views) from ${totals}) ->> ${slug})::int, 0)`
}

/** The views of the records on one page of a list, by address. One nobody opened is left out. */
export async function pageViewCounts(
  path: string,
  workspaceId: string,
  slugs: readonly string[],
  days: ListingViewRange,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<Map<string, number>> {
  if (!slugs.length) return new Map()
  const facts = customShellTrafficDailyFacts
  const rows = await database
    .select({ key: facts.key, views: sql<number>`sum(${facts.views})::int`.mapWith(Number) })
    .from(facts)
    .where(
      and(
        eq(facts.workspaceId, workspaceId),
        eq(facts.dimension, "path"),
        inArray(facts.key, slugs.map((slug) => `${path}${slug}`)),
        days === "all" ? undefined : gte(facts.day, firstDayOf(days, at))
      )
    )
    .groupBy(facts.key)
  return new Map(rows.map((row) => [row.key.slice(path.length), row.views]))
}

/** Views this week on an Overview: the last seven days, today included, and the seven before them. */
export type WeekOfViews = { viewsThisWeek: number; viewsWeekBefore: number }

export async function weekOfViews(
  path: string,
  workspaceId: string,
  otherPages: readonly string[],
  database: CustomShellDb = db,
  at: Date = now()
): Promise<WeekOfViews> {
  const [viewsThisWeek, viewsWeekBefore] = await Promise.all([
    pageViewsBetween(path, workspaceId, 7, 0, otherPages, database, at),
    pageViewsBetween(path, workspaceId, 14, 7, otherPages, database, at),
  ])
  return { viewsThisWeek, viewsWeekBefore }
}

/** One page's views by day. A day nobody counted is left out rather than called zero. */
export async function readPageViews(
  path: string,
  workspaceId: string,
  slug: string,
  days: PostViewSpan,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<PostViews> {
  const facts = customShellTrafficDailyFacts
  const from = firstDayOf(days, at)
  const all = await database
    .select({ day: facts.day, views: facts.views })
    .from(facts)
    .where(
      and(
        eq(facts.workspaceId, workspaceId),
        eq(facts.dimension, "path"),
        eq(facts.key, `${path}${slug}`),
        gte(facts.day, firstDayOf(days * 2, at)),
        gt(facts.views, 0)
      )
    )
    .orderBy(asc(facts.day))
  const sum = (rows: typeof all) => rows.reduce((total, row) => total + row.views, 0)
  const daily = all.filter((row) => row.day >= from)
  return { days, daily, total: sum(daily), previousTotal: sum(all.filter((row) => row.day < from)) }
}

/** Every record's views together, from `from` days ago up to `until` days ago, today being the first. A page deeper down, such as a role's, is not a record, and neither is one of `otherPages`. */
async function pageViewsBetween(
  path: string,
  workspaceId: string,
  from: number,
  until: number,
  otherPages: readonly string[],
  database: CustomShellDb = db,
  at: Date = now()
): Promise<number> {
  const facts = customShellTrafficDailyFacts
  const [row] = await database
    .select({ views: sql<number>`coalesce(sum(${facts.views}), 0)::int` })
    .from(facts)
    .where(
      and(
        eq(facts.workspaceId, workspaceId),
        eq(facts.dimension, "path"),
        sql`${facts.key} like ${`${path}%`} and strpos(substr(${facts.key}, ${path.length + 1}::int), '/') = 0`,
        otherPages.length ? notInArray(facts.key, otherPages.map((page) => `${path}${page}`)) : undefined,
        gte(facts.day, firstDayOf(from, at)),
        until > 0 ? lt(facts.day, firstDayOf(until, at)) : undefined
      )
    )
  return row?.views ?? 0
}
