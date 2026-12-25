import { and, asc, desc, eq, ilike, inArray, isNotNull, isNull, lte, sql } from "drizzle-orm"

import type { ChannelReads } from "@/lib/content-app/channel-tracker/new-videos"
import type { TallyVideo } from "@/lib/content-app/channel-tracker/tally"
import { knownTimeZone, nextLocalMinute } from "@/lib/social/waking"
import { viralSays } from "@/lib/viral/viral"
import { now, uuid } from "@/server/auth/security"
import { ownedProjectId, wantedNewVideosTick } from "@/server/content-app/channel-tracker/tallies"
import { contentChannelDailyReads, contentChannelTallies, contentChannelTallyRuns, contentChannelTallyVideos } from "@/server/content-app/schema"
import { db, type CustomShellDb } from "@/server/db"

/**
 * A project's channels in YT Channel Tracker taken together
 * (`workspace/docs/tools.md`, "New videos"): their newest videos in one list,
 * and reading all of them for new ones, on a press or at a time each day.
 *
 * Neither reads YouTube here. Each marks the channels (`newVideosWantedAt`)
 * and `wantedNewVideosTick` reads them in the background, a few a pass, so a
 * project of thirty channels answers at once and a restart loses nothing.
 *
 * A null project is the channels filed under none, as everywhere in the tracker.
 */

/** A video on the New videos tab, with the channel it is from and when that was read, for its New chip. */
export type NewVideo = Omit<TallyVideo, "subtitleLines" | "subtitleLanguages" | "timestamps"> & {
  channel: { tallyId: string; title: string; avatarUrl: string | null } & ChannelReads
}

export type NewVideosPage = { videos: NewVideo[]; total: number }

export type NewVideosState = {
  /** How many of the project's channels are being read now, or wait to be. */
  reading: number
  /** The channels whose last read failed, by name; each one's tally says why. */
  failed: string[]
  /** The time each day, or null for none. */
  daily: { minuteOfDay: number; timeZone: string; nextRunAt: string } | null
}

/** The project's saved channels, the sample left out: its videos are made up and it never runs. */
function channelsOf(ownerId: string, projectId: string | null) {
  return and(
    eq(contentChannelTallies.ownerId, ownerId),
    projectId ? eq(contentChannelTallies.projectId, projectId) : isNull(contentChannelTallies.projectId),
    isNotNull(contentChannelTallies.savedAt),
    eq(contentChannelTallies.isSample, false)
  )
}

function dailyOf(ownerId: string, projectId: string | null) {
  return and(
    eq(contentChannelDailyReads.ownerId, ownerId),
    projectId ? eq(contentChannelDailyReads.projectId, projectId) : isNull(contentChannelDailyReads.projectId)
  )
}

/** The newest videos of every channel in the project, newest first, as many as asked for. `q` is words in the title. */
export async function listNewVideos(
  ownerId: string,
  projectId: string | null,
  { q, limit }: { q: string; limit: number },
  database: CustomShellDb = db
): Promise<NewVideosPage> {
  const project = await ownedProjectId(ownerId, projectId, database)
  const words = q.split(/\s+/).filter(Boolean)
  const where = and(
    channelsOf(ownerId, project),
    // "%" and "_" typed are themselves, not a pattern's.
    ...words.map((word) => ilike(contentChannelTallyVideos.title, `%${word.replace(/[\\%_]/g, "\\$&")}%`))
  )
  const [rows, [count]] = await Promise.all([
    database
      .select({ video: contentChannelTallyVideos, tallyId: contentChannelTallies.id, title: contentChannelTallies.title, avatarUrl: contentChannelTallies.avatarUrl, lastRunAt: contentChannelTallies.lastRunAt })
      .from(contentChannelTallyVideos)
      .innerJoin(contentChannelTallies, eq(contentChannelTallies.id, contentChannelTallyVideos.tallyId))
      .where(where)
      .orderBy(desc(contentChannelTallyVideos.postedAt), asc(contentChannelTallyVideos.videoId))
      .limit(limit),
    database
      .select({ total: sql<number>`count(*)::int` })
      .from(contentChannelTallyVideos)
      .innerJoin(contentChannelTallies, eq(contentChannelTallies.id, contentChannelTallyVideos.tallyId))
      .where(where),
  ])
  const before = await readsBefore([...new Set(rows.map((row) => row.tallyId))], database)
  return {
    total: count?.total ?? 0,
    videos: rows.map(({ video, tallyId, title, avatarUrl, lastRunAt }) => ({
      id: video.videoId,
      title: video.title,
      thumbnailUrl: video.thumbnailUrl,
      kind: video.kind,
      durationSeconds: video.durationSeconds,
      views: video.views,
      likes: video.likes,
      comments: video.comments,
      postedAt: video.postedAt.toISOString(),
      roughDate: video.detail !== "exact",
      monthKnown: video.detail === "exact" || video.detail === "month",
      channel: { tallyId, title, avatarUrl, lastReadAt: lastRunAt?.toISOString() ?? null, readBeforeAt: before.get(tallyId)?.toISOString() ?? null },
    })),
  }
}

/** When each channel was read before its last read; one read only once has none. */
async function readsBefore(tallyIds: string[], database: CustomShellDb): Promise<Map<string, Date | null>> {
  if (!tallyIds.length) return new Map()
  const ranAt = contentChannelTallyRuns.ranAt
  const rows = await database
    .select({ tallyId: contentChannelTallyRuns.tallyId, before: sql<Date | null>`(array_agg(${ranAt} order by ${ranAt} desc))[2]`.mapWith(ranAt) })
    .from(contentChannelTallyRuns)
    .where(inArray(contentChannelTallyRuns.tallyId, tallyIds))
    .groupBy(contentChannelTallyRuns.tallyId)
  return new Map(rows.map((row) => [row.tallyId, row.before]))
}

/** How the project's channels stand, which its page asks again while any is being read. */
export async function newVideosState(ownerId: string, projectId: string | null, database: CustomShellDb = db): Promise<NewVideosState> {
  const project = await ownedProjectId(ownerId, projectId, database)
  const [[counts], failed, [daily]] = await Promise.all([
    database
      .select({
        reading: sql<number>`(count(*) filter (where ${contentChannelTallies.newVideosWantedAt} is not null or ${contentChannelTallies.readWantedAt} is not null))::int`,
      })
      .from(contentChannelTallies)
      .where(channelsOf(ownerId, project)),
    database
      .select({ title: contentChannelTallies.title })
      .from(contentChannelTallies)
      .where(and(channelsOf(ownerId, project), isNotNull(contentChannelTallies.readErrorAt)))
      .orderBy(asc(contentChannelTallies.title)),
    database.select().from(contentChannelDailyReads).where(dailyOf(ownerId, project)).limit(1),
  ])
  return {
    reading: counts?.reading ?? 0,
    failed: failed.map((channel) => channel.title),
    daily: daily ? { minuteOfDay: daily.minuteOfDay, timeZone: daily.timeZone, nextRunAt: daily.nextRunAt.toISOString() } : null,
  }
}

/** Marks every channel of the project not already being read, answering how many it has. */
async function wantNewVideos(ownerId: string, projectId: string | null, at: Date, database: CustomShellDb): Promise<number> {
  const [counts] = await database
    .select({ total: sql<number>`count(*)::int` })
    .from(contentChannelTallies)
    .where(channelsOf(ownerId, projectId))
  await database
    .update(contentChannelTallies)
    .set({ newVideosWantedAt: at, readError: null, readErrorAt: null })
    .where(and(channelsOf(ownerId, projectId), isNull(contentChannelTallies.readWantedAt), isNull(contentChannelTallies.newVideosWantedAt)))
  return counts?.total ?? 0
}

/** Get new videos for every channel in the project (Tyler, 24 Dec 2026: "get all newest videos for all channels"). */
export async function getNewVideosOfProject(ownerId: string, projectId: string | null, database: CustomShellDb = db, at: Date = now()): Promise<NewVideosState> {
  const project = await ownedProjectId(ownerId, projectId, database)
  if (!(await wantNewVideos(ownerId, project, at, database))) throw viralSays("No channels to read here yet. Add one with Tally a channel.")
  return newVideosState(ownerId, project, database)
}

/** Saves the time each day the project's channels get their new videos, on the clock of the person's time zone, or with null takes it off. */
export async function setDailyNewVideos(
  ownerId: string,
  projectId: string | null,
  daily: { minuteOfDay: number; timeZone: string } | null,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<NewVideosState> {
  const project = await ownedProjectId(ownerId, projectId, database)
  if (!daily) {
    await database.delete(contentChannelDailyReads).where(dailyOf(ownerId, project))
    return newVideosState(ownerId, project, database)
  }
  const timeZone = knownTimeZone(daily.timeZone)
  const values = { minuteOfDay: daily.minuteOfDay, timeZone, nextRunAt: nextDailyRun(at, timeZone, daily.minuteOfDay), updatedAt: at }
  // Made if missing, then set: the unique index is over an expression, which an upsert here cannot name.
  await database.insert(contentChannelDailyReads).values({ id: uuid(), ownerId, projectId: project, ...values }).onConflictDoNothing()
  await database.update(contentChannelDailyReads).set(values).where(dailyOf(ownerId, project))
  return newVideosState(ownerId, project, database)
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
 * Marks the channels of each project whose time has come. The next time is
 * written first and only by one of two overlapping ticks. A time missed while
 * the server was off runs once as it comes back, however many days went by.
 */
export async function dailyNewVideosTick(at: Date = now(), database: CustomShellDb = db): Promise<void> {
  const due = await database.select().from(contentChannelDailyReads).where(lte(contentChannelDailyReads.nextRunAt, at)).orderBy(asc(contentChannelDailyReads.nextRunAt)).limit(50)
  for (const daily of due) {
    const [claimed] = await database
      .update(contentChannelDailyReads)
      .set({ nextRunAt: nextDailyRun(at, daily.timeZone, daily.minuteOfDay) })
      .where(and(eq(contentChannelDailyReads.id, daily.id), eq(contentChannelDailyReads.nextRunAt, daily.nextRunAt)))
      .returning({ id: contentChannelDailyReads.id })
    if (claimed) await wantNewVideos(daily.ownerId, daily.projectId, at, database)
  }
}

/** The job: the projects whose time has come, then the channels waiting. */
export async function newVideosTick(): Promise<void> {
  await dailyNewVideosTick()
  await wantedNewVideosTick()
}
