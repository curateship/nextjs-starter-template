import { and, asc, desc, eq, isNotNull, isNull, like, lt } from "drizzle-orm"

import { DAILY_POSTS, FILL_POSTS, FIRST_READ_POSTS, postUrl, WEEKLY_POSTS, type IgReadKind } from "@/lib/content-app/ig-tracker/ig-tally"
import type { QueuedJob } from "@/server/social/jobs"
import { now, uuid } from "@/server/auth/security"
import type { CommandTarget } from "@/server/browser/command"
import type { IgAccountAnswer, IgAccountPost } from "@/server/content-app/ig-research/calls"
import { clearRead, FAILED_WAIT_MS, writeIgRead } from "@/server/content-app/ig-tracker/read"
import { dailyNewPostsTick } from "@/server/content-app/ig-tracker/new-posts"
import { nextRead, wantedRead } from "@/server/content-app/ig-tracker/schedule"
import { queueIgRead, WORKER_MARK } from "@/server/content-app/ig-tracker/tallies"
import { contentIgTallies, contentIgTallyPosts, type ContentIgTallyRow } from "@/server/content-app/schema"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { queueJob } from "@/server/social/jobs"
import { tiktokReadAccount } from "@/server/social/phone-apps/calls"
import { promoAccounts } from "@/server/social/schema"
import { runYtDlp, YT_DLP_MISSING_MESSAGE } from "@/server/viral/download"
import { backgroundReadsEnabled } from "@/server/viral/watch-switch"

/**
 * TikTok Account Tracker's reads (Features task Part 3;
 * `workspace/docs/tiktok-account-tracker.md`). Tyler, 4 Dec 2026: "yt-dlp,
 * phone if blocked".
 *
 * - **yt-dlp first, on the worker**, with no account and no key: one quick
 *   read of the account's video list gives each video's views, likes,
 *   comments, date, length, caption and sound. It never gives the account's
 *   followers.
 * - **A phone when TikTok refuses.** The read goes to one of the person's
 *   TikTok accounts on a phone, which opens the account's profile in the
 *   TikTok app, reads its followers off the screen, and opens each of its
 *   newest known videos by its link for their numbers. A phone sees no
 *   video it was not given, so a phone read finds no new videos.
 *
 * A read waits on the tally itself (`readKind` set, no `readJobId`) until the
 * worker's tick claims it with a mark of its own; a phone read's job id
 * takes the mark's place. The tick reads one tally at a time and does not
 * wait for it, so a big account never holds up the worker's other jobs.
 * Daily checks, weekly runs and filling in are queued only with
 * `VIRAL_WATCH_ENABLED=1`, as Instagram's are; a project's Get new videos and
 * New videos every day always are (`new-posts.ts`).
 */

/** What runs yt-dlp: the real program, or saved output in the tests. */
export type TiktokYtDlp = (args: string[]) => Promise<string>

/** A worker read that never finished (the worker restarted) lets go of its tally after this. */
const STUCK_MS = 15 * 60 * 1000

/** The newest known videos a phone read opens for their numbers. */
const PHONE_POSTS = 24

export const TIKTOK_BLOCKED_NO_PHONE =
  "TikTok refused to show this account to the server, and you have no TikTok account on a phone to read it instead. Add one on the Accounts dashboard, then click Run again."
const TIKTOK_OTHER = "TikTok's page for this account could not be read. Click Run again in a few minutes."

type Failure = "blocked" | "missing" | "private" | "no-program" | "other"

/** Which failure yt-dlp's words name. */
export function tiktokFailure(error: unknown): Failure {
  const said = error instanceof Error ? error.message : ""
  if (said === YT_DLP_MISSING_MESSAGE) return "no-program"
  if (/account is private/i.test(said)) return "private"
  if (/HTTP Error 404|does not exist|couldn't find|Unable to find user/i.test(said)) return "missing"
  if (/captcha|blocked|HTTP Error 403|HTTP Error 429|Unable to extract (secondary )?user ?id|universal data/i.test(said)) return "blocked"
  return "other"
}

const count = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.round(value) : null)
const words = (value: unknown) => (typeof value === "string" ? value : "")

/** The cover picture yt-dlp names first, https only. */
function coverOf(thumbnails: unknown): string | null {
  if (!Array.isArray(thumbnails)) return null
  const cover = (thumbnails.find((each) => (each as { id?: unknown })?.id === "cover") ?? thumbnails[0]) as { url?: unknown } | undefined
  const url = words(cover?.url)
  return url.startsWith("https://") ? url : null
}

/**
 * One page of the account's videos from `--flat-playlist -J`, newest first, as
 * IG Account Tracker keeps posts: every TikTok video is a reel. A video's
 * sound is its track; "original sound" is the account's own.
 */
export function readTiktokList(json: string): { name: string; posts: IgAccountPost[] } {
  const answer = JSON.parse(json) as { entries?: Record<string, unknown>[] }
  const entries = Array.isArray(answer.entries) ? answer.entries : []
  const posts: IgAccountPost[] = []
  let name = ""
  for (const entry of entries) {
    const code = words(entry.id)
    if (!/^\d{5,20}$/.test(code)) continue
    name ||= words(entry.channel)
    const track = words(entry.track)
    const original = /^original sound/i.test(track)
    const artists = Array.isArray(entry.artists) ? entry.artists.filter((each): each is string => typeof each === "string") : []
    posts.push({
      code,
      kind: "reel",
      caption: words(entry.description) || words(entry.title),
      plays: count(entry.view_count),
      likes: count(entry.like_count),
      comments: count(entry.comment_count),
      postedSeconds: count(entry.timestamp),
      durationSeconds: count(entry.duration) ?? 0,
      thumbnail: coverOf(entry.thumbnails),
      slides: [],
      pinned: false,
      paid: false,
      sponsors: [],
      coauthors: [],
      // An original sound is the account's own, kept under the account's name, as Instagram's are.
      soundId: track && !original ? `${track} · ${artists.join(", ")}`.slice(0, 64) : null,
      soundName: track && !original ? track : null,
      soundArtist: !original && artists.length ? artists.join(", ") : null,
      soundOriginal: original,
    })
  }
  return { name, posts }
}

/** Which videos a read takes, counted from the newest, the first being 1. */
export function tiktokPlan(kind: IgReadKind, fillCursor: string | null): { start: number; end: number } {
  if (kind === "fill") {
    const start = Number(fillCursor ?? 0) + 1
    return { start, end: start + FILL_POSTS - 1 }
  }
  const most = kind === "first" ? FIRST_READ_POSTS : kind === "daily" ? DAILY_POSTS : WEEKLY_POSTS
  return { start: 1, end: most }
}

/** One read with yt-dlp, made into the answer IG Account Tracker writes. */
export async function readTiktokWithYtDlp(tally: ContentIgTallyRow, kind: IgReadKind, run: TiktokYtDlp = runYtDlp): Promise<IgAccountAnswer> {
  const { start, end } = tiktokPlan(kind, tally.fillCursor)
  const json = await run([
    "--no-update",
    "--no-warnings",
    "--flat-playlist",
    "-J",
    "--playlist-start",
    String(start),
    "--playlist-end",
    String(end),
    `https://www.tiktok.com/@${tally.handle}`,
  ])
  const read = readTiktokList(json)
  const more = read.posts.length >= end - start + 1
  return {
    // A read without a phone never sees followers, so the last ones a phone read are kept.
    profile:
      kind === "fill"
        ? null
        : {
            userPk: null,
            handle: tally.handle,
            name: read.name || tally.name,
            bio: tally.bio,
            link: tally.link,
            category: "",
            avatar: null,
            followers: tally.followers,
            following: tally.following,
            mediaCount: tally.mediaCount,
            private: false,
          },
    posts: read.posts,
    cursor: more ? String(end) : null,
    more,
    viewed: read.posts.length,
    limited: false,
    missing: false,
    private: false,
  }
}

/** The empty answer for an account TikTok says is missing or private. */
function answered(failure: "missing" | "private"): IgAccountAnswer {
  return { profile: null, posts: [], cursor: null, more: false, viewed: 0, limited: false, missing: failure === "missing", private: failure === "private" }
}

/** The worker's pass: lets go of stuck reads, queues what is due, and starts one waiting read. */
export async function tiktokTrackerTick(at: Date = now(), database: CustomShellDb = defaultDb, run: TiktokYtDlp = runYtDlp): Promise<Promise<void> | null> {
  await database
    .update(contentIgTallies)
    .set({ readJobId: null, updatedAt: at })
    .where(and(eq(contentIgTallies.network, "tiktok"), like(contentIgTallies.readJobId, `${WORKER_MARK}%`), lt(contentIgTallies.updatedAt, new Date(at.getTime() - STUCK_MS))))
  await queueDueReads(at, database)
  return startOneRead(at, database, run)
}

/** Each person's next TikTok read, when none of theirs is waiting or running: with background reads off, only what a project asked for. */
async function queueDueReads(at: Date, database: CustomShellDb) {
  await dailyNewPostsTick("tiktok", at, database)
  const background = backgroundReadsEnabled()
  const owners = await database
    .selectDistinct({ ownerId: contentIgTallies.ownerId })
    .from(contentIgTallies)
    .where(
      and(
        eq(contentIgTallies.network, "tiktok"),
        isNotNull(contentIgTallies.savedAt),
        eq(contentIgTallies.isSample, false),
        background ? undefined : isNotNull(contentIgTallies.newPostsWantedAt)
      )
    )
  for (const { ownerId } of owners) {
    const [waiting] = await database
      .select({ id: contentIgTallies.id })
      .from(contentIgTallies)
      .where(and(eq(contentIgTallies.ownerId, ownerId), eq(contentIgTallies.network, "tiktok"), isNotNull(contentIgTallies.readKind)))
      .limit(1)
    if (waiting) continue
    const next = background ? await nextRead(ownerId, background, at, database, "tiktok") : await wantedRead(ownerId, "tiktok", database)
    if (next) await queueIgRead(next.tally, next.kind, database, at, false)
  }
}

/** Claims the oldest waiting read and starts it without waiting for it. */
async function startOneRead(at: Date, database: CustomShellDb, run: TiktokYtDlp): Promise<Promise<void> | null> {
  const [waiting] = await database
    .select({ id: contentIgTallies.id })
    .from(contentIgTallies)
    .where(and(eq(contentIgTallies.network, "tiktok"), isNotNull(contentIgTallies.readKind), isNull(contentIgTallies.readJobId)))
    .orderBy(asc(contentIgTallies.updatedAt))
    .limit(1)
  if (!waiting) return null
  const mark = `${WORKER_MARK}${uuid().replaceAll("-", "")}`
  const [tally] = await database
    .update(contentIgTallies)
    .set({ readJobId: mark, updatedAt: at })
    .where(and(eq(contentIgTallies.id, waiting.id), isNotNull(contentIgTallies.readKind), isNull(contentIgTallies.readJobId)))
    .returning()
  if (!tally?.readKind) return null
  return readTiktokTally(tally, tally.readKind, mark, database, run).catch((error: unknown) => console.error("A TikTok tally's read failed to finish", tally.id, error))
}

/** One claimed read: yt-dlp, or a phone when TikTok refused, or the refusal kept on the tally. */
export async function readTiktokTally(tally: ContentIgTallyRow, kind: IgReadKind, mark: string, database: CustomShellDb = defaultDb, run: TiktokYtDlp = runYtDlp): Promise<void> {
  if (kind === "fill" && (tally.fillDone || !tally.fillCursor)) return clearRead(tally.id, mark, database, now())
  let answer: IgAccountAnswer
  try {
    answer = await readTiktokWithYtDlp(tally, kind, run)
  } catch (error) {
    const failure = tiktokFailure(error)
    const at = now()
    if (failure === "missing" || failure === "private") return writeIgRead(tally, mark, kind, answered(failure), database, at)
    if (failure === "blocked" && kind !== "fill") return sendToPhone(tally, kind, mark, database, at)
    if (failure === "other") console.error("A TikTok tally's read failed", tally.id, error)
    return clearRead(tally.id, mark, database, at, {
      readError: failure === "no-program" ? YT_DLP_MISSING_MESSAGE : TIKTOK_OTHER,
      readErrorAt: at,
      readWaitUntil: new Date(at.getTime() + FAILED_WAIT_MS),
    })
  }
  await writeIgRead(tally, mark, kind, answer, database, now())
}

/** The read handed to the person's oldest TikTok account on a phone, or the refusal said when there is none. */
async function sendToPhone(tally: ContentIgTallyRow, kind: IgReadKind, mark: string, database: CustomShellDb, at: Date): Promise<void> {
  const [account] = await database
    .select({ id: promoAccounts.id })
    .from(promoAccounts)
    .where(and(eq(promoAccounts.userId, tally.ownerId), eq(promoAccounts.platform, "tiktok"), isNotNull(promoAccounts.phoneId), isNull(promoAccounts.retiredAt)))
    .orderBy(asc(promoAccounts.createdAt))
    .limit(1)
  if (!account) {
    return clearRead(tally.id, mark, database, at, { readError: TIKTOK_BLOCKED_NO_PHONE, readErrorAt: at, readWaitUntil: new Date(at.getTime() + FAILED_WAIT_MS) })
  }
  const jobId = await queueJob(tally.ownerId, "tiktok_account", { accountId: account.id, tallyId: tally.id, kind }, database)
  await database
    .update(contentIgTallies)
    .set({ readJobId: jobId, updatedAt: at })
    .where(and(eq(contentIgTallies.id, tally.id), eq(contentIgTallies.readJobId, mark)))
}

/**
 * The phone's read, on the TikTok account's phone (`runner.ts`): the
 * account's figures and its newest known videos' numbers, written as a run.
 * A job that fails lets go of its tally through IG Account Tracker's tick,
 * which says why (`settleEndedReads`, `schedule.ts`).
 */
export async function runTiktokPhoneRead(job: QueuedJob, target: CommandTarget, database: CustomShellDb = defaultDb): Promise<void> {
  const tallyId = String(job.payload.tallyId ?? "")
  const kind: IgReadKind = job.payload.kind === "again" || job.payload.kind === "weekly" || job.payload.kind === "daily" ? job.payload.kind : "first"
  const [tally] = await database
    .select()
    .from(contentIgTallies)
    .where(and(eq(contentIgTallies.id, tallyId), eq(contentIgTallies.ownerId, job.userId), eq(contentIgTallies.network, "tiktok")))
    .limit(1)
  // Deleted while it waited: nothing to read for.
  if (!tally) return
  const known = await database
    .select()
    .from(contentIgTallyPosts)
    .where(eq(contentIgTallyPosts.tallyId, tally.id))
    .orderBy(desc(contentIgTallyPosts.postedAt))
    .limit(PHONE_POSTS)
  const urlOf = (code: string) => postUrl({ code, kind: "reel" }, "tiktok", tally.handle)
  const reading = await tiktokReadAccount(target, { handle: tally.handle, postUrls: known.map((row) => urlOf(row.code)) })
  const at = now()
  if (reading.missing) return writeIgRead(tally, job.id, kind, answered("missing"), database, at)
  const numbers = new Map(reading.numbers.map((each) => [each.url, each]))
  const posts: IgAccountPost[] = known.flatMap((row) => {
    const read = numbers.get(urlOf(row.code))
    if (!read) return []
    return [
      {
        code: row.code,
        kind: row.kind,
        caption: row.caption,
        plays: read.views,
        likes: read.likes,
        comments: read.comments,
        postedSeconds: Math.round(row.postedAt.getTime() / 1000),
        durationSeconds: row.durationSeconds,
        thumbnail: row.thumbnailUrl,
        slides: row.slides,
        pinned: row.pinned,
        paid: row.paid,
        sponsors: row.sponsors,
        coauthors: row.coauthors,
        soundId: row.soundId,
        soundName: row.soundName,
        soundArtist: row.soundArtist,
        soundOriginal: row.soundOriginal,
      },
    ]
  })
  await writeIgRead(
    tally,
    job.id,
    kind,
    {
      profile: {
        userPk: null,
        handle: tally.handle,
        name: tally.name,
        bio: tally.bio,
        link: tally.link,
        category: "",
        avatar: null,
        followers: reading.followers ?? tally.followers,
        following: reading.following ?? tally.following,
        mediaCount: reading.posts ?? tally.mediaCount,
        private: false,
      },
      posts,
      cursor: null,
      more: false,
      viewed: posts.length,
      limited: false,
      missing: false,
      private: false,
    },
    database,
    at,
    { by: "phone" }
  )
}
