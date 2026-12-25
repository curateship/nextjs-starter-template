import { and, asc, desc, eq, inArray, isNotNull, isNull, lt, sql } from "drizzle-orm"

import {
  accountEngagement,
  dailyChecksRoom,
  fillDays,
  followerChange,
  igKindTotals,
  postTitle,
  readAccounts,
  trackerDailyNeed,
  type IgFill,
  type IgPost,
  type IgReadKind,
  type IgRun,
  type IgTallyListRow,
  type IgTallyView,
  type TrackerNetwork,
} from "@/lib/content-app/ig-tracker/ig-tally"
import { keptNotes } from "@/lib/viral/notes"
import { viralSays } from "@/lib/viral/viral"
import { now, uuid } from "@/server/auth/security"
import { listIgReaders, NO_IG_READER_MESSAGE } from "@/server/content-app/ig-research/readers"
import { FAILED_WAIT_MS } from "@/server/content-app/ig-tracker/read"
import { ensureSampleIgTally } from "@/server/content-app/ig-tracker/sample"
import { clickedReserve, noReaderWords, signedOutWay, trackerDay } from "@/server/content-app/ig-tracker/signed-out-way"
import type { ProjectMedian } from "@/lib/content-app/channel-tracker/project-sums"
import {
  contentIgTallies,
  contentIgTallyPostPlays,
  contentIgTallyPosts,
  contentIgTallyRuns,
  type ContentIgTallyPostRow,
  type ContentIgTallyRow,
} from "@/server/content-app/schema"
import { db, type CustomShellDb } from "@/server/db"
import { queueJob } from "@/server/social/jobs"
import { promoJobs, promoProjects } from "@/server/social/schema"

/**
 * IG Account Tracker's tallies (`workspace/docs/ig-account-tracker.md`).
 * Tyler, 1 Dec 2026: "I want to same channel tracker for youtube but for IG.
 * Obviously IG does have not CPM so we can remove that". Every read and write
 * is the signed-in person's own: a tally id that is somebody else's reads as
 * gone.
 *
 * A tally shows as soon as it is made and is kept once Save is pressed, as a
 * YT tally is. Instagram is read with no account when it can be, waiting on
 * the tally for the worker (`signed-out.ts`). What Instagram won't show that
 * way is read by IG Research's reading accounts, out of the tracker's own
 * share of their day (`readers.ts`), one read at a time as a job on the
 * browser program's queue (`ig_account`, `read.ts`).
 *
 * TikTok Account Tracker's tallies are here too, under `network` (Features
 * task Part 3; `workspace/docs/tiktok-account-tracker.md`). Their reads wait
 * on the tally itself, with no job, until the worker reads them
 * (`tiktok-read.ts`).
 */

const GONE = "That tally is gone. Pick another from the list."
const POST_GONE = "That post is not in this tally any more."

/** How long a tally nobody saved is kept. */
const UNSAVED_KEEP_MS = 24 * 60 * 60 * 1000

async function ownedTally(ownerId: string, id: string, database: CustomShellDb) {
  const [row] = await database
    .select()
    .from(contentIgTallies)
    .where(and(eq(contentIgTallies.id, id), eq(contentIgTallies.ownerId, ownerId)))
    .limit(1)
  if (!row) throw viralSays(GONE)
  return row
}

/** A project id the person owns, or a refusal; null stays null. */
async function ownedProjectId(ownerId: string, projectId: string | null, database: CustomShellDb) {
  if (!projectId) return null
  const [project] = await database
    .select({ id: promoProjects.id })
    .from(promoProjects)
    .where(and(eq(promoProjects.id, projectId), eq(promoProjects.userId, ownerId)))
    .limit(1)
  if (!project) throw viralSays("That project is gone. Pick another, or file the tally under none.")
  return project.id
}

async function projectNames(ownerId: string, database: CustomShellDb) {
  const rows = await database.select({ id: promoProjects.id, name: promoProjects.name }).from(promoProjects).where(eq(promoProjects.userId, ownerId))
  return new Map(rows.map((row) => [row.id, row.name]))
}

// ---- Reading ----------------------------------------------------------------------------------------------

/** The start of the worker's own mark in `readJobId`, on a read it does itself with no job, kept to a job id's 36 letters. */
export const WORKER_MARK = "w:"

/** True when the tally's read is the worker's: waiting for it, or running in it. */
const isWorkerRead = (tally: Pick<ContentIgTallyRow, "readJobId" | "readKind">) =>
  tally.readKind !== null && (tally.readJobId === null || tally.readJobId.startsWith(WORKER_MARK))

/**
 * Queues one read of the tally. A tally reads one thing at a time, so a read
 * already waiting is left to finish. Instagram is read with no account when
 * it can be, else on a reading account, out of the tracker's share of its
 * day. Refused when neither can; the refusal is kept on the tally in plain
 * words, and thrown for a read somebody clicked.
 *
 * Filling in older posts waits rather than take a reading account's posts
 * when all it needs is time: the day's number to start again, or Instagram's
 * hour of rest to pass. It also leaves part of the day for clicked reads
 * (`clickedReserve`).
 */
export async function queueIgRead(
  tally: Pick<ContentIgTallyRow, "id" | "ownerId" | "readJobId" | "readKind" | "network" | "hiddenUntil">,
  kind: IgReadKind,
  database: CustomShellDb = db,
  at: Date = now(),
  pressed = true
): Promise<string | null> {
  if (tally.network === "tiktok") {
    await waitForWorker(tally.id, kind, database, at)
    return null
  }
  if (isWorkerRead(tally)) return null
  if (tally.readJobId && (await jobWaiting(tally.readJobId, database))) return null
  const way = await signedOutWay(tally.ownerId, database, at)
  // An account hidden from everyone signed out is still asked for that way when there is no reading account.
  const hidden = tally.hiddenUntil !== null && tally.hiddenUntil > at && (await listIgReaders(tally.ownerId, database, at)).length > 0
  const waits = kind === "fill" && !hidden && (way.ready ? way.left <= clickedReserve(way.perDay) : way.passes)
  if (waits) {
    await database.update(contentIgTallies).set({ readWaitUntil: new Date(at.getTime() + FAILED_WAIT_MS) }).where(eq(contentIgTallies.id, tally.id))
    return null
  }
  if (way.ready && !hidden) {
    // A job that ended without letting go of the tally no longer holds it.
    if (tally.readJobId) await database.update(contentIgTallies).set({ readJobId: null, readKind: null }).where(and(eq(contentIgTallies.id, tally.id), eq(contentIgTallies.readJobId, tally.readJobId)))
    await waitForWorker(tally.id, kind, database, at)
    return null
  }
  const refused = await queueReaderJob(tally, kind, way.ready ? "" : way.words, database, at)
  if (refused && pressed) throw viralSays(refused)
  return refused
}

/** Leaves the read on the tally for the worker; one already waiting or running is left to finish. */
async function waitForWorker(id: string, kind: IgReadKind, database: CustomShellDb, at: Date): Promise<void> {
  await database
    .update(contentIgTallies)
    .set({ readKind: kind, readError: null, readErrorAt: null, readWaitUntil: null, updatedAt: at })
    .where(and(eq(contentIgTallies.id, id), isNull(contentIgTallies.readKind)))
}

/**
 * Puts the read on a reading account's queue, or keeps on the tally why it
 * can't be: `why` it was not read with no account, when there is no reading
 * account at all, else the reading accounts' own words. Answers the refusal.
 */
async function queueReaderJob(
  tally: Pick<ContentIgTallyRow, "id" | "ownerId">,
  kind: IgReadKind,
  why: string,
  database: CustomShellDb,
  at: Date,
  noReaderWaitMs: number = FAILED_WAIT_MS
): Promise<string | null> {
  try {
    const jobId = await queueJob(tally.ownerId, "ig_account", { tallyId: tally.id, kind }, database)
    await database
      .update(contentIgTallies)
      .set({ readJobId: jobId, readKind: kind, readError: null, readErrorAt: null, readWaitUntil: null, updatedAt: at })
      .where(eq(contentIgTallies.id, tally.id))
    return null
  } catch (error) {
    const said = error instanceof Error ? error.message : NO_IG_READER_MESSAGE
    const noReader = said === NO_IG_READER_MESSAGE
    const message = noReader && why ? noReaderWords(why) : said
    await database
      .update(contentIgTallies)
      .set({ readJobId: null, readKind: null, readError: message, readErrorAt: at, readWaitUntil: new Date(at.getTime() + (noReader ? noReaderWaitMs : FAILED_WAIT_MS)), updatedAt: at })
      .where(eq(contentIgTallies.id, tally.id))
    return message
  }
}

/**
 * A read with no account that came to nothing goes to a reading account, if
 * the worker still holds it by its `mark`. `why` is said on the tally when
 * there is no reading account, and the tick then waits `noReaderWaitMs`.
 */
export async function handToReadingAccount(tally: ContentIgTallyRow, mark: string, why: string, database: CustomShellDb, at: Date, noReaderWaitMs?: number): Promise<void> {
  const [held] = await database
    .select({ id: contentIgTallies.id })
    .from(contentIgTallies)
    .where(and(eq(contentIgTallies.id, tally.id), eq(contentIgTallies.readJobId, mark)))
    .limit(1)
  if (held) await queueReaderJob(tally, tally.readKind ?? "first", why, database, at, noReaderWaitMs)
}

/** True while the job is waiting or running. */
async function jobWaiting(jobId: string, database: CustomShellDb): Promise<boolean> {
  const [job] = await database.select({ status: promoJobs.status }).from(promoJobs).where(eq(promoJobs.id, jobId)).limit(1)
  return job?.status === "queued" || job?.status === "running"
}

/**
 * Tally an account (Parts 5 and 15). One account: an account already saved
 * runs again in place, so one account is one tally; any other becomes a new
 * tally, unsaved until Save, and its first read is queued at once. Several at
 * once are saved straight away and wait their turn in the tracker's number
 * (Part 15), the list showing them as "Waiting to be read".
 *
 * When it can be read neither with no account nor on a reading account, the
 * tally is still made, as IG Research's projects are, and `refused` says why
 * nothing was read; the tally says it too.
 */
export async function startIgTallies(
  ownerId: string,
  input: { text: string; projectId: string | null; network?: TrackerNetwork },
  database: CustomShellDb = db,
  at: Date = now()
): Promise<{ id: string | null; added: number; existing: number; refused: string | null }> {
  const network = input.network ?? "instagram"
  const read = readAccounts(input.text, network)
  if ("refused" in read) throw viralSays(read.refused)
  const projectId = await ownedProjectId(ownerId, input.projectId, database)
  const saved = await database
    .select()
    .from(contentIgTallies)
    .where(
      and(eq(contentIgTallies.ownerId, ownerId), eq(contentIgTallies.network, network), isNotNull(contentIgTallies.savedAt), inArray(contentIgTallies.handle, read.handles))
    )
  const savedBy = new Map(saved.map((row) => [row.handle, row]))

  if (read.handles.length === 1) {
    const handle = read.handles[0]
    const known = savedBy.get(handle)
    if (known) {
      const refused = await queueIgRead(known, known.lastRunAt ? "again" : "first", database, at, false)
      return { id: known.id, added: 0, existing: 1, refused }
    }
    // At most one tally of the network waits unsaved: the one before this goes, and so does any left over a day.
    await database.delete(contentIgTallies).where(and(eq(contentIgTallies.ownerId, ownerId), eq(contentIgTallies.network, network), isNull(contentIgTallies.savedAt)))
    await database
      .delete(contentIgTallies)
      .where(and(isNull(contentIgTallies.savedAt), lt(contentIgTallies.createdAt, new Date(at.getTime() - UNSAVED_KEEP_MS))))
    const id = uuid()
    await database.insert(contentIgTallies).values({ id, ownerId, network, projectId, handle, name: `@${handle}`, createdAt: at, updatedAt: at })
    const refused = await queueIgRead({ id, ownerId, readJobId: null, readKind: null, hiddenUntil: null, network }, "first", database, at, false)
    return { id, added: 1, existing: 0, refused }
  }

  // Several at once: each new one saved and waiting, read in turn by the tracker's tick (`schedule.ts`).
  const fresh = read.handles.filter((handle) => !savedBy.has(handle))
  if (fresh.length) {
    await database.insert(contentIgTallies).values(
      fresh.map((handle, index) => ({
        id: uuid(),
        ownerId,
        network,
        projectId,
        // TikTok's wait on the tally for the worker; Instagram's tick queues them in turn.
        ...(network === "tiktok" ? { readKind: "first" as const } : {}),
        handle,
        name: `@${handle}`,
        savedAt: at,
        // One millisecond apart, so they are read in the order pasted.
        createdAt: new Date(at.getTime() + index),
        updatedAt: at,
      }))
    )
  }
  const refused = network === "tiktok" ? null : (await trackerDay(ownerId, database, at)).refused
  return { id: null, added: fresh.length, existing: read.handles.length - fresh.length, refused }
}

/**
 * Track this account, from IG Research (Part 11): the saved tally of the
 * account opens if there is one, read as it is; else a new one starts,
 * unsaved and filed under the research project's project, and its first
 * read is queued. Tracking stays a press (Tyler, 29 Nov 2026: "tally channel
 * is manually added").
 */
export async function trackIgAccount(
  ownerId: string,
  input: { handle: string; projectId: string | null },
  database: CustomShellDb = db,
  at: Date = now()
): Promise<{ id: string; refused: string | null }> {
  const read = readAccounts(input.handle)
  if ("refused" in read || read.handles.length !== 1) throw viralSays("refused" in read ? read.refused : "Track one account at a time.")
  const [saved] = await database
    .select({ id: contentIgTallies.id })
    .from(contentIgTallies)
    .where(
      and(eq(contentIgTallies.ownerId, ownerId), eq(contentIgTallies.network, "instagram"), isNotNull(contentIgTallies.savedAt), eq(contentIgTallies.handle, read.handles[0]))
    )
    .limit(1)
  if (saved) return { id: saved.id, refused: null }
  const made = await startIgTallies(ownerId, { text: read.handles[0], projectId: input.projectId }, database, at)
  return { id: made.id as string, refused: made.refused }
}

/** Save: the tally joins the saved list, the weekly run and the filling-in of older posts. */
export async function saveIgTally(ownerId: string, id: string, database: CustomShellDb = db) {
  const row = await ownedTally(ownerId, id, database)
  if (row.savedAt) return
  await database.update(contentIgTallies).set({ savedAt: now(), updatedAt: now() }).where(eq(contentIgTallies.id, id))
}

/** Files the tally under one of the person's projects, or none. */
export async function setIgTallyProject(ownerId: string, id: string, projectId: string | null, database: CustomShellDb = db) {
  await ownedTally(ownerId, id, database)
  const owned = await ownedProjectId(ownerId, projectId, database)
  await database.update(contentIgTallies).set({ projectId: owned, updatedAt: now() }).where(eq(contentIgTallies.id, id))
}

/** Pins the account to the top of the list, or with `pinned` false unpins it, as YT Channel Tracker's channels are. */
export async function pinIgTally(ownerId: string, id: string, pinned: boolean, database: CustomShellDb = db) {
  await ownedTally(ownerId, id, database)
  await database
    .update(contentIgTallies)
    .set({ pinnedAt: pinned ? now() : null })
    .where(eq(contentIgTallies.id, id))
}

/** Pins one of the account's posts to the top of the tracker's list, or unpins it. Never `pinned`, the profile's own pin, which a read writes. */
export async function pinIgPost(ownerId: string, id: string, code: string, pinned: boolean, database: CustomShellDb = db) {
  await ownedTally(ownerId, id, database)
  const updated = await database
    .update(contentIgTallyPosts)
    .set({ keptOnTopAt: pinned ? now() : null })
    .where(and(eq(contentIgTallyPosts.tallyId, id), eq(contentIgTallyPosts.code, code)))
    .returning({ code: contentIgTallyPosts.code })
  if (!updated.length) throw viralSays(POST_GONE)
}

/** The notes typed about the account, the editor's document, cleaned as Vault's are. No read writes them, and they leave `updatedAt` alone: the TikTok reader's turns go by it. */
export async function setIgTallyNotes(ownerId: string, id: string, notes: string, database: CustomShellDb = db) {
  await ownedTally(ownerId, id, database)
  await database
    .update(contentIgTallies)
    .set({ notes: keptNotes(notes) })
    .where(eq(contentIgTallies.id, id))
}

/**
 * The Daily check switch (Part 16). Refused when the daily checks would need
 * more than the tracker's number each day: 12 posts a check, so 100 holds 8.
 */
export async function setIgDailyCheck(ownerId: string, id: string, on: boolean, database: CustomShellDb = db, at: Date = now()) {
  const row = await ownedTally(ownerId, id, database)
  if (row.isSample) throw viralSays("This is a sample, so it is never read. Tally a real account to check it daily.")
  // TikTok is read by the worker, out of no reading account's day, so its daily checks have no number to fit in.
  if (on && !row.dailyCheck && row.network === "instagram") {
    const [{ checks }] = await database
      .select({ checks: sql<number>`count(*)::int` })
      .from(contentIgTallies)
      .where(
        and(eq(contentIgTallies.ownerId, ownerId), eq(contentIgTallies.network, "instagram"), eq(contentIgTallies.dailyCheck, true), isNotNull(contentIgTallies.savedAt))
      )
    const { perDay } = await trackerDay(ownerId, database, at)
    const room = dailyChecksRoom(perDay)
    if (checks + 1 > room) {
      throw viralSays(
        room
          ? `The tracker reads ${perDay} posts a day, which holds ${room} daily ${room === 1 ? "check" : "checks"} of 12 posts. Switch one off, or raise "Posts a day read with no account" under Instagram in Settings → Behaviour.`
          : "The tracker has no posts a day to check with. Raise \"Posts a day read with no account\", or add a reading account, under Instagram in Settings → Behaviour."
      )
    }
  }
  await database.update(contentIgTallies).set({ dailyCheck: on, updatedAt: at }).where(eq(contentIgTallies.id, id))
}

/** Run again: reads the profile and the newest posts afresh, kept beside every run before it. */
export async function runIgTallyAgain(ownerId: string, id: string, database: CustomShellDb = db, at: Date = now()) {
  const row = await ownedTally(ownerId, id, database)
  if (row.isSample) throw viralSays("This is a sample, so it never runs again. Tally a real account with Tally an account.")
  await queueIgRead(row, row.lastRunAt ? "again" : "first", database, at)
}

/** Deletes the person's own tallies among the ids, with their runs and posts. Answers how many went. */
export async function deleteIgTallies(ownerId: string, ids: string[], database: CustomShellDb = db): Promise<number> {
  if (!ids.length) return 0
  const gone = await database
    .delete(contentIgTallies)
    .where(and(eq(contentIgTallies.ownerId, ownerId), inArray(contentIgTallies.id, ids)))
    .returning({ id: contentIgTallies.id })
  return gone.length
}

// ---- The list -----------------------------------------------------------------------------------------------

/** Each tally's totals, engagement sums and newest post, added up by the database. */
async function postSums(ids: string[], database: CustomShellDb) {
  if (!ids.length) return []
  return database
    .select({
      tallyId: contentIgTallyPosts.tallyId,
      kind: contentIgTallyPosts.kind,
      posts: sql<number>`count(*)::int`,
      plays: sql<number>`coalesce(sum(${contentIgTallyPosts.plays}), 0)::float8`,
      likes: sql<number>`coalesce(sum(${contentIgTallyPosts.likes}), 0)::float8`,
      comments: sql<number>`coalesce(sum(${contentIgTallyPosts.comments}), 0)::float8`,
      counted: sql<number>`count(${contentIgTallyPosts.likes})::int`,
      // Comments of the posts whose likes are shown, for engagement, which leaves the hidden ones out.
      countedComments: sql<number>`coalesce(sum(${contentIgTallyPosts.comments}) filter (where ${contentIgTallyPosts.likes} is not null), 0)::float8`,
      newest: sql<string | null>`max(${contentIgTallyPosts.postedAt})::text`,
    })
    .from(contentIgTallyPosts)
    .where(inArray(contentIgTallyPosts.tallyId, ids))
    .groupBy(contentIgTallyPosts.tallyId, contentIgTallyPosts.kind)
}

type SumRow = Awaited<ReturnType<typeof postSums>>[number]

function engagementFrom(sums: readonly SumRow[], followers: number | null, network: TrackerNetwork): number | null {
  const engaged = sums.reduce((sum, row) => sum + row.likes + row.countedComments, 0)
  // TikTok's is every like and comment over every view (`accountEngagement`).
  if (network === "tiktok") {
    const views = sums.reduce((sum, row) => sum + row.plays, 0)
    return views ? (engaged / views) * 100 : null
  }
  const counted = sums.reduce((sum, row) => sum + row.counted, 0)
  if (!followers || !counted) return null
  return (engaged / counted / followers) * 100
}

/** Which tallies have a read waiting or running: one of the worker's by its mark, one on a reading account by its job, which does not hold it once ended. */
async function readingIds(rows: readonly Pick<ContentIgTallyRow, "id" | "readJobId" | "readKind" | "network">[], database: CustomShellDb): Promise<Set<string>> {
  // Every TikTok read is the worker's until it is written, also one handed to a phone.
  const worker = rows.filter((row) => (row.network === "tiktok" ? row.readKind : isWorkerRead(row))).map((row) => row.id)
  const jobIds = rows.flatMap((row) => (row.network === "instagram" && row.readJobId && !isWorkerRead(row) ? [row.readJobId] : []))
  if (!jobIds.length) return new Set(worker)
  const live = await database
    .select({ id: promoJobs.id })
    .from(promoJobs)
    .where(and(inArray(promoJobs.id, jobIds), inArray(promoJobs.status, ["queued", "running"])))
  const liveIds = new Set(live.map((job) => job.id))
  return new Set([...worker, ...rows.filter((row) => row.readJobId && liveIds.has(row.readJobId)).map((row) => row.id)])
}

/**
 * The saved list, newest run first. The sample is made the first time the
 * person's list is read, and never again once deleted.
 */
export async function listIgTallies(ownerId: string, database: CustomShellDb = db, network: TrackerNetwork = "instagram"): Promise<IgTallyListRow[]> {
  await ensureSampleIgTally(ownerId, database, network)
  const rows = await database
    .select()
    .from(contentIgTallies)
    .where(and(eq(contentIgTallies.ownerId, ownerId), eq(contentIgTallies.network, network), isNotNull(contentIgTallies.savedAt)))
    .orderBy(sql`${contentIgTallies.lastRunAt} desc nulls last`, asc(contentIgTallies.createdAt))
  if (!rows.length) return []
  const ids = rows.map((row) => row.id)
  const [sums, runs, names, reading] = await Promise.all([
    postSums(ids, database),
    database
      .select({ tallyId: contentIgTallyRuns.tallyId, ranAt: contentIgTallyRuns.ranAt, followers: contentIgTallyRuns.followers })
      .from(contentIgTallyRuns)
      .where(inArray(contentIgTallyRuns.tallyId, ids)),
    projectNames(ownerId, database),
    readingIds(rows, database),
  ])
  return rows.map((row) => {
    const own = sums.filter((sum) => sum.tallyId === row.id)
    const totals = igKindTotals([])
    for (const sum of own) totals[sum.kind] = { posts: sum.posts, plays: sum.plays, likes: sum.likes, comments: sum.comments, counted: sum.counted }
    const ownRuns = runs.filter((run) => run.tallyId === row.id).map((run) => ({ ranAt: run.ranAt.toISOString(), followers: run.followers }))
    const growth = followerChange(ownRuns)
    const newest = own.reduce<string | null>((latest, sum) => (sum.newest && (!latest || sum.newest > latest) ? sum.newest : latest), null)
    return {
      id: row.id,
      network: row.network,
      handle: row.handle,
      name: row.name,
      avatarUrl: row.avatarUrl,
      followers: row.followers,
      projectId: row.projectId,
      projectName: row.projectId ? (names.get(row.projectId) ?? null) : null,
      isSample: row.isSample,
      lastRunAt: row.lastRunAt?.toISOString() ?? null,
      reading: reading.has(row.id),
      dailyCheck: row.dailyCheck,
      totals,
      engagement: engagementFrom(own, row.followers, row.network),
      lastPostAt: newest ? new Date(newest).toISOString() : null,
      followersWeek: growth?.change ?? null,
      followersSince: growth?.since ?? null,
      runs: ownRuns.length,
      pinned: row.pinnedAt !== null,
      notes: row.notes,
    }
  })
}

/**
 * Each project's median views a reel on IG Account Tracker's Projects table,
 * as YT Channel Tracker's (`projectMedianViews`): the middle of every reel's
 * views over the project's saved accounts, so one viral reel does not lift
 * it. Reels alone, since carousels and photos have no views, and a reel
 * whose views Instagram hides is left out. The sample's made-up numbers are
 * left out too. A null project is the tallies filed under none.
 */
export async function projectIgMedianViews(ownerId: string, database: CustomShellDb = db, network: TrackerNetwork = "instagram"): Promise<ProjectMedian[]> {
  return database
    .select({
      projectId: contentIgTallies.projectId,
      median: sql<number>`percentile_cont(0.5) within group (order by ${contentIgTallyPosts.plays})::float8`,
    })
    .from(contentIgTallyPosts)
    .innerJoin(contentIgTallies, eq(contentIgTallies.id, contentIgTallyPosts.tallyId))
    .where(
      and(
        eq(contentIgTallies.ownerId, ownerId),
        eq(contentIgTallies.network, network),
        isNotNull(contentIgTallies.savedAt),
        eq(contentIgTallies.isSample, false),
        eq(contentIgTallyPosts.kind, "reel"),
        isNotNull(contentIgTallyPosts.plays)
      )
    )
    .groupBy(contentIgTallies.projectId)
}

// ---- One tally ----------------------------------------------------------------------------------------------

function postFromRow(row: ContentIgTallyPostRow, network: TrackerNetwork): IgPost {
  return {
    code: row.code,
    kind: row.kind,
    caption: row.caption,
    title: postTitle(row.caption, row.kind, network),
    thumbnailUrl: row.thumbnailUrl,
    slides: row.slides,
    plays: row.plays,
    likes: row.likes,
    comments: row.comments,
    postedAt: row.postedAt.toISOString(),
    durationSeconds: row.durationSeconds,
    sound: row.kind === "reel" && (row.soundId || row.soundOriginal) ? { id: row.soundId, name: row.soundName, artist: row.soundArtist, original: row.soundOriginal } : null,
    pinned: row.pinned,
    paid: row.paid,
    sponsors: row.sponsors,
    coauthors: row.coauthors,
    readAt: row.readAt.toISOString(),
  }
}

/**
 * How far the filling-in of older posts has got (Part 3), and about how many
 * days it has left: the posts left of this account and of every saved account
 * ahead of it, over the tracker's posts a day once the daily checks and the
 * weekly runs have had theirs. Those are the ones read with no account, unless
 * Instagram hides this account from everyone signed out.
 */
async function fillOf(row: ContentIgTallyRow, read: number, database: CustomShellDb, at: Date): Promise<IgFill> {
  const total = row.mediaCount
  const done = row.fillDone || (total !== null && read >= total)
  if (done || row.isSample) return { read, total, done: true, days: 0 }
  // TikTok's older videos are read a page a pass by the worker, with no reading account's day to wait for.
  if (row.network === "tiktok") return { read, total, done: false, days: null }
  const saved = await database
    .select({ id: contentIgTallies.id, mediaCount: contentIgTallies.mediaCount, dailyCheck: contentIgTallies.dailyCheck, fillDone: contentIgTallies.fillDone, createdAt: contentIgTallies.createdAt })
    .from(contentIgTallies)
    .where(and(eq(contentIgTallies.ownerId, row.ownerId), eq(contentIgTallies.network, "instagram"), isNotNull(contentIgTallies.savedAt), eq(contentIgTallies.isSample, false)))
  const ahead = saved.filter((other) => other.id !== row.id && !other.fillDone && other.createdAt < row.createdAt)
  const known = ahead.length
    ? await database
        .select({ tallyId: contentIgTallyPosts.tallyId, posts: sql<number>`count(*)::int` })
        .from(contentIgTallyPosts)
        .where(inArray(contentIgTallyPosts.tallyId, ahead.map((other) => other.id)))
        .groupBy(contentIgTallyPosts.tallyId)
    : []
  const postsAhead = ahead.reduce((sum, other) => sum + Math.max(0, (other.mediaCount ?? 0) - (known.find((each) => each.tallyId === other.id)?.posts ?? 0)), 0)
  const day = await trackerDay(row.ownerId, database, at)
  const readersPerDay = day.perDay - day.signedOutPerDay
  const perDay = row.hiddenUntil && row.hiddenUntil > at ? readersPerDay : day.signedOutPerDay - clickedReserve(day.signedOutPerDay) || readersPerDay
  const fillPerDay = perDay - trackerDailyNeed(saved.length, saved.filter((other) => other.dailyCheck).length)
  return { read, total, done: false, days: total === null ? null : fillDays(total - read, postsAhead, fillPerDay) }
}

/** One tally opened, saved or not: the account, every post read and every run. */
export async function loadIgTally(ownerId: string, id: string, database: CustomShellDb = db, at: Date = now()): Promise<IgTallyView> {
  const row = await ownedTally(ownerId, id, database)
  const [posts, runs, names, reading, peers] = await Promise.all([
    database.select().from(contentIgTallyPosts).where(eq(contentIgTallyPosts.tallyId, id)),
    database.select().from(contentIgTallyRuns).where(eq(contentIgTallyRuns.tallyId, id)).orderBy(asc(contentIgTallyRuns.ranAt)),
    projectNames(ownerId, database),
    readingIds([row], database),
    peerEngagement(ownerId, database),
  ])
  const own = posts.map((post) => postFromRow(post, row.network))
  return {
    id: row.id,
    network: row.network,
    handle: row.handle,
    userPk: row.userPk,
    name: row.name,
    avatarUrl: row.avatarUrl,
    bio: row.bio,
    link: row.link,
    category: row.category,
    followers: row.followers,
    following: row.following,
    mediaCount: row.mediaCount,
    isPrivate: row.isPrivate,
    projectId: row.projectId,
    projectName: row.projectId ? (names.get(row.projectId) ?? null) : null,
    isSample: row.isSample,
    saved: row.savedAt !== null,
    dailyCheck: row.dailyCheck,
    lastRunAt: row.lastRunAt?.toISOString() ?? null,
    posts: own,
    runs: runs.map(
      (run): IgRun => ({
        id: run.id,
        ranAt: run.ranAt.toISOString(),
        kind: run.kind,
        followers: run.followers,
        following: run.following,
        mediaCount: run.mediaCount,
        totals: run.totals,
        profile: run.profile,
        postsRead: run.postsRead,
      })
    ),
    reading: reading.has(row.id),
    readKind: reading.has(row.id) ? row.readKind : null,
    // An account waiting its turn that nothing can read says so, rather than waiting for ever.
    readError:
      row.readError ?? (row.network === "instagram" && !runs.length && !reading.has(row.id) && !row.isSample ? (await trackerDay(ownerId, database, at)).refused : null),
    fill: await fillOf(row, own.length, database, at),
    formats: row.formats,
    pinnedPosts: posts.filter((post) => post.keptOnTopAt !== null).map((post) => post.code),
    notes: row.notes,
    // The Bought followers warning compares followers, which a TikTok read never sees.
    peers:
      row.network === "tiktok"
        ? []
        : peers.map((peer) => ({ ...peer, engagement: peer.id === row.id ? accountEngagement(own, { network: row.network, followers: row.followers }) : peer.engagement })),
  }
}

/** Every saved tally's followers and engagement, for the Bought followers warning (Part 25). */
async function peerEngagement(ownerId: string, database: CustomShellDb) {
  const rows = await database
    .select({ id: contentIgTallies.id, isSample: contentIgTallies.isSample, followers: contentIgTallies.followers })
    .from(contentIgTallies)
    .where(and(eq(contentIgTallies.ownerId, ownerId), eq(contentIgTallies.network, "instagram"), isNotNull(contentIgTallies.savedAt)))
  const sums = await postSums(
    rows.map((row) => row.id),
    database
  )
  return rows.map((row) => ({ ...row, engagement: engagementFrom(sums.filter((sum) => sum.tallyId === row.id), row.followers, "instagram") }))
}

/** A post's numbers at each run that read it, oldest first (Part 22). */
export async function loadIgPostReads(ownerId: string, tallyId: string, code: string, database: CustomShellDb = db) {
  await ownedTally(ownerId, tallyId, database)
  const rows = await database
    .select({ runId: contentIgTallyPostPlays.runId, readAt: contentIgTallyPostPlays.readAt, plays: contentIgTallyPostPlays.plays, likes: contentIgTallyPostPlays.likes, comments: contentIgTallyPostPlays.comments })
    .from(contentIgTallyPostPlays)
    .where(and(eq(contentIgTallyPostPlays.tallyId, tallyId), eq(contentIgTallyPostPlays.code, code)))
    .orderBy(asc(contentIgTallyPostPlays.readAt))
  return rows.map((row) => ({ ...row, readAt: row.readAt.toISOString() }))
}

/** One of the tally's posts, or a refusal. */
export async function ownedIgPost(ownerId: string, tallyId: string, code: string, database: CustomShellDb = db) {
  const tally = await ownedTally(ownerId, tallyId, database)
  const [row] = await database
    .select()
    .from(contentIgTallyPosts)
    .where(and(eq(contentIgTallyPosts.tallyId, tallyId), eq(contentIgTallyPosts.code, code)))
    .limit(1)
  if (!row) throw viralSays(POST_GONE)
  return { tally, post: postFromRow(row, tally.network) }
}

/** The tally's posts, newest first, for the AI's formats and the top five. */
export async function ownedIgPosts(ownerId: string, tallyId: string, database: CustomShellDb = db): Promise<{ tally: ContentIgTallyRow; posts: IgPost[] }> {
  const tally = await ownedTally(ownerId, tallyId, database)
  const rows = await database.select().from(contentIgTallyPosts).where(eq(contentIgTallyPosts.tallyId, tallyId)).orderBy(desc(contentIgTallyPosts.postedAt))
  return { tally, posts: rows.map((row) => postFromRow(row, tally.network)) }
}
