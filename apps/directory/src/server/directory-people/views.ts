import { and, asc, eq, gt, gte, lt, sql } from "drizzle-orm"

import type { ListingViewRange } from "@/lib/directory/listing-sort"
import type { PostViews, PostViewSpan } from "@/lib/posts/post-views"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { customShellTrafficDailyFacts } from "@/server/schema"
import { trafficDay } from "@/server/traffic"

/**
 * How often each person's page was opened (task people/01, Part 17), read from
 * the site's own daily counts, as a listing's are. Views from before an
 * address changed stay with the old address.
 */

const DAY_MS = 24 * 60 * 60 * 1000
const PATH = "/people/"

function firstDayOf(days: number, at: Date) {
  return trafficDay(new Date(at.getTime() - (days - 1) * DAY_MS))
}

/** One row per address with a view in the range, to join on the person's address. */
export function personViewTotals(workspaceId: string, days: ListingViewRange, database: CustomShellDb = db, at: Date = now()) {
  const facts = customShellTrafficDailyFacts
  return database
    .select({
      slug: sql<string>`substr(${facts.key}, ${PATH.length + 1}::int)`.as("person_slug"),
      views: sql<number>`sum(${facts.views})`.as("person_views"),
    })
    .from(facts)
    .where(
      and(
        eq(facts.workspaceId, workspaceId),
        eq(facts.dimension, "path"),
        sql`${facts.key} like ${`${PATH}%`}`,
        days === "all" ? undefined : gte(facts.day, firstDayOf(days, at))
      )
    )
    .groupBy(facts.key)
    .as("person_view_totals")
}

export type PersonViews = Pick<PostViews, "days" | "daily" | "total" | "previousTotal">

/** One person's views by day. A day nobody counted is left out rather than called zero. */
export async function readPersonViews(
  workspaceId: string,
  slug: string,
  days: PostViewSpan,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<PersonViews> {
  const facts = customShellTrafficDailyFacts
  const from = firstDayOf(days, at)
  const all = await database
    .select({ day: facts.day, views: facts.views })
    .from(facts)
    .where(
      and(
        eq(facts.workspaceId, workspaceId),
        eq(facts.dimension, "path"),
        eq(facts.key, `${PATH}${slug}`),
        gte(facts.day, firstDayOf(days * 2, at)),
        gt(facts.views, 0)
      )
    )
    .orderBy(asc(facts.day))
  const sum = (rows: typeof all) => rows.reduce((total, row) => total + row.views, 0)
  const daily = all.filter((row) => row.day >= from)
  return { days, daily, total: sum(daily), previousTotal: sum(all.filter((row) => row.day < from)) }
}

/** Everybody's views together, from `from` days ago up to `until` days ago. A role's page is not a person. */
export async function peopleViewsBetween(
  workspaceId: string,
  from: number,
  until: number,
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
        sql`${facts.key} like ${`${PATH}%`} and strpos(substr(${facts.key}, ${PATH.length + 1}::int), '/') = 0`,
        gte(facts.day, firstDayOf(from, at)),
        until > 0 ? lt(facts.day, firstDayOf(until, at)) : undefined
      )
    )
  return row?.views ?? 0
}
