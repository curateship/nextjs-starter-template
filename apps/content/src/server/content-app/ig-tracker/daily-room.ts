import { and, eq, inArray, isNotNull, isNull, or, sql, type SQL } from "drizzle-orm"

import { DAILY_POSTS, dailyChecksRoom } from "@/lib/content-app/ig-tracker/ig-tally"
import { trackerDay } from "@/server/content-app/ig-tracker/signed-out-way"
import { contentChannelDailyReads, contentIgTallies } from "@/server/content-app/schema"
import type { CustomShellDb } from "@/server/db"

/**
 * How many Instagram accounts the day's number can read every day
 * (`workspace/docs/ig-account-tracker.md`, "New posts"): the ones with their
 * own Daily check, and every account of a project with New posts every day.
 */

/** Said when the day has no posts for even one account. */
export const NO_POSTS_A_DAY =
  'The tracker has no posts a day to check with. Raise "Posts a day read with no account", or add a reading account, in the ⋮ of Projects, under Behaviour, then Instagram.'

/** The condition an Instagram account read every day meets, one read both ways meeting it once. */
export async function whereReadDaily(ownerId: string, database: CustomShellDb): Promise<SQL | undefined> {
  const projects = await database
    .select({ id: contentChannelDailyReads.projectId })
    .from(contentChannelDailyReads)
    .where(and(eq(contentChannelDailyReads.ownerId, ownerId), eq(contentChannelDailyReads.tracker, "instagram")))
  const ids = projects.flatMap((project) => (project.id ? [project.id] : []))
  return or(
    eq(contentIgTallies.dailyCheck, true),
    ids.length ? inArray(contentIgTallies.projectId, ids) : undefined,
    projects.length > ids.length ? isNull(contentIgTallies.projectId) : undefined
  )
}

/**
 * Whether the day holds every account read daily once `added` are too: how
 * many posts the day has and how many accounts that is, how many `added` are,
 * and how many others are read daily already.
 */
export async function roomForDaily(ownerId: string, added: SQL | undefined, database: CustomShellDb, at: Date) {
  const daily = await whereReadDaily(ownerId, database)
  const [[counts], { perDay }] = await Promise.all([
    database
      .select({ added: sql<number>`(count(*) filter (where ${added}))::int`, all: sql<number>`count(*)::int` })
      .from(contentIgTallies)
      .where(and(eq(contentIgTallies.ownerId, ownerId), eq(contentIgTallies.network, "instagram"), isNotNull(contentIgTallies.savedAt), eq(contentIgTallies.isSample, false), or(daily, added))),
    trackerDay(ownerId, database, at),
  ])
  const room = dailyChecksRoom(perDay)
  return { fits: counts.all <= room, perDay, room, added: counts.added, others: counts.all - counts.added, posts: counts.all * DAILY_POSTS }
}
