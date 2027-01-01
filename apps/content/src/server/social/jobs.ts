import { and, asc, desc, eq, inArray, sql } from "drizzle-orm"

import { uuid } from "@/server/auth/security"
import { brakedApps } from "@/server/bans/rules"
import { db as defaultDb, type CustomShellDb } from "@/server/db"

import { IG_READER_JOB_KINDS, LINKEDIN_SEARCHER_JOB_KINDS, READER_JOB_KINDS, WRITE_JOB_KINDS, X_SEARCHER_JOB_KINDS, type JobKind } from "@/lib/social/options"
import { PHONE_LANE_PREFIX, phoneLane } from "@/lib/phones/options"

import { readerProfile } from "./behaviour"
import { readBrowserProgram } from "./browser-program"
import { ringForFailure } from "./failures"
import { settleFailedMediumJob } from "./medium/settle"
import { promoAccounts, promoJobs } from "./schema"
import { pickLinkedinSearcher } from "./linkedin/searchers"
import { igPoolFor, pickIgReader } from "@/server/content-app/ig-research/readers"
import { settleFailedIgJob } from "@/server/content-app/ig-research/run"
import { settleFailedLinkedinJob } from "./linkedin/settle"
import { pickSearcher } from "./x/searchers"
import { settleFailedXJob } from "./x/settle"
import { settleFailedYoutubeJob } from "./youtube/settle"

/**
 * The queue between the screen and the browser.
 *
 * A search through a real browser takes tens of seconds, and the shell's one
 * ticker fires every fifteen. Putting browser work on that ticker would hold
 * up every other job in the app, so the screen writes a row here and a process
 * of its own picks it up.
 *
 * The claiming is the shell's own, copied from `@/server/automations/engine`
 * rather than invented: one statement that picks and claims together, a claim
 * that expires so a worker that vanished hands its job back, and an attempt
 * count so an abandoned job stops instead of being retried forever in silence.
 */

/**
 * A claim older than this belonged to a worker that is gone.
 *
 * Ten minutes, longer than the slowest ordinary job: opening a cold browser
 * can take five. Shorter, a second copy of the browser program could call a
 * job still working abandoned.
 */
const CLAIM_TIMEOUT_MINUTES = 10

/**
 * A comment and a warm-up are whole visits to Reddit: minutes in the feed,
 * then a comment typed at a person's pace, then a little more feed. The
 * browser allows the visit 15 minutes (`docker/browser/launch.py`), and a cold
 * browser can take five to open, so their claims last 25. Shorter, a comment
 * still being typed could be called abandoned and reported as failed after it
 * posted. A health reading and a read of an inbox get the same: on a phone each
 * may wait five minutes behind the phone's other actions, then take six, and
 * a read is followed by a sign-in look, so ten minutes could run out while the
 * phone is still reading.
 */
const VISIT_CLAIM_TIMEOUT_MINUTES = 25

/** Three goes, then the job stays failed and says so on screen. A comment gets one. */
const MAX_ATTEMPTS = 3

/** The writing kinds as a SQL list, for the statement below. Fixed words, never input. */
const WRITES = sql.raw(WRITE_JOB_KINDS.map((kind) => `'${kind}'`).join(", "))

/** What an abandoned delete or edit says, since it is never tried again either. */
const CHANGE_ABANDONED =
  "The browser stopped part-way through changing the comment. It is not tried again. Open the comment on Reddit to see whether the change went through."

/** What an abandoned Instagram or TikTok post says, since it is never tried again. */
const POST_ABANDONED =
  "The phone stopped part-way through posting. It is not tried again, because the post may already be up. Open the account in the app before posting again."

/** What an abandoned profile change says. */
const PROFILE_ABANDONED =
  "The phone stopped part-way through changing the profile. It is not tried again. Open the profile in the app to see what changed."

/** What an abandoned answer to a message or comment says. */
const INBOX_REPLY_ABANDONED =
  "The phone stopped part-way through sending the answer. It is not tried again, because it may already have gone. Open the conversation in the app before sending again."

/** What an abandoned Medium response, article, edit, delete or list add says. */
const MEDIUM_ABANDONED =
  "The browser stopped part-way through. It is not tried again, because it may already be on Medium. Look at it on Medium before trying again."

/**
 * A LinkedIn post can be a newsletter issue typed at a person's pace for up to
 * 30 minutes (`linkedin.newsletter` in `docker/browser/launch.py`), so its
 * claim is given longer than a visit's before it counts as abandoned.
 */
const LINKEDIN_PUBLISH_CLAIM_TIMEOUT_MINUTES = 40

/**
 * A YouTube upload can be a long video on a slow line: the browser allows it
 * 40 minutes (`youtube.upload` in `docker/browser/launch.py`) and the app
 * waits 42 (`UPLOAD_TIMEOUT_MS` in `youtube/calls.ts`). Around that, a cold
 * browser can take 5 minutes to open, a phone can hold the step 5 minutes
 * behind its other actions, the subtitles after it can take 10.5 minutes
 * (`youtube.subtitles`, youtube/subtitles.md), and the look at who is signed
 * in runs after, so its claim lasts 75. Shorter, an upload that went up could
 * be called abandoned while that look was still running, and the bell would
 * say it failed.
 */
const YOUTUBE_UPLOAD_CLAIM_TIMEOUT_MINUTES = 75

/** What an abandoned YouTube upload says, since it is never tried again. */
const YOUTUBE_ABANDONED =
  "The upload stopped part-way. It is not tried again, because the video may already be on YouTube. Look at the channel in YouTube Studio before uploading again."

/** What an abandoned LinkedIn comment, post, edit, delete, connect or accept says. */
const LINKEDIN_ABANDONED =
  "The browser stopped part-way through. It is not tried again, because it may already be on LinkedIn. Look at it on LinkedIn before trying again."

/** What an abandoned X reply, post, edit, delete, follow or list add says. */
const X_ABANDONED =
  "The browser stopped part-way through. It is not tried again, because it may already be on X. Look at it on X before trying again."

/** What an abandoned comment says, since it is never tried again. */
const COMMENT_ABANDONED =
  "The browser stopped part-way through posting. It is not tried again, because the comment may already be on Reddit. Check the post before posting again."

export type QueuedJob = {
  id: string
  userId: string
  kind: JobKind
  payload: Record<string, unknown>
  attempts: number
  /**
   * The profile it was filed under, or `phone:` and a phone's id, which keeps
   * it from running beside another job there.
   */
  lane: string | null
}

/**
 * Which jobs a lane of the program takes. Browser lanes take profile jobs, up
 * to the browser limit; phone lanes take phone jobs, up to the limit in
 * The ⋮ of Anti Detect, under Phones. A phone job waiting on its phone never holds a browser's
 * place, and the other way round.
 */
export type JobPool = "browser" | "phone"

/**
 * Serialises claims across every copy of the browser program, so checking
 * that a lane is free and taking its job happen as one step. The number is
 * arbitrary and only ever compared with itself.
 */
const CLAIM_LOCK_KEY = 7718235309136512n

/**
 * Adds a job. The screen never waits for it. `runAfter` holds it back until
 * then: a comment pressed outside the account's waking hours, or the daily
 * warm-up at the time picked for it.
 *
 * A reader job with no reader picked is refused here, so the person who
 * pressed the button reads why at once.
 */
export async function queueJob(
  userId: string,
  kind: JobKind,
  payload: Record<string, unknown>,
  db: CustomShellDb = defaultDb,
  runAfter: Date | null = null,
  /** Given when a record names its job before the job exists, so the two never disagree. */
  id: string = uuid()
): Promise<string> {
  const lane = await laneFor(userId, kind, payload, db)
  await db.insert(promoJobs).values({ id, userId, kind, payload, lane, runAfter })
  return id
}

/**
 * The account a job works as, the one rule both the queue and the runner use.
 *
 * A comment names its account, because it was written for one. A search or a
 * thread is the person's Reddit work: their oldest Reddit account. Ordered,
 * so the lane a job is filed under is the profile it then runs in; with two
 * accounts and no order, the two could pick different ones, and two jobs would
 * drive one browser at once.
 */
export async function jobAccount(
  userId: string,
  payload: Record<string, unknown>,
  db: CustomShellDb = defaultDb
): Promise<typeof promoAccounts.$inferSelect | null> {
  const named = typeof payload.accountId === "string" ? payload.accountId : ""
  const [account] = await db
    .select()
    .from(promoAccounts)
    .where(
      named
        ? and(eq(promoAccounts.id, named), eq(promoAccounts.userId, userId))
        : and(eq(promoAccounts.userId, userId), eq(promoAccounts.platform, "reddit"))
    )
    .orderBy(asc(promoAccounts.createdAt), asc(promoAccounts.id))
    .limit(1)
  return account ?? null
}

/**
 * The profile a job works in, which is its lane: the one a dashboard job
 * names, the reader for a reader job, an X search account for an X read
 * (the one with the most views left today), or its account's profile, or its
 * account's phone as `phone:<id>`. Null when there is none, so the job is its
 * own lane and is refused when it runs.
 */
async function laneFor(
  userId: string,
  kind: JobKind,
  payload: Record<string, unknown>,
  db: CustomShellDb
): Promise<string | null> {
  if (typeof payload.profileId === "string" && payload.profileId) return payload.profileId
  if (READER_JOB_KINDS.includes(kind)) return (await readerProfile(userId, db)).id
  if (X_SEARCHER_JOB_KINDS.includes(kind)) return (await pickSearcher(userId, db)).profileId
  if (LINKEDIN_SEARCHER_JOB_KINDS.includes(kind)) return (await pickLinkedinSearcher(userId, db)).profileId
  if (IG_READER_JOB_KINDS.includes(kind)) return (await pickIgReader(userId, db, new Date(), igPoolFor(kind, payload))).profileId
  const account = await jobAccount(userId, payload, db)
  if (account?.phoneId) return phoneLane(account.phoneId)
  return account?.profileId ?? null
}

/**
 * Takes the oldest waiting job in a lane that has nothing running, or null.
 *
 * Jobs for one profile run one at a time and in order, because a browser has
 * one page and one driver; jobs for different profiles run side by side. The
 * check and the claim are one statement, made under a lock every copy of the
 * browser program shares, so two copies cannot both start work on one
 * profile. A job from before lanes has none and is never held back.
 *
 * `FOR UPDATE SKIP LOCKED` keeps a reader outside the lock from blocking on a
 * row being taken. Every column is qualified: an unqualified name in a raw
 * statement resolves against the wrong table without complaining about it.
 */
export async function claimNextJob(
  claimToken: string,
  db: CustomShellDb = defaultDb,
  pool: JobPool = "browser"
): Promise<QueuedJob | null> {
  await failExpiredClaims(db)

  // A phone job waits, untouched, while its phone is held, while a person
  // controls it from its screen window, and while the whole rack is paused.
  const inPool =
    pool === "phone"
      ? sql`"inner"."lane" LIKE ${`${PHONE_LANE_PREFIX}%`}
          AND NOT EXISTS (
            SELECT 1 FROM "promo_phones" AS "phone"
            WHERE "phone"."id" = substr("inner"."lane", ${PHONE_LANE_PREFIX.length + 1})
              AND ("phone"."held" OR "phone"."control_until" > now())
          )
          AND NOT EXISTS (
            SELECT 1 FROM "promo_phone_settings" AS "rack"
            WHERE "rack"."id" = 'default' AND "rack"."paused_at" IS NOT NULL
          )`
      : sql`("inner"."lane" IS NULL OR "inner"."lane" NOT LIKE ${`${PHONE_LANE_PREFIX}%`})`

  const claimed = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${CLAIM_LOCK_KEY.toString()}::bigint)`)
    return tx.execute(sql`
      UPDATE "promo_jobs"
      SET "claim_token" = ${claimToken},
          "claimed_at" = now(),
          "status" = 'running',
          "attempts" = "promo_jobs"."attempts" + 1
      WHERE "promo_jobs"."id" IN (
        SELECT "inner"."id" FROM "promo_jobs" AS "inner"
        WHERE "inner"."status" = 'queued'
          AND ("inner"."run_after" IS NULL OR "inner"."run_after" <= now())
          AND ${inPool}
          AND (
            "inner"."lane" IS NULL
            OR NOT EXISTS (
              SELECT 1 FROM "promo_jobs" AS "busy"
              WHERE "busy"."status" = 'running' AND "busy"."lane" = "inner"."lane"
            )
          )
        ORDER BY "inner"."created_at" ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      )
      RETURNING "promo_jobs"."id",
                "promo_jobs"."user_id",
                "promo_jobs"."kind",
                "promo_jobs"."payload",
                "promo_jobs"."attempts",
                "promo_jobs"."lane"
    `)
  })

  const row = (
    claimed.rows as Array<{
      id: string
      user_id: string
      kind: JobKind
      payload: Record<string, unknown>
      attempts: number
      lane: string | null
    }>
  )[0]
  if (!row) return null

  return {
    id: row.id,
    userId: row.user_id,
    kind: row.kind,
    payload: row.payload ?? {},
    attempts: row.attempts,
    lane: row.lane,
  }
}

/**
 * Hands back a job whose worker disappeared.
 *
 * A job that has been abandoned three times is marked failed rather than
 * queued again, because the fourth attempt would fail the same way and the
 * loop would never notice it was stuck.
 *
 * A job that writes to Reddit (a comment, an answer, a post, an edit or a
 * delete) is never handed back. Its worker may have died after Reddit took
 * it, and a second go would post it twice, so it is marked failed on the
 * first abandonment, the bell rings, and a person checks the post.
 */
export async function failExpiredClaims(
  db: CustomShellDb = defaultDb
): Promise<number> {
  const recovered = await db.execute(sql`
    UPDATE "promo_jobs"
    SET "status" = CASE
          WHEN "promo_jobs"."kind" IN (${WRITES}) THEN 'failed'
          WHEN "promo_jobs"."attempts" >= ${MAX_ATTEMPTS} THEN 'failed'
          ELSE 'queued'
        END,
        "claim_token" = NULL,
        "claimed_at" = NULL,
        "last_error" = CASE
          WHEN "promo_jobs"."kind" IN ('delete_comment', 'edit_comment')
            THEN ${CHANGE_ABANDONED}
          WHEN "promo_jobs"."kind" = 'app_post' THEN ${POST_ABANDONED}
          WHEN "promo_jobs"."kind" = 'app_profile' THEN ${PROFILE_ABANDONED}
          WHEN "promo_jobs"."kind" = 'inbox_reply' THEN ${INBOX_REPLY_ABANDONED}
          WHEN "promo_jobs"."kind" IN ('medium_respond', 'medium_publish', 'medium_edit', 'medium_delete', 'medium_list_add')
            THEN ${MEDIUM_ABANDONED}
          WHEN "promo_jobs"."kind" IN ('x_reply', 'x_publish', 'x_edit', 'x_delete', 'x_follow', 'x_list_add')
            THEN ${X_ABANDONED}
          WHEN "promo_jobs"."kind" IN ('linkedin_comment', 'linkedin_publish', 'linkedin_edit', 'linkedin_delete', 'linkedin_connect', 'linkedin_accept')
            THEN ${LINKEDIN_ABANDONED}
          WHEN "promo_jobs"."kind" = 'youtube_upload' THEN ${YOUTUBE_ABANDONED}
          WHEN "promo_jobs"."kind" IN (${WRITES})
            THEN ${COMMENT_ABANDONED}
          WHEN "promo_jobs"."attempts" >= ${MAX_ATTEMPTS}
            THEN 'The browser stopped part-way through, three times.'
          ELSE "promo_jobs"."last_error"
        END,
        "finished_at" = CASE
          WHEN "promo_jobs"."kind" IN (${WRITES}) THEN now()
          WHEN "promo_jobs"."attempts" >= ${MAX_ATTEMPTS} THEN now()
          ELSE NULL
        END
    WHERE "promo_jobs"."status" = 'running'
      AND "promo_jobs"."claimed_at" < now() - CASE
        WHEN "promo_jobs"."kind" = 'linkedin_publish'
          THEN ${sql.raw(`interval '${LINKEDIN_PUBLISH_CLAIM_TIMEOUT_MINUTES} minutes'`)}
        WHEN "promo_jobs"."kind" = 'youtube_upload'
          THEN ${sql.raw(`interval '${YOUTUBE_UPLOAD_CLAIM_TIMEOUT_MINUTES} minutes'`)}
        WHEN "promo_jobs"."kind" IN (${WRITES}, 'warm_up', 'health', 'youtube_health', 'inbox_read', 'medium_warm_up', 'x_warm_up', 'linkedin_warm_up', 'app_warm_up')
          THEN ${sql.raw(`interval '${VISIT_CLAIM_TIMEOUT_MINUTES} minutes'`)}
        ELSE ${sql.raw(`interval '${CLAIM_TIMEOUT_MINUTES} minutes'`)}
      END
    RETURNING "promo_jobs"."id", "promo_jobs"."user_id", "promo_jobs"."kind",
              "promo_jobs"."status", "promo_jobs"."last_error"
  `)
  const rows = recovered.rows as Array<{
    id: string
    user_id: string
    kind: string
    status: string
    last_error: string
  }>
  // A comment, an answer or a post whose browser stopped part-way rings the
  // bell, because it may be on Reddit and only a person can tell.
  for (const row of rows) {
    if (row.status !== "failed") continue
    await settleFailedMediumJob({ id: row.id, kind: row.kind }, row.last_error, db)
    await settleFailedXJob({ id: row.id, kind: row.kind }, row.last_error, db)
    await settleFailedLinkedinJob({ id: row.id, kind: row.kind }, row.last_error, db)
    await settleFailedYoutubeJob({ id: row.id, kind: row.kind }, row.last_error, db)
    await settleFailedIgJob({ id: row.id, kind: row.kind }, row.last_error, db)
    await ringForFailure({ id: row.id, userId: row.user_id, kind: row.kind }, row.last_error, db)
  }
  return rows.length
}

export async function finishJob(
  jobId: string,
  claimToken: string,
  db: CustomShellDb = defaultDb
): Promise<void> {
  await db
    .update(promoJobs)
    .set({ status: "done", finishedAt: new Date(), claimToken: null })
    .where(and(eq(promoJobs.id, jobId), eq(promoJobs.claimToken, claimToken)))
}

/**
 * Puts a claimed job back without counting the go, because it did nothing:
 * to wait until `runAfter`, taken outside the account's waking hours, or
 * under `lane`, filed under a profile it no longer runs in.
 */
export async function putJobBack(
  jobId: string,
  claimToken: string,
  change: { runAfter: Date } | { lane: string },
  db: CustomShellDb = defaultDb
): Promise<void> {
  await db
    .update(promoJobs)
    .set({
      status: "queued",
      ...change,
      attempts: sql`greatest(${promoJobs.attempts} - 1, 0)`,
      claimToken: null,
      claimedAt: null,
    })
    .where(and(eq(promoJobs.id, jobId), eq(promoJobs.claimToken, claimToken)))
}

/**
 * A read that found nothing yet and is worth another go a little later, such
 * as Reddit not showing a just-posted comment for a minute. It counts as a
 * try, and the next one waits `waitMs`.
 */
export class TryAgainLater extends Error {
  readonly waitMs: number
  constructor(message: string, waitMs: number) {
    super(message)
    this.name = "TryAgainLater"
    this.waitMs = waitMs
  }
}

/**
 * Marks a job failed, or puts it back for another go.
 *
 * The claim token is in the WHERE clause on purpose: a worker that lost its
 * claim to the expiry above must not then overwrite whatever the next worker
 * did with it.
 */
export async function failJob(
  jobId: string,
  claimToken: string,
  message: string,
  attempts: number,
  db: CustomShellDb = defaultDb,
  runAfter: Date | null = null
): Promise<void> {
  const giveUp = attempts >= MAX_ATTEMPTS
  await db
    .update(promoJobs)
    .set({
      status: giveUp ? "failed" : "queued",
      ...(runAfter && !giveUp ? { runAfter } : {}),
      lastError: message.slice(0, 2_000),
      claimToken: null,
      claimedAt: null,
      finishedAt: giveUp ? new Date() : null,
    })
    .where(and(eq(promoJobs.id, jobId), eq(promoJobs.claimToken, claimToken)))
}

export type JobCounts = {
  /** Waiting to start now. A job held back for a later time is not counted. */
  queued: number
  running: number
  failed: number
  /**
   * The keywords with a search job waiting or running, so a card can say so
   * about itself rather than every card lighting up whenever anything is
   * queued. A job that reads one post's replies belongs to no keyword and is
   * deliberately not in here.
   */
  searchingKeywordIds: string[]
  /**
   * Whether the browser program checked in within the last two minutes. While
   * it is not, nothing waiting will start, and the dashboard says so instead of
   * showing a search spinning forever.
   */
  programRunning: boolean
  /**
   * The apps whose accounts the ban brake holds (`bans.md`), "reddit" and the
   * like. Their jobs wait until it is released, so a screen whose read waits
   * on one says "Waiting: Reddit is paused" instead of spinning for good.
   */
  pausedApps: string[]
}

/** What is waiting or running, so the screen can say what is happening. */
export async function jobCounts(
  userId: string,
  db: CustomShellDb = defaultDb
): Promise<JobCounts> {
  // A job held back for hours is not work in progress. Counting it would keep
  // the Projects dashboard asking every two seconds until morning.
  const rows = await db
    .select({
      status: promoJobs.status,
      kind: promoJobs.kind,
      payload: promoJobs.payload,
    })
    .from(promoJobs)
    .where(
      and(
        eq(promoJobs.userId, userId),
        sql`(${promoJobs.runAfter} IS NULL OR ${promoJobs.runAfter} <= now() OR ${promoJobs.status} <> 'queued')`
      )
    )

  const counts: JobCounts = {
    queued: 0,
    running: 0,
    failed: 0,
    searchingKeywordIds: [],
    programRunning: (await readBrowserProgram(db)).running,
    pausedApps: [...(await brakedApps(userId, db)).keys()],
  }
  const searching = new Set<string>()

  for (const row of rows) {
    if (row.status === "queued") counts.queued += 1
    else if (row.status === "running") counts.running += 1
    else if (row.status === "failed") counts.failed += 1
    else continue

    if (row.kind !== "search") continue
    if (row.status !== "queued" && row.status !== "running") continue
    const keywordId = row.payload?.keywordId
    if (typeof keywordId === "string" && keywordId) searching.add(keywordId)
  }

  counts.searchingKeywordIds = [...searching]
  return counts
}

export const JOB_MAX_ATTEMPTS = MAX_ATTEMPTS

/**
 * Why the newest job of this kind for a profile failed, or null when it did
 * not. Only a failure newer than `since` counts, so a browser that has opened
 * since is not shown an old refusal.
 */
export async function lastFailedProfileJob(
  userId: string,
  kind: JobKind,
  profileId: string,
  since: Date | null,
  db: CustomShellDb = defaultDb
): Promise<string | null> {
  const [row] = await db
    .select({ status: promoJobs.status, lastError: promoJobs.lastError, finishedAt: promoJobs.finishedAt })
    .from(promoJobs)
    .where(
      and(
        eq(promoJobs.userId, userId),
        eq(promoJobs.kind, kind),
        sql`${promoJobs.payload}->>'profileId' = ${profileId}`
      )
    )
    .orderBy(desc(promoJobs.createdAt))
    .limit(1)
  if (!row || row.status !== "failed" || !row.lastError) return null
  if (since && row.finishedAt && row.finishedAt < since) return null
  return row.lastError
}

/**
 * Why each profile's newest job of this kind failed, by profile, read in one
 * go for a list. A profile whose newest one worked, or that never had one, is
 * not in it.
 */
export async function failedByProfile(userId: string, kind: JobKind, db: CustomShellDb = defaultDb): Promise<Map<string, string>> {
  const profileId = sql<string>`${promoJobs.payload}->>'profileId'`
  const rows = await db
    .selectDistinctOn([profileId], { profileId, status: promoJobs.status, lastError: promoJobs.lastError })
    .from(promoJobs)
    .where(and(eq(promoJobs.userId, userId), eq(promoJobs.kind, kind)))
    .orderBy(profileId, desc(promoJobs.createdAt))
  return new Map(rows.filter((row) => row.status === "failed" && row.lastError).map((row) => [row.profileId, row.lastError]))
}

export type LastBackupJob = {
  kind: "backup" | "restore"
  status: string
  lastError: string | null
  /** The backup a restore was for. */
  backupId: string | null
}

/**
 * The newest backup or restore for a profile, finished or not, so its tab can
 * say what happened last: still going, done, or refused and why.
 */
export async function lastBackupJob(
  userId: string,
  profileId: string,
  db: CustomShellDb = defaultDb
): Promise<LastBackupJob | null> {
  const [row] = await db
    .select({ kind: promoJobs.kind, status: promoJobs.status, lastError: promoJobs.lastError, payload: promoJobs.payload })
    .from(promoJobs)
    .where(
      and(
        eq(promoJobs.userId, userId),
        inArray(promoJobs.kind, ["backup", "restore"]),
        sql`${promoJobs.payload}->>'profileId' = ${profileId}`
      )
    )
    .orderBy(desc(promoJobs.createdAt))
    .limit(1)
  if (!row) return null
  return {
    kind: row.kind as "backup" | "restore",
    status: row.status,
    lastError: row.lastError,
    backupId: typeof row.payload?.backupId === "string" ? row.payload.backupId : null,
  }
}

/**
 * Takes a profile's waiting open off the queue, and a stop waiting behind it,
 * for a person who gives up on a browser program that is not running. A stop
 * asked of a browser that never started would only sit there too, saying
 * "Stopping" for good.
 *
 * With the program running, only what it has not picked up goes: a job it has
 * started is its to finish. With the program stopped, a job it left
 * part-way goes as well, since nothing is working on it. Answers how many
 * jobs went.
 */
export async function dropWaitingOpen(
  userId: string,
  profileId: string,
  programRunning: boolean,
  db: CustomShellDb = defaultDb
): Promise<number> {
  const removed = await db
    .delete(promoJobs)
    .where(
      and(
        eq(promoJobs.userId, userId),
        inArray(promoJobs.kind, ["open", "close"]),
        programRunning ? eq(promoJobs.status, "queued") : inArray(promoJobs.status, ["queued", "running"]),
        sql`${promoJobs.payload}->>'profileId' = ${profileId}`
      )
    )
    .returning({ id: promoJobs.id })
  return removed.length
}

/** The jobs a profile's row on the dashboard waits on, by profile. */
export async function pendingProfileJobs(
  userId: string,
  db: CustomShellDb = defaultDb
): Promise<Array<{ kind: JobKind; profileId: string }>> {
  const rows = await db
    .select({ kind: promoJobs.kind, payload: promoJobs.payload })
    .from(promoJobs)
    .where(
      and(
        eq(promoJobs.userId, userId),
        inArray(promoJobs.status, ["queued", "running"]),
        inArray(promoJobs.kind, ["open", "close", "check", "site_check", "backup", "restore"])
      )
    )
  return rows
    .map((row) => ({ kind: row.kind, profileId: String(row.payload?.profileId ?? "") }))
    .filter((row) => row.profileId)
}
