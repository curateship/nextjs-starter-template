import { and, asc, desc, eq, ilike, inArray, isNotNull, isNull, lte, or, sql } from "drizzle-orm"

import { someNames, type ChannelReads, type DailyTime, type ProjectReadsState } from "@/lib/content-app/channel-tracker/new-videos"
import { DAILY_POSTS, dailyChecksRoom, outlierTimes, type IgPost, type TrackerNetwork } from "@/lib/content-app/ig-tracker/ig-tally"
import { siteSearchPattern } from "@/lib/pages/site-search"
import { viralSays } from "@/lib/viral/viral"
import { now } from "@/server/auth/security"
import { dailyReadOf, forDueDailyReads, saveDailyRead } from "@/server/content-app/channel-tracker/daily-reads"
import { NO_POSTS_A_DAY, roomForDaily } from "@/server/content-app/ig-tracker/daily-room"
import { FAILED_WAIT_MS } from "@/server/content-app/ig-tracker/read"
import { trackerDay } from "@/server/content-app/ig-tracker/signed-out-way"
import { ownedIgPosts, ownedProjectId, postFromRow } from "@/server/content-app/ig-tracker/tallies"
import { contentIgTallies, contentIgTallyPosts, contentIgTallyRuns } from "@/server/content-app/schema"
import { db, type CustomShellDb } from "@/server/db"

/**
 * A project's accounts in IG Account Tracker or TikTok Account Tracker taken
 * together (`workspace/docs/ig-account-tracker.md`, "New posts"): their newest
 * posts in one list, and reading all of them for new ones, on a click or at a
 * time each day. It is YT Channel Tracker's New videos on the accounts'
 * tables (`channel-tracker/new-videos.ts`).
 *
 * Nothing is read here. Each account is marked (`newPostsWantedAt`) and the
 * tracker's own tick reads them one at a time, as a daily check does
 * (`schedule.ts`, `tiktok-read.ts`), so a project of thirty answers at once
 * and a restart loses nothing. When Instagram's posts for the day run out the
 * marks stay, and those accounts are read once the day starts again.
 */

const DAY_MS = 24 * 60 * 60 * 1000

/** A post on the New posts tab, with the account it is from and when that was read, for its New chip. */
export type NewPost = IgPost & {
  account: { tallyId: string; name: string; handle: string; avatarUrl: string | null; followers: number | null; projectId: string | null } & ChannelReads
}

export type NewPostsPage = { posts: NewPost[]; total: number }

/** The project's saved accounts on the network, the sample left out: its posts are made up and it is never read. */
function accountsOf(ownerId: string, network: TrackerNetwork, projectId: string | null) {
  return and(
    eq(contentIgTallies.ownerId, ownerId),
    eq(contentIgTallies.network, network),
    projectId ? eq(contentIgTallies.projectId, projectId) : isNull(contentIgTallies.projectId),
    isNotNull(contentIgTallies.savedAt),
    eq(contentIgTallies.isSample, false)
  )
}

/** The newest posts of every account in the project, newest first, as many as asked for. `q` is words of the post. */
export async function listNewPosts(
  ownerId: string,
  network: TrackerNetwork,
  projectId: string | null,
  { q, limit }: { q: string; limit: number },
  database: CustomShellDb = db
): Promise<NewPostsPage> {
  const project = await ownedProjectId(ownerId, projectId, database)
  const words = q.split(/\s+/).filter(Boolean)
  const where = and(accountsOf(ownerId, network, project), ...words.map((word) => ilike(contentIgTallyPosts.caption, siteSearchPattern(word))))
  const [rows, [count]] = await Promise.all([
    database
      .select({
        post: contentIgTallyPosts,
        name: contentIgTallies.name,
        handle: contentIgTallies.handle,
        avatarUrl: contentIgTallies.avatarUrl,
        followers: contentIgTallies.followers,
        lastRunAt: contentIgTallies.lastRunAt,
      })
      .from(contentIgTallyPosts)
      .innerJoin(contentIgTallies, eq(contentIgTallies.id, contentIgTallyPosts.tallyId))
      .where(where)
      .orderBy(desc(contentIgTallyPosts.postedAt), asc(contentIgTallyPosts.code), asc(contentIgTallyPosts.tallyId))
      .limit(limit),
    database
      .select({ total: sql<number>`count(*)::int` })
      .from(contentIgTallyPosts)
      .innerJoin(contentIgTallies, eq(contentIgTallies.id, contentIgTallyPosts.tallyId))
      .where(where),
  ])
  const before = await readsBefore([...new Set(rows.map((row) => row.post.tallyId))], database)
  return {
    total: count?.total ?? 0,
    posts: rows.map(({ post, lastRunAt, ...account }) => ({
      ...postFromRow(post, network),
      account: {
        ...account,
        tallyId: post.tallyId,
        projectId: project,
        lastReadAt: lastRunAt?.toISOString() ?? null,
        readBeforeAt: before.get(post.tallyId)?.toISOString() ?? null,
      },
    })),
  }
}

/** When each account was read before its last read; one read only once has none. Filling in older posts is no run. */
async function readsBefore(tallyIds: string[], database: CustomShellDb): Promise<Map<string, Date | null>> {
  if (!tallyIds.length) return new Map()
  const ranAt = contentIgTallyRuns.ranAt
  const rows = await database
    .select({ tallyId: contentIgTallyRuns.tallyId, before: sql<Date | null>`(array_agg(${ranAt} order by ${ranAt} desc))[2]`.mapWith(ranAt) })
    .from(contentIgTallyRuns)
    .where(inArray(contentIgTallyRuns.tallyId, tallyIds))
    .groupBy(contentIgTallyRuns.tallyId)
  return new Map(rows.map((row) => [row.tallyId, row.before]))
}

/** The post against its account's usual, as the Posts tab says it, or null with too few posts to say. */
export async function newPostTimes(ownerId: string, tallyId: string, code: string, database: CustomShellDb = db): Promise<number | null> {
  const { posts } = await ownedIgPosts(ownerId, tallyId, database)
  return outlierTimes(posts).get(code) ?? null
}

/** How the project's accounts stand, which its page asks again while any is being read. */
export async function newPostsState(ownerId: string, network: TrackerNetwork, projectId: string | null, database: CustomShellDb = db, at: Date = now()): Promise<ProjectReadsState> {
  const project = await ownedProjectId(ownerId, projectId, database)
  const [accounts, daily] = await Promise.all([
    database
      .select({
        handle: contentIgTallies.handle,
        wanted: contentIgTallies.newPostsWantedAt,
        kind: contentIgTallies.readKind,
        failedAt: contentIgTallies.readErrorAt,
        phoneRead: contentIgTallies.phoneRead,
      })
      .from(contentIgTallies)
      .where(accountsOf(ownerId, network, project))
      .orderBy(asc(contentIgTallies.handle)),
    dailyReadOf(ownerId, network, project, database),
  ])
  const named = (some: typeof accounts) => some.map((account) => `@${account.handle}`)
  // Filling in older posts brings nothing new, so it is not counted as being read here.
  const running = accounts.filter((account) => account.kind !== null && account.kind !== "fill").length
  const wanted = accounts.filter((account) => account.wanted !== null).length
  const held = wanted && network === "instagram" ? await heldBack(ownerId, wanted, database, at) : null
  const phoned = named(accounts.filter((account) => account.phoneRead))
  return {
    reading: running + (held ? 0 : wanted),
    failed: named(accounts.filter((account) => account.failedAt !== null)),
    daily,
    notes: [
      held,
      phoned.length ? `TikTok refused the server, so a phone read ${someNames(phoned)}. A phone finds no new videos, only new numbers for the ones already here.` : null,
    ].filter((note) => note !== null),
  }
}

/** Why the accounts still wanted are not being read, in one line, or null while the day has posts for them. */
async function heldBack(ownerId: string, wanted: number, database: CustomShellDb, at: Date): Promise<string | null> {
  const day = await trackerDay(ownerId, database, at)
  if (dailyChecksRoom(day.left) > 0) return null
  const accounts = `${wanted.toLocaleString("en-US")} ${wanted === 1 ? "account" : "accounts"}`
  const waits = wanted === 1 ? "waits" : "wait"
  if (dailyChecksRoom(day.perDay) < 1) return `${accounts} ${waits} to be read. ${day.refused ?? NO_POSTS_A_DAY}`
  if (day.resting) return `Instagram refused to be read, so ${accounts} ${waits} until it is tried again, within the hour.`
  return `Today's ${day.perDay.toLocaleString("en-US")} posts are used up, so ${accounts} ${waits} for tomorrow. The day starts again at midnight UTC.`
}

/** Marks the project's accounts to be read, `alsoIf` narrowing them, answering how many the project has. One already being read for new posts is left. */
async function wantNewPosts(ownerId: string, network: TrackerNetwork, projectId: string | null, at: Date, database: CustomShellDb, alsoIf?: ReturnType<typeof and>): Promise<number> {
  const mine = accountsOf(ownerId, network, projectId)
  const [counts] = await database.select({ total: sql<number>`count(*)::int` }).from(contentIgTallies).where(mine)
  await database
    .update(contentIgTallies)
    .set({ newPostsWantedAt: at, readError: null, readErrorAt: null, readWaitUntil: null })
    .where(and(mine, isNull(contentIgTallies.newPostsWantedAt), or(isNull(contentIgTallies.readKind), eq(contentIgTallies.readKind, "fill")), alsoIf))
  return counts?.total ?? 0
}

/** Get new posts, for every account in the project. */
export async function getNewPostsOfProject(ownerId: string, network: TrackerNetwork, projectId: string | null, database: CustomShellDb = db, at: Date = now()): Promise<ProjectReadsState> {
  const project = await ownedProjectId(ownerId, projectId, database)
  if (network === "instagram") {
    const day = await trackerDay(ownerId, database, at)
    // Waiting for tomorrow would not help: no day has posts for even one account.
    if (dailyChecksRoom(day.perDay) < 1) throw viralSays(day.refused ?? NO_POSTS_A_DAY)
  }
  if (!(await wantNewPosts(ownerId, network, project, at, database))) throw viralSays("No accounts to read here yet. Add one with Tally an account.")
  return newPostsState(ownerId, network, project, database, at)
}

/**
 * Saves the time each day the project's accounts get their new posts, or with
 * null takes it off. Switched on, it is refused when the day's number can't
 * hold every account read daily, as Daily check is. TikTok has no number.
 */
export async function setDailyNewPosts(
  ownerId: string,
  network: TrackerNetwork,
  projectId: string | null,
  daily: DailyTime | null,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<ProjectReadsState> {
  const project = await ownedProjectId(ownerId, projectId, database)
  if (daily && network === "instagram" && !(await dailyReadOf(ownerId, network, project, database))) {
    const day = await roomForDaily(ownerId, accountsOf(ownerId, network, project), database, at)
    if (!day.room) throw viralSays(NO_POSTS_A_DAY)
    if (!day.fits) {
      const others = day.others ? ` and the ${day.others.toLocaleString("en-US")} read every day already` : ""
      throw viralSays(
        `This project's ${day.added.toLocaleString("en-US")} accounts${others} take ${day.posts.toLocaleString("en-US")} posts a day, ${DAILY_POSTS} each. The tracker reads ${day.perDay.toLocaleString("en-US")}, which holds ${day.room.toLocaleString("en-US")} ${day.room === 1 ? "account" : "accounts"}. Raise "Posts a day read with no account", or add a reading account, in the ⋮ of Projects, under Behaviour, then Instagram.`
      )
    }
  }
  await saveDailyRead(ownerId, network, project, daily, database, at)
  return newPostsState(ownerId, network, project, database, at)
}

/**
 * Marks the accounts of each project whose time has come. Left out: an account
 * its own Daily check read within the day, and one the network said is private
 * or gone, which is asked again once its week is over (`readWaitUntil`).
 */
export async function dailyNewPostsTick(network: TrackerNetwork, at: Date = now(), database: CustomShellDb = db): Promise<void> {
  const due = and(
    or(eq(contentIgTallies.dailyCheck, false), isNull(contentIgTallies.lastRunAt), lte(contentIgTallies.lastRunAt, new Date(at.getTime() - DAY_MS))),
    or(isNull(contentIgTallies.readWaitUntil), lte(contentIgTallies.readWaitUntil, new Date(at.getTime() + FAILED_WAIT_MS)))
  )
  await forDueDailyReads(network, ({ ownerId, projectId }) => wantNewPosts(ownerId, network, projectId, at, database, due), at, database)
}
