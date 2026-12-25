import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm"

import {
  DAILY_POSTS,
  FILL_POSTS,
  FIRST_READ_POSTS,
  igKindTotals,
  outlierTimes,
  postTitle,
  TRACKER_WORDS,
  WEEKLY_POSTS,
  type IgProfile,
  type IgReadKind,
  type IgRunKind,
} from "@/lib/content-app/ig-tracker/ig-tally"
import { isOutlier, timesText } from "@/lib/content-app/outliers"
import { NOTICE_HEADINGS } from "@/lib/social/notice-words"
import { now, uuid } from "@/server/auth/security"
import { igAccount, type IgAccountAnswer, type IgAccountPost } from "@/server/content-app/ig-research/calls"
import { spendIgPosts } from "@/server/content-app/ig-research/readers"
import { contentIgTallies, contentIgTallyPostPlays, contentIgTallyPosts, contentIgTallyRuns, type ContentIgTallyRow } from "@/server/content-app/schema"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import type { QueuedJob } from "@/server/social/jobs"
import { ringBell } from "@/server/social/notices"
import { promoJobs } from "@/server/social/schema"
import type { IgReader } from "@/server/viral/project-search"

/**
 * One IG Account Tracker read in a reading account's browser
 * (`workspace/docs/ig-account-tracker.md`), handed here by the runner once
 * the account was looked at and found fit (`runIgRead` in
 * `src/server/social/runner.ts`). Every post it put in front of the reading
 * account counts against the tracker's share of that account's day.
 *
 * - **A first read** takes the profile and the newest 100 posts at once.
 * - **Run again and the weekly run** take the profile, new posts until one
 *   already known, and the numbers of the newest 24 again.
 * - **A daily check** takes the profile and the newest 12, more when the
 *   account posted more since the last read.
 * - **Filling in** takes older posts from where the last page ended, up to
 *   60 at a time, with no profile and no run.
 *
 * Each read is no more than what the reading account has left of the
 * tracker's share today.
 */

/** The most one read takes in, whatever is left of the day: the routine's own cap. */
const READ_MOST = 120

/** How many of the newest known posts a run hands the routine, to stop at the first it meets. */
const KNOWN_CODES = 60

/**
 * How long the tick leaves a tally alone after Instagram said there is no
 * such account, or that it is private: asking every hour would spend a
 * browser read on an answer that will not change. Run again still reads at once.
 */
const ANSWERED_WAIT_MS = 7 * 24 * 60 * 60 * 1000
/** How long an account whose posts Instagram shows to nobody signed out is left to the reading accounts. */
export const HIDDEN_WAIT_MS = ANSWERED_WAIT_MS
/** After any other failed read, the tick tries the tally again an hour later. */
export const FAILED_WAIT_MS = 60 * 60 * 1000

type ReadPlan = { withProfile: boolean; mode: "newest" | "older"; max: number; min: number }

function planFor(kind: IgReadKind, left: number): ReadPlan {
  const room = Math.max(0, Math.min(left, READ_MOST))
  if (kind === "first") return { withProfile: true, mode: "newest", max: Math.min(room, FIRST_READ_POSTS), min: 0 }
  if (kind === "fill") return { withProfile: false, mode: "older", max: Math.min(room, FILL_POSTS), min: 0 }
  const least = kind === "daily" ? DAILY_POSTS : WEEKLY_POSTS
  return { withProfile: true, mode: "newest", max: room, min: Math.min(least, room) }
}

export async function runIgAccountRead(job: QueuedJob, reading: IgReader, db: CustomShellDb = defaultDb, at: Date = now()): Promise<void> {
  const tallyId = String(job.payload.tallyId ?? "")
  const kind = readKindOf(job.payload.kind)
  const [tally] = await db
    .select()
    .from(contentIgTallies)
    .where(and(eq(contentIgTallies.id, tallyId), eq(contentIgTallies.ownerId, job.userId)))
    .limit(1)
  // Deleted while it waited: nothing to read for.
  if (!tally) return
  // With no page of its own to go on from, filling in starts at the newest: the reads before it had no account, and
  // their page keys mean nothing here.
  if (kind === "fill" && tally.fillDone) {
    await clearRead(tally.id, job.id, db, at)
    return
  }
  const plan = planFor(kind, reading.reader.postsLeft)
  const known =
    plan.mode === "newest" && kind !== "first"
      ? (
          await db
            .select({ code: contentIgTallyPosts.code })
            .from(contentIgTallyPosts)
            .where(and(eq(contentIgTallyPosts.tallyId, tally.id), eq(contentIgTallyPosts.pinned, false)))
            .orderBy(desc(contentIgTallyPosts.postedAt))
            .limit(KNOWN_CODES)
        ).map((row) => row.code)
      : []
  const answer = await igAccount(reading.target, {
    handle: tally.handle,
    userPk: tally.userPk,
    withProfile: plan.withProfile,
    mode: plan.mode,
    max: plan.max,
    min: plan.min,
    known,
    cursor: kind === "fill" ? tally.fillCursor : null,
  })
  // Throws to try again later when Instagram asked to wait: nothing it read then is kept.
  await spendIgPosts(reading.reader.id, answer, db, at, "tracker")
  await writeIgRead(tally, job.id, kind, answer, db, at)
}

function readKindOf(value: unknown): IgReadKind {
  return value === "again" || value === "weekly" || value === "daily" || value === "fill" ? value : "first"
}

/** Ends the tally's read, if this job is still the one it waits on. */
export async function clearRead(tallyId: string, jobId: string, db: CustomShellDb, at: Date, extra: Partial<typeof contentIgTallies.$inferInsert> = {}) {
  await db
    .update(contentIgTallies)
    .set({ readJobId: null, readKind: null, updatedAt: at, ...extra })
    .where(and(eq(contentIgTallies.id, tallyId), eq(contentIgTallies.readJobId, jobId)))
}

function postValues(tallyId: string, post: IgAccountPost, at: Date) {
  return {
    tallyId,
    code: post.code,
    kind: post.kind,
    caption: post.caption,
    thumbnailUrl: post.thumbnail,
    slides: post.slides,
    plays: post.plays,
    likes: post.likes,
    comments: post.comments,
    // A post Instagram gave no time for is placed at the read, never left out.
    postedAt: post.postedSeconds ? new Date(post.postedSeconds * 1000) : at,
    durationSeconds: post.durationSeconds,
    soundId: post.soundId,
    soundName: post.soundName,
    soundArtist: post.soundArtist,
    soundOriginal: post.soundOriginal,
    pinned: post.pinned,
    paid: post.paid,
    sponsors: post.sponsors,
    coauthors: post.coauthors,
    readAt: at,
  }
}

/**
 * Writes what one read found: every post it read,
 * with its numbers now; for a run, the profile, the run's totals over every
 * post known and each post's numbers at this run; for filling in, where the
 * next page starts. A missing or private account says so on the tally.
 * TikTok Account Tracker's reads are written here too (`tiktok-read.ts`),
 * and Instagram's with no account (`signed-out.ts`).
 */
export async function writeIgRead(
  tally: ContentIgTallyRow,
  jobId: string,
  kind: IgReadKind,
  answer: IgAccountAnswer,
  db: CustomShellDb = defaultDb,
  at: Date = now(),
  reader: ReadBy = { by: "account" }
): Promise<void> {
  if (answer.missing) {
    await clearRead(tally.id, jobId, db, at, {
      readError: `${TRACKER_WORDS[tally.network].app} has no account at @${tally.handle}. Check the handle and tally it again.`,
      readErrorAt: at,
      readWaitUntil: new Date(at.getTime() + ANSWERED_WAIT_MS),
    })
    return
  }
  if (answer.private) {
    await clearRead(tally.id, jobId, db, at, {
      ...(answer.profile ? profileValues(answer.profile) : {}),
      isPrivate: true,
      readError: `@${tally.handle} is private, so its posts can't be read. Nothing was counted.`,
      readErrorAt: at,
      readWaitUntil: new Date(at.getTime() + ANSWERED_WAIT_MS),
    })
    return
  }

  const before = new Set(
    (await db.select({ code: contentIgTallyPosts.code }).from(contentIgTallyPosts).where(eq(contentIgTallyPosts.tallyId, tally.id))).map((row) => row.code)
  )
  const runId = kind === "fill" ? null : uuid()
  await db.transaction(async (tx) => {
    for (let start = 0; start < answer.posts.length; start += 200) {
      const chunk = answer.posts.slice(start, start + 200).map((post) => postValues(tally.id, post, at))
      await tx
        .insert(contentIgTallyPosts)
        .values(chunk)
        .onConflictDoUpdate({
          target: [contentIgTallyPosts.tallyId, contentIgTallyPosts.code],
          set: {
            kind: sql`excluded.kind`,
            caption: sql`excluded.caption`,
            thumbnailUrl: sql`excluded.thumbnail_url`,
            slides: sql`excluded.slides`,
            // Never wiped by a read that could not see them: a count Instagram hid this time keeps the last one.
            plays: sql`coalesce(excluded.plays, ${contentIgTallyPosts.plays})`,
            likes: sql`coalesce(excluded.likes, ${contentIgTallyPosts.likes})`,
            comments: sql`coalesce(excluded.comments, ${contentIgTallyPosts.comments})`,
            durationSeconds: sql`excluded.duration_seconds`,
            soundId: sql`excluded.sound_id`,
            soundName: sql`excluded.sound_name`,
            soundArtist: sql`excluded.sound_artist`,
            soundOriginal: sql`excluded.sound_original`,
            // Only the newest pages show a pin, so reading older posts never takes one off.
            pinned: kind === "fill" ? sql`${contentIgTallyPosts.pinned}` : sql`excluded.pinned`,
            paid: sql`excluded.paid`,
            sponsors: sql`excluded.sponsors`,
            coauthors: sql`excluded.coauthors`,
            readAt: sql`excluded.read_at`,
          },
        })
    }
    if (kind === "fill") {
      await tx
        .update(contentIgTallies)
        .set({ ...fillPlace(kind, answer, reader), readJobId: null, readKind: null, updatedAt: at })
        .where(and(eq(contentIgTallies.id, tally.id), eq(contentIgTallies.readJobId, jobId)))
      return
    }
    const runKind = kind as IgRunKind
    const all = await tx
      .select({ kind: contentIgTallyPosts.kind, plays: contentIgTallyPosts.plays, likes: contentIgTallyPosts.likes, comments: contentIgTallyPosts.comments })
      .from(contentIgTallyPosts)
      .where(eq(contentIgTallyPosts.tallyId, tally.id))
    const profile: IgProfile = answer.profile
      ? { name: answer.profile.name, bio: answer.profile.bio, link: answer.profile.link, category: answer.profile.category }
      : { name: tally.name, bio: tally.bio, link: tally.link, category: tally.category }
    await tx.insert(contentIgTallyRuns).values({
      id: runId as string,
      tallyId: tally.id,
      ranAt: at,
      kind: runKind,
      followers: answer.profile?.followers ?? tally.followers,
      following: answer.profile?.following ?? tally.following,
      mediaCount: answer.profile?.mediaCount ?? tally.mediaCount,
      totals: igKindTotals(all),
      profile,
      postsRead: answer.posts.length,
    })
    if (answer.posts.length) {
      await tx.insert(contentIgTallyPostPlays).values(
        answer.posts.map((post) => ({ runId: runId as string, tallyId: tally.id, code: post.code, plays: post.plays, likes: post.likes, comments: post.comments, readAt: at }))
      )
    }
    await tx
      .update(contentIgTallies)
      .set({
        ...(answer.profile ? profileValues(answer.profile) : {}),
        isPrivate: false,
        lastRunAt: at,
        ...(runKind === "daily" ? {} : { weeklyRunAt: at }),
        ...fillPlace(kind, answer, reader),
        ...(reader.by === "nobody" ? { hiddenUntil: null } : {}),
        phoneRead: reader.by === "phone",
        readJobId: null,
        readKind: null,
        readError: null,
        readErrorAt: null,
        readWaitUntil: null,
        updatedAt: at,
      })
      .where(eq(contentIgTallies.id, tally.id))
  })
  if (runId && (kind === "weekly" || kind === "daily")) {
    const fresh = answer.posts.filter((post) => !before.has(post.code)).map((post) => post.code)
    await ringNewOutliers(tally, fresh, db, at).catch((error: unknown) => console.error("A new outlier's bell did not ring", tally.id, error))
  }
}

/**
 * Who read: a reading account (or yt-dlp), a TikTok account's phone, which
 * sees no new video, or nobody signed in, whose place in the older posts is
 * kept apart. `gap` when a read with no account stopped before it met a post
 * already known.
 */
type ReadBy = { by: "account" } | { by: "phone" } | { by: "nobody"; gap: boolean }

/**
 * Where the filling-in goes on from. The first read starts it where its
 * newest pages ended, and each filling-in moves it on. A later run leaves it
 * where it is, unless it left newer posts out: then it starts again from
 * there, and passes what is known already without opening it.
 */
function fillPlace(kind: IgReadKind, answer: IgAccountAnswer, reader: ReadBy): Partial<typeof contentIgTallies.$inferInsert> {
  const moves = kind === "first" || kind === "fill" || (reader.by === "nobody" && reader.gap)
  if (!moves) return {}
  const cursor = answer.more ? answer.cursor : null
  return { ...(reader.by === "nobody" ? { signedOutCursor: cursor } : { fillCursor: cursor }), fillDone: !answer.more }
}

function profileValues(profile: NonNullable<IgAccountAnswer["profile"]>): Partial<typeof contentIgTallies.$inferInsert> {
  return {
    ...(profile.userPk ? { userPk: profile.userPk } : {}),
    name: profile.name || `@${profile.handle}`,
    bio: profile.bio,
    link: profile.link,
    category: profile.category,
    ...(profile.avatar ? { avatarUrl: profile.avatar } : {}),
    followers: profile.followers,
    following: profile.following,
    mediaCount: profile.mediaCount,
  }
}

/**
 * Bell on a new outlier (Part 26): a weekly run or a daily check that found
 * new posts at 3 times the account's usual or more rings the bell once,
 * naming the account and its best new post. Each post is named once.
 */
async function ringNewOutliers(tally: ContentIgTallyRow, freshCodes: string[], db: CustomShellDb, at: Date): Promise<void> {
  if (!freshCodes.length || tally.isSample || !tally.savedAt) return
  const posts = await db
    .select({ code: contentIgTallyPosts.code, kind: contentIgTallyPosts.kind, plays: contentIgTallyPosts.plays, likes: contentIgTallyPosts.likes, caption: contentIgTallyPosts.caption, rung: contentIgTallyPosts.outlierRungAt, postedAt: contentIgTallyPosts.postedAt })
    .from(contentIgTallyPosts)
    .where(eq(contentIgTallyPosts.tallyId, tally.id))
  const times = outlierTimes(posts.map((post) => ({ ...post, postedAt: post.postedAt.toISOString() })))
  const named = posts
    .filter((post) => freshCodes.includes(post.code) && !post.rung && isOutlier(times.get(post.code)))
    .sort((a, b) => (times.get(b.code) ?? 0) - (times.get(a.code) ?? 0))
  if (!named.length) return
  // Claimed first, so two runs never name one post twice.
  const claimed = await db
    .update(contentIgTallyPosts)
    .set({ outlierRungAt: at })
    .where(and(eq(contentIgTallyPosts.tallyId, tally.id), inArray(contentIgTallyPosts.code, named.map((post) => post.code)), isNull(contentIgTallyPosts.outlierRungAt)))
    .returning({ code: contentIgTallyPosts.code })
  if (!claimed.length) return
  const best = named.find((post) => claimed.some((each) => each.code === post.code)) ?? named[0]
  const more = claimed.length - 1
  const kind = tally.network === "tiktok" ? "tiktok_outlier" : "ig_outlier"
  await ringBell(
    tally.ownerId,
    {
      kind,
      targetId: `${tally.id}:${best.code}`,
      message: `${NOTICE_HEADINGS[kind]}${tally.handle}${more ? ` and ${more} more` : ""}`,
      detail: `"${postTitle(best.caption, best.kind, tally.network)}" is at ${timesText(times.get(best.code) ?? 0)} for @${tally.handle}. Open it in ${TRACKER_WORDS[tally.network].tool}.`,
      href: `/admin/projects?tool=${tally.network === "tiktok" ? "tiktok-account" : "ig-account"}&tally=${encodeURIComponent(tally.id)}&open=${encodeURIComponent(best.code)}${best.kind === "reel" ? "" : `&form=${best.kind}`}`,
    },
    db,
    at
  )
}

/**
 * A read refused or given up on before its own code wrote anything: the
 * tally says why, so it never stays "Reading" for ever.
 */
export async function settleFailedIgAccountJob(job: { id: string; kind: string }, message: string, db: CustomShellDb = defaultDb): Promise<void> {
  if (job.kind !== "ig_account") return
  const [row] = await db.select({ payload: promoJobs.payload }).from(promoJobs).where(eq(promoJobs.id, job.id)).limit(1)
  const tallyId = typeof row?.payload?.tallyId === "string" ? row.payload.tallyId : ""
  if (!tallyId) return
  const at = now()
  await clearRead(tallyId, job.id, db, at, { readError: message.slice(0, 1_000), readErrorAt: at, readWaitUntil: new Date(at.getTime() + FAILED_WAIT_MS) })
}
