import { and, asc, eq, gt, gte, isNull, lt, or, sql } from "drizzle-orm"

import type { ListingViewRange } from "@/lib/directory/listing-sort"
import type { PostViews, PostViewSpan } from "@/lib/posts/post-views"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { postAddresses } from "@/server/posts/schema"
import { customShellTrafficDailyFacts } from "@/server/schema"
import { trafficDay } from "@/server/traffic"

const DAY_MS = 24 * 60 * 60 * 1000

/** Every post page sits under this, and that address is the traffic key. */
const POST_PATH_PREFIX = "/posts/"

/**
 * A post's views follow it to a new address (task posts/01, Part 36).
 *
 * The tracker counts views by address and day, not by post. So each post keeps
 * a list of the addresses it has had and the days it held them, and a view
 * belongs to whichever post held that address that day. `old_addresses` can't
 * answer this: when another post takes an old address its forward is deleted,
 * and the first post would lose the views it had there.
 *
 * A post keeps an address it has moved away from until another post takes it,
 * because a shared link to it still leads to that post.
 */
export async function takePostAddress(
  tx: CustomShellDb,
  workspaceId: string,
  postId: string,
  slug: string,
  at: Date = now()
): Promise<void> {
  const day = trafficDay(at)
  const [holder] = await tx
    .select({ id: postAddresses.id, postId: postAddresses.postId })
    .from(postAddresses)
    .where(
      and(eq(postAddresses.workspaceId, workspaceId), eq(postAddresses.slug, slug), isNull(postAddresses.untilDay))
    )
    .limit(1)
  if (holder?.postId === postId) return
  if (holder) await tx.update(postAddresses).set({ untilDay: day }).where(eq(postAddresses.id, holder.id))
  await tx.insert(postAddresses).values({ id: uuid(), workspaceId, postId, slug, fromDay: day })
}

export function firstTrafficDay(days: number, at: Date): string {
  return trafficDay(new Date(at.getTime() - (days - 1) * DAY_MS))
}

/** The tracker's rows that belong to a post: its addresses, on the days it held them. */
function factsOfAddress() {
  const facts = customShellTrafficDailyFacts
  return and(
    eq(facts.workspaceId, postAddresses.workspaceId),
    eq(facts.dimension, "path"),
    // The Posts page itself is "/posts", with no slash after it, so its own
    // visits are never added to a post's.
    eq(facts.key, sql`${POST_PATH_PREFIX} || ${postAddresses.slug}`),
    or(isNull(postAddresses.fromDay), gte(facts.day, postAddresses.fromDay)),
    or(isNull(postAddresses.untilDay), lt(facts.day, postAddresses.untilDay))
  )
}

/**
 * Views between two days, the first included and the last not. Either may be
 * left open. The column takes its table's name, because the database can't
 * tell two columns called "views" apart when a list joins both.
 */
function postViewsBetween(
  workspaceId: string,
  span: { from: string | null; until: string | null },
  name: string,
  database: CustomShellDb
) {
  const facts = customShellTrafficDailyFacts
  return database
    .select({
      postId: postAddresses.postId,
      views: sql<number>`coalesce(sum(${facts.views}), 0)::int`.mapWith(Number).as(`${name}_total`),
    })
    .from(postAddresses)
    .innerJoin(facts, factsOfAddress())
    .where(
      and(
        eq(postAddresses.workspaceId, workspaceId),
        span.from ? gte(facts.day, span.from) : undefined,
        span.until ? lt(facts.day, span.until) : undefined
      )
    )
    .groupBy(postAddresses.postId)
    .as(name)
}

/**
 * One site's views by post, as a table a list can join on: one sum per post
 * beats a count per row when the list reads fifty posts at a time.
 *
 * Only the daily rows the tracker wrote are summed. A day nobody opened the
 * post has no row, and nothing here makes one up, so a range with no visits
 * adds up to nothing rather than to a row of counted zeros.
 */
export function postViewTotals(
  workspaceId: string,
  days: ListingViewRange,
  database: CustomShellDb = db,
  at: Date = now()
) {
  return postViewsBetween(
    workspaceId,
    { from: days === "all" ? null : firstTrafficDay(days, at), until: null },
    "post_views",
    database
  )
}

/** The seven days before the last seven, for Rising and falling. */
export function postViewsWeekBefore(workspaceId: string, database: CustomShellDb = db, at: Date = now()) {
  return postViewsBetween(
    workspaceId,
    { from: firstTrafficDay(14, at), until: firstTrafficDay(7, at) },
    "post_views_before",
    database
  )
}

/** One post's views by day, at every address it has had, for the Views tab of its ⋮. */
export async function readPostViews(
  workspaceId: string,
  postId: string,
  days: PostViewSpan,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<PostViews> {
  const facts = customShellTrafficDailyFacts
  const from = firstTrafficDay(days, at)
  const rows = await database
    .select({ day: facts.day, views: sql<number>`sum(${facts.views})::int`.mapWith(Number) })
    .from(postAddresses)
    .innerJoin(facts, factsOfAddress())
    .where(
      and(
        eq(postAddresses.workspaceId, workspaceId),
        eq(postAddresses.postId, postId),
        gte(facts.day, firstTrafficDay(days * 2, at)),
        gt(facts.views, 0)
      )
    )
    .groupBy(facts.day)
    .orderBy(asc(facts.day))
  const sum = (some: typeof rows) => some.reduce((so, row) => so + row.views, 0)
  const daily = rows.filter((row) => row.day >= from)
  return {
    days,
    daily,
    total: sum(daily),
    previousTotal: sum(rows.filter((row) => row.day < from)),
    busiestDay: daily.reduce<PostViews["busiestDay"]>((best, row) => (!best || row.views > best.views ? row : best), null),
  }
}
