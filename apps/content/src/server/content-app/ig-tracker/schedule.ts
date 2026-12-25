import { and, asc, eq, isNotNull, isNull, lt, notInArray, or, sql } from "drizzle-orm"

import { dailyChecksRoom, type IgReadKind, type TrackerNetwork } from "@/lib/content-app/ig-tracker/ig-tally"
import { now } from "@/server/auth/security"
import { dailyNewPostsTick } from "@/server/content-app/ig-tracker/new-posts"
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
 * 2. **A project's new posts,** asked for with Get new posts or at its time
 *    each day (`new-posts.ts`). Somebody asked for these too.
 * 3. **Daily checks** due, a day after the last run (Part 16).
 * 4. **Weekly runs** due, a week after the last (Part 7).
 * 5. **Filling in** older posts (Part 3), oldest tally first, a few pages at
 *    a time, until the oldest post is read.
 *
 * Steps 3 to 5 run only with `VIRAL_WATCH_ENABLED=1`, like every background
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
  await dailyNewPostsTick("instagram", at, database)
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
  // An account wanted along with its project waits for tomorrow rather than be read by halves (`new-posts.ts`).
  const next = await nextRead(ownerId, background, at, database, "instagram", dailyChecksRoom(left) > 0)
  if (next) await queueIgRead(next.tally, next.kind, database, at, false)
}

type NextRead = { tally: ContentIgTallyRow; kind: IgReadKind }

/** The person's saved accounts with no read waiting or running. */
function free(ownerId: string, network: TrackerNetwork) {
  return and(
    eq(contentIgTallies.ownerId, ownerId),
    eq(contentIgTallies.network, network),
    isNotNull(contentIgTallies.savedAt),
    eq(contentIgTallies.isSample, false),
    isNull(contentIgTallies.readJobId),
    isNull(contentIgTallies.readKind)
  )
}

/**
 * The account whose project wants its new posts and has waited longest, read
 * as a daily check does. One that never had a read takes its first instead.
 */
export async function wantedRead(ownerId: string, network: TrackerNetwork, database: CustomShellDb = defaultDb): Promise<NextRead | null> {
  const [tally] = await database
    .select()
    .from(contentIgTallies)
    .where(and(free(ownerId, network), isNotNull(contentIgTallies.newPostsWantedAt)))
    .orderBy(asc(contentIgTallies.newPostsWantedAt), sql`${contentIgTallies.lastRunAt} asc nulls first`, asc(contentIgTallies.createdAt))
    .limit(1)
  return tally ? { tally, kind: tally.lastRunAt ? "daily" : "first" } : null
}

/**
 * The read this person's tracker does next on the network, in the day's
 * order, or null. TikTok Account Tracker's tick asks it too (`tiktok-read.ts`).
 * `roomForWanted` is false when the day has too few posts left for one more
 * account of a project.
 */
export async function nextRead(
  ownerId: string,
  background: boolean,
  at: Date,
  database: CustomShellDb = defaultDb,
  network: TrackerNetwork = "instagram",
  roomForWanted = true
): Promise<NextRead | null> {
  const mine = and(free(ownerId, network), or(isNull(contentIgTallies.readWaitUntil), lt(contentIgTallies.readWaitUntil, at)))
  const first = async (where: ReturnType<typeof and>, order: ReturnType<typeof asc> | ReturnType<typeof sql>) =>
    (await database.select().from(contentIgTallies).where(and(mine, where)).orderBy(order).limit(1))[0] ?? null

  const unread = await first(isNull(contentIgTallies.lastRunAt), asc(contentIgTallies.createdAt))
  if (unread) return { tally: unread, kind: "first" }
  const wanted = roomForWanted ? await wantedRead(ownerId, network, database) : null
  if (wanted) return wanted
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
