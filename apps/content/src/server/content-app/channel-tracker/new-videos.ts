import { and, asc, desc, eq, gte, ilike, inArray, isNotNull, isNull, sql } from "drizzle-orm"

import { NEWEST_FIRST, type ChannelReads, type DailyTime, type NewVideoFilters, type NewVideoSort, type ProjectReadsState } from "@/lib/content-app/channel-tracker/new-videos"
import { moneyByVideo, videoOutlierTimes, windowStart, type TallyVideo, type VideoMoney } from "@/lib/content-app/channel-tracker/tally"
import { siteSearchPattern } from "@/lib/pages/site-search"
import { viralSays } from "@/lib/viral/viral"
import { now } from "@/server/auth/security"
import { dailyReadOf, forDueDailyReads, saveDailyRead } from "@/server/content-app/channel-tracker/daily-reads"
import { loadTally, ownedProjectId, wantedNewVideosTick } from "@/server/content-app/channel-tracker/tallies"
import { contentChannelTallies, contentChannelTallyRuns, contentChannelTallyVideos } from "@/server/content-app/schema"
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
export type NewVideo = TallyVideo & {
  channel: { tallyId: string; title: string; avatarUrl: string | null } & ChannelReads
}

export type NewVideosPage = { videos: NewVideo[]; total: number }

/** The project's saved channels, the sample left out: its videos are made up and it never runs. */
function channelsOf(ownerId: string, projectId: string | null) {
  return and(
    eq(contentChannelTallies.ownerId, ownerId),
    projectId ? eq(contentChannelTallies.projectId, projectId) : isNull(contentChannelTallies.projectId),
    isNotNull(contentChannelTallies.savedAt),
    eq(contentChannelTallies.isSample, false)
  )
}

/** A heading's sort. A length not known yet, drawn as "-", goes last either way, and equal ones go newest first. */
function orderOf({ sort, direction }: NewVideoSort) {
  const by = {
    title: sql`lower(${contentChannelTallyVideos.title})`,
    views: sql`${contentChannelTallyVideos.views}`,
    length: sql`nullif(${contentChannelTallyVideos.durationSeconds}, 0)`,
    posted: sql`${contentChannelTallyVideos.postedAt}`,
  }[sort]
  return [direction === "asc" ? sql`${by} asc nulls last` : sql`${by} desc nulls last`, desc(contentChannelTallyVideos.postedAt), asc(contentChannelTallyVideos.videoId)]
}

/**
 * The videos of every channel in the project, newest first unless another heading is picked, as many as asked for.
 * `q` is words in the title. The sort and the filters are over every video, not only the ones handed out.
 */
export async function listNewVideos(
  ownerId: string,
  projectId: string | null,
  { q, limit, order = NEWEST_FIRST, filters = {} }: { q: string; limit: number; order?: NewVideoSort; filters?: NewVideoFilters },
  database: CustomShellDb = db,
  at: Date = now()
): Promise<NewVideosPage> {
  const project = await ownedProjectId(ownerId, projectId, database)
  const words = q.split(/\s+/).filter(Boolean)
  const where = and(
    channelsOf(ownerId, project),
    filters.channel ? eq(contentChannelTallies.id, filters.channel) : undefined,
    filters.kind ? eq(contentChannelTallyVideos.kind, filters.kind) : undefined,
    filters.since ? gte(contentChannelTallyVideos.postedAt, windowStart(filters.since, at)) : undefined,
    ...words.map((word) => ilike(contentChannelTallyVideos.title, siteSearchPattern(word)))
  )
  const [rows, [count]] = await Promise.all([
    database
      .select({ video: contentChannelTallyVideos, tallyId: contentChannelTallies.id, title: contentChannelTallies.title, avatarUrl: contentChannelTallies.avatarUrl, lastRunAt: contentChannelTallies.lastRunAt })
      .from(contentChannelTallyVideos)
      .innerJoin(contentChannelTallies, eq(contentChannelTallies.id, contentChannelTallyVideos.tallyId))
      .where(where)
      .orderBy(...orderOf(order))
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

/** What a video's panel says that takes its channel's other videos to work out. */
export type NewVideoFigures = {
  /** Null once a run has dropped the video. */
  money: VideoMoney | null
  /** Its views against its side's usual, or null with too few videos to say. */
  outlier: number | null
}

/** One video's money and its views against the usual, the same sums its channel's tally shows. */
export async function newVideoFigures(ownerId: string, tallyId: string, videoId: string, database: CustomShellDb = db): Promise<NewVideoFigures> {
  const { videos, money } = await loadTally(ownerId, tallyId, database)
  return { money: moneyByVideo(videos, money).get(videoId) ?? null, outlier: videoOutlierTimes(videos).get(videoId) ?? null }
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
export async function newVideosState(ownerId: string, projectId: string | null, database: CustomShellDb = db): Promise<ProjectReadsState> {
  const project = await ownedProjectId(ownerId, projectId, database)
  const [[counts], failed, daily] = await Promise.all([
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
    dailyReadOf(ownerId, "youtube", project, database),
  ])
  return {
    reading: counts?.reading ?? 0,
    failed: failed.map((channel) => channel.title),
    daily,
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
export async function getNewVideosOfProject(ownerId: string, projectId: string | null, database: CustomShellDb = db, at: Date = now()): Promise<ProjectReadsState> {
  const project = await ownedProjectId(ownerId, projectId, database)
  if (!(await wantNewVideos(ownerId, project, at, database))) throw viralSays("No channels to read here yet. Add one with Tally a channel.")
  return newVideosState(ownerId, project, database)
}

/** Saves the time each day the project's channels get their new videos, or with null takes it off. */
export async function setDailyNewVideos(
  ownerId: string,
  projectId: string | null,
  daily: DailyTime | null,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<ProjectReadsState> {
  const project = await ownedProjectId(ownerId, projectId, database)
  await saveDailyRead(ownerId, "youtube", project, daily, database, at)
  return newVideosState(ownerId, project, database)
}

/** Marks the channels of each project whose time has come. */
export async function dailyNewVideosTick(at: Date = now(), database: CustomShellDb = db): Promise<void> {
  await forDueDailyReads("youtube", ({ ownerId, projectId }) => wantNewVideos(ownerId, projectId, at, database), at, database)
}

/** The job: the projects whose time has come, then the channels waiting. */
export async function newVideosTick(): Promise<void> {
  await dailyNewVideosTick()
  await wantedNewVideosTick()
}
