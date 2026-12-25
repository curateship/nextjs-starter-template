import { and, asc, eq, isNotNull, isNull, lt, notInArray, or, sql } from "drizzle-orm"

import type { IgReadKind, TrackerNetwork } from "@/lib/content-app/ig-tracker/ig-tally"
import { now } from "@/server/auth/security"
import { FAILED_WAIT_MS } from "@/server/content-app/ig-tracker/read"
import { claimSignedOutRead, instagramFetch, readSignedOut } from "@/server/content-app/ig-tracker/signed-out"
import { trackerDay } from "@/server/content-app/ig-tracker/signed-out-way"
import { queueIgRead } from "@/server/content-app/ig-tracker/tallies"
import { contentIgTallies, type ContentIgTallyRow } from "@/server/content-app/schema"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { promoJobs } from "@/server/social/schema"
import { backgroundReadsEnabled } from "@/server/viral/watch-switch"

/**
 * IG Account Tracker's own tick (`workspace/docs/ig-account-tracker.md`),
 * every pass of the ticker. Each person's tracker reads one account at a time,
 * so a pass queues at most one read a person, and only while the tracker has
 * posts left today, with no account or on a reading account. The pass then
 * starts one waiting read with no account (`signed-out.ts`). The order each
 * day:
 *
 * 1. **Accounts pasted several at once** and not read yet (Part 15). These
 *    were pressed, so like a pasted YT channel they read whether or not
 *    background reads are on.
 * 2. **Daily checks** due, a day after the last run (Part 16).
 * 3. **Weekly runs** due, a week after the last (Part 7).
 * 4. **Filling in** older posts (Part 3), oldest tally first, a few pages at
 *    a time, until the oldest post is read.
 *
 * Steps 2 to 4 run only with `VIRAL_WATCH_ENABLED=1`, like every background
 * read in the app, so a developer's machine never reads on its own. A tally
 * whose last read failed waits an hour before the tick tries it again, and a
 * week after Instagram said there is no such account or it is private
 * (`readWaitUntil`, `read.ts`).
 */

const DAY_MS = 24 * 60 * 60 * 1000
const WEEK_MS = 7 * DAY_MS

/** `reading` is the read this pass started, handed back inside an object so that nobody waits for it by awaiting the pass. */
export async function igTrackerTick(at: Date = now(), database: CustomShellDb = defaultDb, fetcher: typeof instagramFetch = instagramFetch): Promise<{ reading: Promise<void> | null }> {
  await settleEndedReads(at, database)
  const owners = await database
    .selectDistinct({ ownerId: contentIgTallies.ownerId })
    .from(contentIgTallies)
    .where(and(eq(contentIgTallies.network, "instagram"), isNotNull(contentIgTallies.savedAt), eq(contentIgTallies.isSample, false)))
  const background = backgroundReadsEnabled()
  for (const { ownerId } of owners) {
    try {
      await tickOwner(ownerId, background, at, database)
    } catch (error) {
      console.error("IG Account Tracker's tick failed for one person", ownerId, error)
    }
  }
  const claimed = await claimSignedOutRead(at, database)
  return {
    reading: claimed && readSignedOut(claimed, database, fetcher).catch((error: unknown) => console.error("An Instagram tally's read failed to finish", claimed.id, error)),
  }
}

/**
 * A read whose job ended without writing (given up after its last try, or
 * cancelled on the Jobs list) lets go of its tally, with the job's own words.
 */
async function settleEndedReads(at: Date, database: CustomShellDb) {
  const held = await database
    .select({ id: contentIgTallies.id, jobId: contentIgTallies.readJobId, status: promoJobs.status, error: promoJobs.lastError })
    .from(contentIgTallies)
    .innerJoin(promoJobs, eq(promoJobs.id, contentIgTallies.readJobId))
    .where(and(isNotNull(contentIgTallies.readJobId), notInArray(promoJobs.status, ["queued", "running"])))
  for (const row of held) {
    await database
      .update(contentIgTallies)
      .set({
        readJobId: null,
        readKind: null,
        ...(row.status === "done"
          ? {}
          : { readError: row.error.slice(0, 1_000) || "The read stopped before it finished. Click Run again.", readErrorAt: at, readWaitUntil: new Date(at.getTime() + FAILED_WAIT_MS) }),
        updatedAt: at,
      })
      .where(and(eq(contentIgTallies.id, row.id), eq(contentIgTallies.readJobId, row.jobId ?? "")))
  }
}

async function tickOwner(ownerId: string, background: boolean, at: Date, database: CustomShellDb) {
  // One read at a time for each person: one already waiting or running holds the rest.
  const [waiting] = await database
    .select({ id: contentIgTallies.id })
    .from(contentIgTallies)
    .where(and(eq(contentIgTallies.ownerId, ownerId), eq(contentIgTallies.network, "instagram"), or(isNotNull(contentIgTallies.readJobId), isNotNull(contentIgTallies.readKind))))
    .limit(1)
  if (waiting) return
  const { left } = await trackerDay(ownerId, database, at)
  if (left <= 0) return
  const next = await nextRead(ownerId, background, at, database)
  if (next) await queueIgRead(next.tally, next.kind, database, at, false)
}

/**
 * The read this person's tracker does next on the network, in the day's
 * order, or null. TikTok Account Tracker's tick asks it too (`tiktok-read.ts`).
 */
export async function nextRead(
  ownerId: string,
  background: boolean,
  at: Date,
  database: CustomShellDb = defaultDb,
  network: TrackerNetwork = "instagram"
): Promise<{ tally: ContentIgTallyRow; kind: IgReadKind } | null> {
  const mine = and(
    eq(contentIgTallies.ownerId, ownerId),
    eq(contentIgTallies.network, network),
    isNotNull(contentIgTallies.savedAt),
    eq(contentIgTallies.isSample, false),
    isNull(contentIgTallies.readJobId),
    isNull(contentIgTallies.readKind),
    or(isNull(contentIgTallies.readWaitUntil), lt(contentIgTallies.readWaitUntil, at))
  )
  const first = async (where: ReturnType<typeof and>, order: ReturnType<typeof asc> | ReturnType<typeof sql>) =>
    (await database.select().from(contentIgTallies).where(and(mine, where)).orderBy(order).limit(1))[0] ?? null

  const unread = await first(isNull(contentIgTallies.lastRunAt), asc(contentIgTallies.createdAt))
  if (unread) return { tally: unread, kind: "first" }
  if (!background) return null
  const daily = await first(
    and(eq(contentIgTallies.dailyCheck, true), lt(contentIgTallies.lastRunAt, new Date(at.getTime() - DAY_MS))),
    asc(contentIgTallies.lastRunAt)
  )
  if (daily) return { tally: daily, kind: "daily" }
  const weekly = await first(
    and(isNotNull(contentIgTallies.lastRunAt), or(isNull(contentIgTallies.weeklyRunAt), lt(contentIgTallies.weeklyRunAt, new Date(at.getTime() - WEEK_MS)))),
    sql`${contentIgTallies.weeklyRunAt} asc nulls first`
  )
  if (weekly) return { tally: weekly, kind: "weekly" }
  const fill = await first(
    and(isNotNull(contentIgTallies.lastRunAt), eq(contentIgTallies.fillDone, false), eq(contentIgTallies.isPrivate, false), or(isNotNull(contentIgTallies.fillCursor), isNotNull(contentIgTallies.signedOutCursor))),
    asc(contentIgTallies.createdAt)
  )
  if (fill) return { tally: fill, kind: "fill" }
  return null
}
