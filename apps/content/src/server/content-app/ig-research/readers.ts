import { and, asc, eq, inArray, sql } from "drizzle-orm"

import { IG_POSTS_PER_DAY } from "@/lib/viral/instagram"
import { NOTICE_HEADINGS } from "@/lib/social/notice-words"
import { IG_READER_JOB_KINDS } from "@/lib/social/options"
import { uuid } from "@/server/auth/security"
import { Refusal } from "@/server/browser/refusal"
import { promoProfiles } from "@/server/browser/schema"
import { contentIgReaders, contentIgSettings } from "@/server/content-app/schema"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { TryAgainLater } from "@/server/social/jobs"
import { promoLinkedinSearchers } from "@/server/social/linkedin/schema"
import { ringBell } from "@/server/social/notices"
import { promoAccounts, promoBehaviourSettings, promoJobs } from "@/server/social/schema"
import { promoXSearchers } from "@/server/social/x/schema"

/**
 * IG Research's reading accounts (`workspace/docs/ig-research.md`): a browser
 * profile signed in to a throwaway Instagram account that only ever reads
 * (Tyler, 30 Nov 2026: "Spare account in a browser"). It is the one exception
 * to "Instagram runs on a phone only": the accounts that post stay on phones.
 *
 * Instagram shows its search and hashtags to nobody signed out, so a reader
 * signed in to nobody can't do this. Each reading account counts the posts it
 * was shown today and stops at the number in Settings → Behaviour, 200 to
 * begin with (Tyler: "200 a day"). Several take turns, the one with the
 * fewest posts seen first, and one Instagram stopped is skipped until the
 * next day, as X's search accounts are.
 */

/** Today's date in UTC, as a date column stores it. */
export function utcDay(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10)
}

export async function readIgPostsPerDay(userId: string, db: CustomShellDb = defaultDb): Promise<number> {
  const [row] = await db.select({ postsPerDay: contentIgSettings.postsPerDay }).from(contentIgSettings).where(eq(contentIgSettings.userId, userId)).limit(1)
  return row?.postsPerDay ?? IG_POSTS_PER_DAY.start
}

/** Saves the posts a reading account may see in a day, checked against its bounds. */
export async function saveIgPostsPerDay(userId: string, postsPerDay: number, db: CustomShellDb = defaultDb): Promise<number> {
  if (!Number.isInteger(postsPerDay) || postsPerDay < IG_POSTS_PER_DAY.min || postsPerDay > IG_POSTS_PER_DAY.max) {
    throw new Error(`That number has to be a whole number from ${IG_POSTS_PER_DAY.min} to ${IG_POSTS_PER_DAY.max}.`)
  }
  const values = { postsPerDay, updatedAt: new Date() }
  await db.insert(contentIgSettings).values({ userId, ...values }).onConflictDoUpdate({ target: contentIgSettings.userId, set: values })
  return postsPerDay
}

export type IgReaderView = {
  id: string
  profileId: string
  profileName: string
  /** Who Instagram last said the profile is signed in as, or "". */
  handle: string
  postsToday: number
  postsPerDay: number
  /** Why it reads nothing more today, or "" when it may read. */
  stoppedReason: string
  lastUsedAt: string | null
}

export async function listIgReaders(userId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<IgReaderView[]> {
  const today = utcDay(now)
  const postsPerDay = await readIgPostsPerDay(userId, db)
  const rows = await db
    .select({ reader: contentIgReaders, profileName: promoProfiles.name })
    .from(contentIgReaders)
    .innerJoin(promoProfiles, eq(promoProfiles.id, contentIgReaders.profileId))
    .where(eq(contentIgReaders.userId, userId))
    .orderBy(asc(contentIgReaders.createdAt), asc(contentIgReaders.id))
  return rows.map(({ reader, profileName }) => {
    const postsToday = reader.viewsOn === today ? reader.views : 0
    return {
      id: reader.id,
      profileId: reader.profileId,
      profileName,
      handle: reader.handle,
      postsToday,
      postsPerDay,
      stoppedReason:
        reader.stoppedOn === today
          ? reader.stopReason
          : postsToday >= postsPerDay
            ? `It has seen ${postsToday} of ${postsPerDay} posts today, so it rests until midnight UTC.`
            : "",
      lastUsedAt: reader.lastUsedAt?.toISOString() ?? null,
    }
  })
}

/** How many posts every reading account may still see today, added up: what the tool shows and the re-check spends. */
export async function igPostsLeftToday(userId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<{ left: number; seen: number; perDay: number; readers: number }> {
  const readers = await listIgReaders(userId, db, now)
  const usable = readers.filter((reader) => !reader.stoppedReason)
  return {
    left: usable.reduce((sum, reader) => sum + Math.max(0, reader.postsPerDay - reader.postsToday), 0),
    seen: readers.reduce((sum, reader) => sum + reader.postsToday, 0),
    perDay: readers.length * (readers[0]?.postsPerDay ?? (await readIgPostsPerDay(userId, db))),
    readers: readers.length,
  }
}

/** True when the profile reads Instagram, so it can't hold an account, be the reader or search X or LinkedIn. */
export async function profileReadsInstagram(profileId: string, db: CustomShellDb = defaultDb): Promise<boolean> {
  const [row] = await db.select({ id: contentIgReaders.id }).from(contentIgReaders).where(eq(contentIgReaders.profileId, profileId)).limit(1)
  return Boolean(row)
}

/**
 * Makes a browser profile a reading account. The profile must hold no
 * account of any network, must not be the reader, which stays signed in to
 * nobody, and must not search X or LinkedIn.
 */
export async function addIgReader(userId: string, profileId: string, db: CustomShellDb = defaultDb): Promise<string> {
  const [profile] = await db
    .select({ name: promoProfiles.name })
    .from(promoProfiles)
    .where(and(eq(promoProfiles.id, profileId), eq(promoProfiles.userId, userId)))
    .limit(1)
  if (!profile) throw new Error("That browser profile does not exist.")
  const [holder] = await db.select({ id: promoAccounts.id }).from(promoAccounts).where(eq(promoAccounts.profileId, profileId)).limit(1)
  if (holder) {
    throw new Error(`The profile ${profile.name} holds an account that posts, so it can't read Instagram. A reading account only ever reads.`)
  }
  const [reader] = await db
    .select({ id: promoBehaviourSettings.readerProfileId })
    .from(promoBehaviourSettings)
    .where(eq(promoBehaviourSettings.userId, userId))
    .limit(1)
  if (reader?.id === profileId) {
    throw new Error(`The profile ${profile.name} is the reader, which has to stay signed in to nobody. Make a new profile for Instagram.`)
  }
  const [xSearcher] = await db.select({ id: promoXSearchers.id }).from(promoXSearchers).where(eq(promoXSearchers.profileId, profileId)).limit(1)
  if (xSearcher) throw new Error(`The profile ${profile.name} already searches X. Make a new profile for Instagram.`)
  const [linkedinSearcher] = await db
    .select({ id: promoLinkedinSearchers.id })
    .from(promoLinkedinSearchers)
    .where(eq(promoLinkedinSearchers.profileId, profileId))
    .limit(1)
  if (linkedinSearcher) throw new Error(`The profile ${profile.name} already searches LinkedIn. Make a new profile for Instagram.`)
  const id = uuid()
  const added = await db.insert(contentIgReaders).values({ id, userId, profileId }).onConflictDoNothing().returning({ id: contentIgReaders.id })
  if (!added.length) throw new Error(`The profile ${profile.name} already reads Instagram.`)
  return id
}

/** Stops a profile reading Instagram. Its waiting reads go to another reading account when they run. */
export async function removeIgReader(userId: string, readerId: string, db: CustomShellDb = defaultDb): Promise<void> {
  const removed = await db
    .delete(contentIgReaders)
    .where(and(eq(contentIgReaders.id, readerId), eq(contentIgReaders.userId, userId)))
    .returning({ id: contentIgReaders.id })
  if (!removed.length) throw new Error("That reading account is not saved any more.")
}

/** A read waiting in a reading account's lane is counted as this many posts when picking where the next goes. */
const POSTS_PER_WAITING_READ = 20

/** What any Instagram read says when there is no reading account. */
export const NO_IG_READER_MESSAGE =
  "There is no Instagram reading account, so Instagram can't be read. Instagram shows its search to nobody signed out. Add a browser profile signed in to a throwaway Instagram account under Instagram in Settings → Behaviour."

export type PickedIgReader = { id: string; profileId: string; profileName: string; postsLeft: number }

/**
 * The reading account to read with now: the fewest posts seen today, counting
 * reads already waiting in its lane, then the one used longest ago. Refused
 * when there is none or every one has used its day.
 */
export async function pickIgReader(userId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<PickedIgReader> {
  const readers = await listIgReaders(userId, db, now)
  if (!readers.length) throw new Refusal(NO_IG_READER_MESSAGE)
  const waiting = await db
    .select({ lane: promoJobs.lane, n: sql<number>`count(*)::int` })
    .from(promoJobs)
    .where(and(eq(promoJobs.userId, userId), inArray(promoJobs.kind, [...IG_READER_JOB_KINDS]), inArray(promoJobs.status, ["queued", "running"])))
    .groupBy(promoJobs.lane)
  const queued = new Map(waiting.map((row) => [row.lane ?? "", row.n]))
  const load = (reader: IgReaderView) => reader.postsToday + (queued.get(reader.profileId) ?? 0) * POSTS_PER_WAITING_READ
  const best = readers
    .filter((reader) => !reader.stoppedReason)
    .sort((a, b) => load(a) - load(b) || (a.lastUsedAt ?? "").localeCompare(b.lastUsedAt ?? "") || a.id.localeCompare(b.id))[0]
  if (!best) {
    const first = readers[0]
    throw new Refusal(
      readers.length === 1 && first
        ? `The Instagram reading account in ${first.profileName} can't read any more today. ${first.stoppedReason}`
        : `Every Instagram reading account is resting until midnight UTC. Each has seen its ${first?.postsPerDay ?? 0} posts or was stopped by Instagram. Add another under Instagram in Settings → Behaviour, or raise the number there.`
    )
  }
  return { id: best.id, profileId: best.profileId, profileName: best.profileName, postsLeft: best.postsPerDay - best.postsToday }
}

/**
 * The reading account a read filed under `profileId` runs as: that one while
 * it may still read, else the best other one, which the read moves to.
 */
export async function igReaderForLane(
  userId: string,
  profileId: string | null,
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<{ reader: PickedIgReader } | { moveTo: string }> {
  const readers = await listIgReaders(userId, db, now)
  const filed = readers.find((reader) => reader.profileId === profileId)
  if (filed && !filed.stoppedReason) {
    return { reader: { id: filed.id, profileId: filed.profileId, profileName: filed.profileName, postsLeft: filed.postsPerDay - filed.postsToday } }
  }
  const picked = await pickIgReader(userId, db, now)
  return { moveTo: picked.profileId }
}

/**
 * Adds the posts one read showed to the reading account's day. When
 * Instagram said to wait, the account stops for the day, the bell rings once,
 * and the read is tried again later, on another reading account if one can
 * read: an answer given while Instagram asks to wait is never kept.
 */
export async function spendIgPosts(
  readerId: string,
  read: { viewed: number; limited: boolean },
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<void> {
  const today = utcDay(now)
  const viewed = Math.max(0, Math.round(read.viewed))
  await db
    .update(contentIgReaders)
    .set({
      views: sql`CASE WHEN ${contentIgReaders.viewsOn} = ${today}::date THEN ${contentIgReaders.views} + ${viewed} ELSE ${viewed} END`,
      viewsOn: today,
      lastUsedAt: now,
      ...(read.limited ? { stoppedOn: today, stopReason: "Instagram asked it to wait, so it rests until midnight UTC." } : {}),
    })
    .where(eq(contentIgReaders.id, readerId))
  if (!read.limited) return
  await ringIgReaderStopped(readerId, "Instagram asked it to wait a few minutes, which it says when an account looks at too much.", db, now)
  throw new TryAgainLater("Instagram asked the reading account to wait, so nothing it read was kept.", 15 * 60_000)
}

/** Stops a reading account for the rest of today with the reason, and rings the bell once. */
export async function stopIgReader(readerId: string, reason: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  await db
    .update(contentIgReaders)
    .set({ stoppedOn: utcDay(now), stopReason: reason.slice(0, 1_000) })
    .where(eq(contentIgReaders.id, readerId))
  await ringIgReaderStopped(readerId, reason, db, now)
}

async function ringIgReaderStopped(readerId: string, reason: string, db: CustomShellDb, now: Date): Promise<void> {
  const [reader] = await db
    .select({ userId: contentIgReaders.userId, name: promoProfiles.name })
    .from(contentIgReaders)
    .innerJoin(promoProfiles, eq(promoProfiles.id, contentIgReaders.profileId))
    .where(eq(contentIgReaders.id, readerId))
    .limit(1)
  if (!reader) return
  await ringBell(
    reader.userId,
    {
      kind: "ig_reader",
      targetId: `${readerId}:${utcDay(now)}`,
      message: `${NOTICE_HEADINGS.ig_reader} ${reader.name}`,
      detail: `${reason} It reads nothing more today; the other reading accounts carry on.`,
      href: "/admin/settings/behaviour",
    },
    db,
    now
  )
}

/** Writes who Instagram says the reading account is signed in as, after each look. */
export async function saveIgReaderHandle(readerId: string, handle: string, db: CustomShellDb = defaultDb): Promise<void> {
  await db.update(contentIgReaders).set({ handle: handle.slice(0, 40) }).where(eq(contentIgReaders.id, readerId))
}

/** True when an Instagram account that posts carries this handle, so a reading account signed in as it is stopped. */
export async function igHandlePosts(userId: string, handle: string, db: CustomShellDb = defaultDb): Promise<boolean> {
  if (!handle) return false
  const [row] = await db
    .select({ id: promoAccounts.id })
    .from(promoAccounts)
    .where(and(eq(promoAccounts.userId, userId), eq(promoAccounts.platform, "instagram"), sql`lower(${promoAccounts.handle}) = lower(${handle})`))
    .limit(1)
  return Boolean(row)
}
