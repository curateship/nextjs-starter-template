import { and, asc, eq, isNull, lte } from "drizzle-orm"

import type { DailyTime, DailyTracker, ProjectReadsState } from "@/lib/content-app/channel-tracker/new-videos"
import { knownTimeZone, nextLocalMinute } from "@/lib/social/waking"
import { uuid } from "@/server/auth/security"
import { contentChannelDailyReads } from "@/server/content-app/schema"
import type { CustomShellDb } from "@/server/db"

/**
 * The time each day a project is read for what is new, one for each project in
 * each tracker (`workspace/docs/tools.md`, "New videos";
 * `workspace/docs/ig-account-tracker.md`, "New posts"). What is read at that
 * time is each tracker's own.
 */

function dailyOf(ownerId: string, tracker: DailyTracker, projectId: string | null) {
  return and(
    eq(contentChannelDailyReads.ownerId, ownerId),
    eq(contentChannelDailyReads.tracker, tracker),
    projectId ? eq(contentChannelDailyReads.projectId, projectId) : isNull(contentChannelDailyReads.projectId)
  )
}

/** The project's time each day, or null for none. */
export async function dailyReadOf(ownerId: string, tracker: DailyTracker, projectId: string | null, database: CustomShellDb): Promise<ProjectReadsState["daily"]> {
  const [daily] = await database.select().from(contentChannelDailyReads).where(dailyOf(ownerId, tracker, projectId)).limit(1)
  return daily ? { minuteOfDay: daily.minuteOfDay, timeZone: daily.timeZone, nextRunAt: daily.nextRunAt.toISOString() } : null
}

/** Saves the project's time each day, on the clock of the person's time zone, or with null takes it off. */
export async function saveDailyRead(ownerId: string, tracker: DailyTracker, projectId: string | null, daily: DailyTime | null, database: CustomShellDb, at: Date): Promise<void> {
  if (!daily) {
    await database.delete(contentChannelDailyReads).where(dailyOf(ownerId, tracker, projectId))
    return
  }
  const timeZone = knownTimeZone(daily.timeZone)
  const values = { minuteOfDay: daily.minuteOfDay, timeZone, nextRunAt: nextDailyRun(at, timeZone, daily.minuteOfDay), updatedAt: at }
  // Made if missing, then set: the unique index is over an expression, which an upsert here cannot name.
  await database.insert(contentChannelDailyReads).values({ id: uuid(), ownerId, tracker, projectId, ...values }).onConflictDoNothing()
  await database.update(contentChannelDailyReads).set(values).where(dailyOf(ownerId, tracker, projectId))
}

/** The next time that zone's clock reads the minute, always after `at`. */
function nextDailyRun(at: Date, timeZone: string, minuteOfDay: number): Date {
  const next = nextLocalMinute(new Date(at.getTime() + 1), timeZone, minuteOfDay)
  if (next > at) return next
  // The night the clocks go forward has no 2:30, and the time found is an hour early, which may have passed. Looked
  // for again from after the change, it is the next day's.
  return nextLocalMinute(new Date(at.getTime() + 2 * 60 * 60_000), timeZone, minuteOfDay)
}

/**
 * Runs `each` for every project of the tracker whose time has come. The next
 * time is written first and only by one of two overlapping ticks. A time
 * missed while the server was off runs once as it comes back, however many
 * days went by.
 */
export async function forDueDailyReads(
  tracker: DailyTracker,
  each: (project: { ownerId: string; projectId: string | null }) => Promise<unknown>,
  at: Date,
  database: CustomShellDb
): Promise<void> {
  const due = await database
    .select()
    .from(contentChannelDailyReads)
    .where(and(eq(contentChannelDailyReads.tracker, tracker), lte(contentChannelDailyReads.nextRunAt, at)))
    .orderBy(asc(contentChannelDailyReads.nextRunAt))
    .limit(50)
  for (const daily of due) {
    const [claimed] = await database
      .update(contentChannelDailyReads)
      .set({ nextRunAt: nextDailyRun(at, daily.timeZone, daily.minuteOfDay) })
      .where(and(eq(contentChannelDailyReads.id, daily.id), eq(contentChannelDailyReads.nextRunAt, daily.nextRunAt)))
      .returning({ id: contentChannelDailyReads.id })
    if (claimed) await each({ ownerId: daily.ownerId, projectId: daily.projectId })
  }
}
