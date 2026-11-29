import { and, asc, eq, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm"

import { readChannelInput, CHANNEL_INPUT_ERROR } from "@/lib/content-app/channel-tracker/channel-input"
import {
  DEFAULT_WATCHED_OUT_OF_100,
  CPM_MAX,
  kindTotals,
  moneyByVideo,
  moneyTotals,
  type KindTotals,
  type TallyMoneySettings,
  type TallyVideo,
  type VideoKind,
} from "@/lib/content-app/channel-tracker/tally"
import { MANUAL_UNITS_RESERVE, viralSays, YOUTUBE_QUOTA_MESSAGE } from "@/lib/viral/viral"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { findChannel, readChannelVideos, unitsToRead, type ChannelFound, type ChannelRead } from "@/server/content-app/channel-tracker/read-channel"
import { ensureSampleTally } from "@/server/content-app/channel-tracker/sample"
import {
  contentChannelTallies,
  contentChannelTallyRuns,
  contentChannelTallyVideos,
  type ContentChannelTallyRow,
} from "@/server/content-app/schema"
import { promoProjects } from "@/server/social/schema"
import { backgroundReadsEnabled } from "@/server/viral/watch-switch"
import { getYoutubeApiKey } from "@/server/viral/settings"
import { recordYoutubeUnits, youtubeUnitsLeftToday } from "@/server/viral/youtube-units"

/**
 * YT Channel Tracker's tallies (`workspace/docs/tools.md`). Every read and
 * write is the signed-in person's own: a tally id that is somebody else's
 * reads as gone.
 *
 * A tally shows as soon as it is read and is kept once Save is pressed
 * (Tyler, 28 Nov 2026: "A Save button"). Until then it is a row with no
 * `savedAt`, which the saved list never shows, deleted when the person
 * tallies another channel or once it is a day old.
 */

/** What a tally's money boxes and project hold, as the screen sends them. */
export type TallyMoneyInput = TallyMoneySettings

/** One saved tally on the list: its channel, its newest run's totals and its money. */
export type TallyListRow = {
  id: string
  title: string
  handle: string | null
  avatarUrl: string | null
  subscribers: number | null
  projectId: string | null
  projectName: string | null
  isSample: boolean
  /** Empty until the channel's first read. */
  lastRunAt: string | null
  totals: KindTotals
  money: TallyMoneySettings
  /** Dollars on each side; null on a side with no CPM. */
  dollars: Record<VideoKind, number | null>
  runs: number
}

export type TallyRun = {
  id: string
  ranAt: string
  subscribers: number | null
  totals: KindTotals
  counted: number
  capped: boolean
  split: "lists" | "length"
  units: number
}

/** One tally opened: the channel, its money boxes, every video the newest run read, and every run. */
export type TallyView = {
  id: string
  channelId: string
  title: string
  handle: string | null
  avatarUrl: string | null
  subscribers: number | null
  channelVideos: number | null
  projectId: string | null
  projectName: string | null
  isSample: boolean
  saved: boolean
  /** Empty until the channel's first read. */
  lastRunAt: string | null
  money: TallyMoneySettings
  videos: TallyVideo[]
  /** Oldest first. */
  runs: TallyRun[]
}

/** How long a tally nobody saved is kept. */
const UNSAVED_KEEP_MS = 24 * 60 * 60 * 1000

/** How often a saved tally runs again by itself (Part 18). */
export const WEEKLY_MS = 7 * 24 * 60 * 60 * 1000

/** A weekly run that started this long ago and never finished is taken up again. */
const RUN_STALE_MS = 30 * 60 * 1000

/** How many tallies one tick of the weekly run reads. */
const TALLIES_PER_TICK = 2

const GONE = "That tally is gone. Pick another from the list."

function moneyOf(row: ContentChannelTallyRow): TallyMoneySettings {
  return { longCpm: row.longCpm, shortsCpm: row.shortsCpm, watchedOutOf100: row.watchedOutOf100 }
}

async function ownedTally(ownerId: string, id: string, database: CustomShellDb) {
  const [row] = await database
    .select()
    .from(contentChannelTallies)
    .where(and(eq(contentChannelTallies.id, id), eq(contentChannelTallies.ownerId, ownerId)))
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

async function youtubeKey(database: CustomShellDb) {
  const key = await getYoutubeApiKey(database)
  if (!key) throw viralSays("Tallying a channel needs the YouTube key. Paste one in Settings → YouTube first.")
  return key
}

/** Refuses a read today's units would not cover, before anything is spent. */
async function requireUnits(needed: number, at: Date, database: CustomShellDb) {
  const left = await youtubeUnitsLeftToday(at, database)
  if (left <= 0) throw viralSays(YOUTUBE_QUOTA_MESSAGE)
  if (needed > left) {
    throw viralSays(
      `This channel needs about ${needed.toLocaleString("en-US")} of today's YouTube units and ${left.toLocaleString("en-US")} are left. They come back at midnight Pacific time.`
    )
  }
}

/** Writes one run: its totals, the videos it read in place of the last run's, and the channel as it is now. */
async function writeRun(
  tallyId: string,
  channel: ChannelFound,
  read: ChannelRead,
  at: Date,
  database: CustomShellDb,
  extra: Partial<typeof contentChannelTallies.$inferInsert> = {}
) {
  await database.transaction(async (tx) => {
    await tx
      .update(contentChannelTallies)
      .set({
        channelId: channel.channelId,
        title: channel.title,
        handle: channel.handle,
        avatarUrl: channel.avatarUrl,
        subscribers: channel.subscribers,
        channelVideos: channel.videoCount,
        lastRunAt: at,
        runningSince: null,
        updatedAt: at,
        ...extra,
      })
      .where(eq(contentChannelTallies.id, tallyId))
    await tx.insert(contentChannelTallyRuns).values({
      id: uuid(),
      tallyId,
      ranAt: at,
      subscribers: channel.subscribers,
      totals: kindTotals(read.videos),
      counted: read.videos.length,
      capped: read.capped,
      split: read.split,
      units: read.units,
    })
    await tx.delete(contentChannelTallyVideos).where(eq(contentChannelTallyVideos.tallyId, tallyId))
    for (let start = 0; start < read.videos.length; start += 500) {
      await tx.insert(contentChannelTallyVideos).values(
        read.videos.slice(start, start + 500).map((video) => ({
          tallyId,
          videoId: video.id,
          title: video.title,
          thumbnailUrl: video.thumbnailUrl,
          kind: video.kind,
          durationSeconds: video.durationSeconds,
          views: video.views,
          likes: video.likes,
          comments: video.comments,
          postedAt: new Date(video.postedAt),
        }))
      )
    }
  })
}

/** Finds and reads a channel, recording every unit spent, the find's even when the read is refused. */
async function readWholeChannel(
  lookup: Parameters<typeof findChannel>[0],
  apiKey: string,
  at: Date,
  database: CustomShellDb,
  fetchFn: typeof fetch,
  reserve = 0
): Promise<{ channel: ChannelFound; read: ChannelRead }> {
  await requireUnits(1 + reserve, at, database)
  const found = await findChannel(lookup, apiKey, fetchFn)
  await recordYoutubeUnits(found.units, "channel-tracker", database)
  if (!found.channel) throw viralSays("YouTube has no channel at that link. Check the address and try again.")
  await requireUnits(unitsToRead(found.channel.videoCount) + reserve, at, database)
  const spent = { units: 0 }
  try {
    const read = await readChannelVideos(found.channel.channelId, apiKey, fetchFn, spent)
    return { channel: found.channel, read }
  } finally {
    // A read that fails halfway has still spent what it asked for.
    await recordYoutubeUnits(spent.units, "channel-tracker", database)
  }
}

/**
 * Tally a channel (Part 2). A channel already saved runs again in place, so
 * one channel is one tally; anything else becomes a new tally, unsaved until
 * Save. Answers the tally's id and whether it was a saved one.
 */
export async function startTally(
  ownerId: string,
  input: { text: string; projectId: string | null },
  database: CustomShellDb = db,
  fetchFn: typeof fetch = fetch,
  at: Date = now()
): Promise<{ id: string; existing: boolean }> {
  const lookup = readChannelInput(input.text)
  if (!lookup) throw viralSays(CHANNEL_INPUT_ERROR)
  const projectId = await ownedProjectId(ownerId, input.projectId, database)
  const apiKey = await youtubeKey(database)
  const { channel, read } = await readWholeChannel(lookup, apiKey, at, database, fetchFn)

  const [saved] = await database
    .select({ id: contentChannelTallies.id })
    .from(contentChannelTallies)
    .where(
      and(
        eq(contentChannelTallies.ownerId, ownerId),
        eq(contentChannelTallies.channelId, channel.channelId),
        isNotNull(contentChannelTallies.savedAt)
      )
    )
    .limit(1)
  if (saved) {
    await writeRun(saved.id, channel, read, at, database)
    return { id: saved.id, existing: true }
  }

  // At most one tally waits unsaved: the one before this goes, and so does any left over a day.
  await database
    .delete(contentChannelTallies)
    .where(and(eq(contentChannelTallies.ownerId, ownerId), isNull(contentChannelTallies.savedAt)))
  await database
    .delete(contentChannelTallies)
    .where(and(isNull(contentChannelTallies.savedAt), lt(contentChannelTallies.createdAt, new Date(at.getTime() - UNSAVED_KEEP_MS))))

  const id = uuid()
  await database.insert(contentChannelTallies).values({
    id,
    ownerId,
    projectId,
    channelId: channel.channelId,
    title: channel.title,
    watchedOutOf100: DEFAULT_WATCHED_OUT_OF_100,
    lastRunAt: at,
    createdAt: at,
    updatedAt: at,
  })
  await writeRun(id, channel, read, at, database)
  return { id, existing: false }
}

/** Save: the tally joins the saved list and the weekly run. */
export async function saveTally(ownerId: string, id: string, database: CustomShellDb = db) {
  const row = await ownedTally(ownerId, id, database)
  if (row.savedAt) return
  await database.update(contentChannelTallies).set({ savedAt: now(), updatedAt: now() }).where(eq(contentChannelTallies.id, id))
}

/** The money boxes (Part 13), each checked: a CPM is 0 to 1,000 dollars or none, the share watched 1 to 100. */
export async function setTallyMoney(ownerId: string, id: string, money: TallyMoneyInput, database: CustomShellDb = db) {
  await ownedTally(ownerId, id, database)
  const cpm = (value: number | null) => {
    if (value === null) return null
    if (!Number.isFinite(value) || value < 0 || value > CPM_MAX) throw viralSays(`A CPM is dollars per 1,000 views, from 0 to ${CPM_MAX.toLocaleString("en-US")}.`)
    return Math.round(value * 10_000) / 10_000
  }
  const watched = Math.round(money.watchedOutOf100)
  if (!Number.isFinite(watched) || watched < 1 || watched > 100) throw viralSays("Watched out of 100 is a number from 1 to 100.")
  await database
    .update(contentChannelTallies)
    .set({ longCpm: cpm(money.longCpm), shortsCpm: cpm(money.shortsCpm), watchedOutOf100: watched, updatedAt: now() })
    .where(eq(contentChannelTallies.id, id))
}

/** Files the tally under one of the person's projects, or none (Part 25). */
export async function setTallyProject(ownerId: string, id: string, projectId: string | null, database: CustomShellDb = db) {
  await ownedTally(ownerId, id, database)
  const owned = await ownedProjectId(ownerId, projectId, database)
  await database.update(contentChannelTallies).set({ projectId: owned, updatedAt: now() }).where(eq(contentChannelTallies.id, id))
}

/** Run again (Part 17): reads the channel afresh and keeps the run beside every one before it. */
export async function runTallyAgain(
  ownerId: string,
  id: string,
  database: CustomShellDb = db,
  fetchFn: typeof fetch = fetch,
  at: Date = now()
) {
  const row = await ownedTally(ownerId, id, database)
  if (row.isSample) throw viralSays("This is a sample, so it never runs again. Tally a real channel with Tally a channel.")
  const apiKey = await youtubeKey(database)
  const { channel, read } = await readWholeChannel({ channelId: row.channelId }, apiKey, at, database, fetchFn)
  await writeRun(id, channel, read, at, database)
}

/** Deletes the person's own tallies among the ids, with their runs and videos. Answers how many went. */
export async function deleteTallies(ownerId: string, ids: string[], database: CustomShellDb = db): Promise<number> {
  if (!ids.length) return 0
  const gone = await database
    .delete(contentChannelTallies)
    .where(and(eq(contentChannelTallies.ownerId, ownerId), inArray(contentChannelTallies.id, ids)))
    .returning({ id: contentChannelTallies.id })
  return gone.length
}

async function projectNames(ownerId: string, database: CustomShellDb) {
  const rows = await database.select({ id: promoProjects.id, name: promoProjects.name }).from(promoProjects).where(eq(promoProjects.userId, ownerId))
  return new Map(rows.map((row) => [row.id, row.name]))
}

/**
 * Each saved tally's channel, for Found videos' Channel column (Part 32): a
 * channel's name opens its tally when there is one. The sample's made-up
 * channel matches no found video, so it is left out.
 */
export async function listTalliedChannels(ownerId: string, database: CustomShellDb = db): Promise<{ id: string; channelId: string }[]> {
  return database
    .select({ id: contentChannelTallies.id, channelId: contentChannelTallies.channelId })
    .from(contentChannelTallies)
    .where(and(eq(contentChannelTallies.ownerId, ownerId), isNotNull(contentChannelTallies.savedAt), eq(contentChannelTallies.isSample, false)))
}

/**
 * The saved list (Part 3), newest run first. The sample is made the first
 * time the person's list is read, and never again once deleted.
 */
export async function listTallies(ownerId: string, database: CustomShellDb = db): Promise<TallyListRow[]> {
  await ensureSampleTally(ownerId, database)
  const rows = await database
    .select()
    .from(contentChannelTallies)
    .where(and(eq(contentChannelTallies.ownerId, ownerId), isNotNull(contentChannelTallies.savedAt)))
    .orderBy(sql`${contentChannelTallies.lastRunAt} desc nulls last`)
  if (!rows.length) return []
  const ids = rows.map((row) => row.id)
  // Each side's counts are added up by the database. Only a tally with a CPM needs its videos one by one, for the money.
  const priced = rows.filter((row) => row.longCpm !== null || row.shortsCpm !== null).map((row) => row.id)
  const [sums, videos, runCounts, names] = await Promise.all([
    database
      .select({
        tallyId: contentChannelTallyVideos.tallyId,
        kind: contentChannelTallyVideos.kind,
        videos: sql<number>`count(*)::int`,
        views: sql<number>`coalesce(sum(${contentChannelTallyVideos.views}), 0)::float8`,
      })
      .from(contentChannelTallyVideos)
      .where(inArray(contentChannelTallyVideos.tallyId, ids))
      .groupBy(contentChannelTallyVideos.tallyId, contentChannelTallyVideos.kind),
    priced.length
      ? database
          .select({
            tallyId: contentChannelTallyVideos.tallyId,
            id: contentChannelTallyVideos.videoId,
            kind: contentChannelTallyVideos.kind,
            views: contentChannelTallyVideos.views,
            durationSeconds: contentChannelTallyVideos.durationSeconds,
            postedAt: contentChannelTallyVideos.postedAt,
          })
          .from(contentChannelTallyVideos)
          .where(inArray(contentChannelTallyVideos.tallyId, priced))
      : Promise.resolve([]),
    database
      .select({ tallyId: contentChannelTallyRuns.tallyId, runs: sql<number>`count(*)::int` })
      .from(contentChannelTallyRuns)
      .where(inArray(contentChannelTallyRuns.tallyId, ids))
      .groupBy(contentChannelTallyRuns.tallyId),
    projectNames(ownerId, database),
  ])
  const totalsByTally = new Map<string, KindTotals>()
  for (const sum of sums) {
    const totals = totalsByTally.get(sum.tallyId) ?? kindTotals([])
    totals[sum.kind] = { videos: sum.videos, views: sum.views }
    totalsByTally.set(sum.tallyId, totals)
  }
  const byTally = new Map<string, { id: string; kind: VideoKind; views: number; durationSeconds: number; postedAt: string }[]>()
  for (const video of videos) {
    const list = byTally.get(video.tallyId) ?? []
    list.push({ id: video.id, kind: video.kind, views: video.views, durationSeconds: video.durationSeconds, postedAt: video.postedAt.toISOString() })
    byTally.set(video.tallyId, list)
  }
  const runs = new Map(runCounts.map((row) => [row.tallyId, row.runs]))
  return rows.map((row) => {
    const own = byTally.get(row.id) ?? []
    const money = moneyOf(row)
    return {
      id: row.id,
      title: row.title,
      handle: row.handle,
      avatarUrl: row.avatarUrl,
      subscribers: row.subscribers,
      projectId: row.projectId,
      projectName: row.projectId ? (names.get(row.projectId) ?? null) : null,
      isSample: row.isSample,
      lastRunAt: row.lastRunAt?.toISOString() ?? null,
      totals: totalsByTally.get(row.id) ?? kindTotals([]),
      money,
      dollars: moneyTotals(own, moneyByVideo(own, money), money),
      runs: runs.get(row.id) ?? 0,
    }
  })
}

/** One tally opened, saved or not: the channel, every video and every run. */
export async function loadTally(ownerId: string, id: string, database: CustomShellDb = db): Promise<TallyView> {
  const row = await ownedTally(ownerId, id, database)
  const [videos, runs, names] = await Promise.all([
    database.select().from(contentChannelTallyVideos).where(eq(contentChannelTallyVideos.tallyId, id)),
    database.select().from(contentChannelTallyRuns).where(eq(contentChannelTallyRuns.tallyId, id)).orderBy(asc(contentChannelTallyRuns.ranAt)),
    projectNames(ownerId, database),
  ])
  return {
    id: row.id,
    channelId: row.channelId,
    title: row.title,
    handle: row.handle,
    avatarUrl: row.avatarUrl,
    subscribers: row.subscribers,
    channelVideos: row.channelVideos,
    projectId: row.projectId,
    projectName: row.projectId ? (names.get(row.projectId) ?? null) : null,
    isSample: row.isSample,
    saved: row.savedAt !== null,
    lastRunAt: row.lastRunAt?.toISOString() ?? null,
    money: moneyOf(row),
    videos: videos.map((video) => ({
      id: video.videoId,
      title: video.title,
      thumbnailUrl: video.thumbnailUrl,
      kind: video.kind,
      durationSeconds: video.durationSeconds,
      views: video.views,
      likes: video.likes,
      comments: video.comments,
      postedAt: video.postedAt.toISOString(),
    })),
    runs: runs.map((run) => ({
      id: run.id,
      ranAt: run.ranAt.toISOString(),
      subscribers: run.subscribers,
      totals: run.totals,
      counted: run.counted,
      capped: run.capped,
      split: run.split,
      units: run.units,
    })),
  }
}

/** Not being read now, or its read stalled half an hour ago. */
function notRunning(at: Date) {
  return or(isNull(contentChannelTallies.runningSince), lt(contentChannelTallies.runningSince, new Date(at.getTime() - RUN_STALE_MS)))
}

/**
 * Re-run every week (Part 18; Tyler: "Every saved tally"). Each tick takes
 * the saved tallies whose last run is a week old, longest waiting first, and
 * reads them again. A tally whose read would dip into the 1,000 units kept
 * for searches somebody presses waits for another day, as Research's daily
 * checks do. Runs only with `VIRAL_WATCH_ENABLED=1`, like every background
 * YouTube read in the app.
 */
export async function weeklyTallyTick(at: Date = now(), database: CustomShellDb = db, fetchFn: typeof fetch = fetch): Promise<void> {
  if (!backgroundReadsEnabled()) return
  const apiKey = await getYoutubeApiKey(database).catch(() => null)
  if (!apiKey) return
  const due = await database
    .select()
    .from(contentChannelTallies)
    .where(
      and(
        isNotNull(contentChannelTallies.savedAt),
        eq(contentChannelTallies.isSample, false),
        // Never read yet, or read a week ago.
        or(isNull(contentChannelTallies.lastRunAt), lt(contentChannelTallies.lastRunAt, new Date(at.getTime() - WEEKLY_MS))),
        notRunning(at)
      )
    )
    .orderBy(sql`${contentChannelTallies.lastRunAt} asc nulls first`)
    .limit(TALLIES_PER_TICK)
  for (const tally of due) {
    const left = await youtubeUnitsLeftToday(at, database)
    if (left - unitsToRead(tally.channelVideos) - 1 < MANUAL_UNITS_RESERVE) return
    // Claimed first, so two overlapping ticks read a channel once.
    const [claimed] = await database
      .update(contentChannelTallies)
      .set({ runningSince: at })
      .where(
        and(
          eq(contentChannelTallies.id, tally.id),
          tally.lastRunAt ? eq(contentChannelTallies.lastRunAt, tally.lastRunAt) : isNull(contentChannelTallies.lastRunAt),
          notRunning(at)
        )
      )
      .returning({ id: contentChannelTallies.id })
    if (!claimed) continue
    try {
      const { channel, read } = await readWholeChannel({ channelId: tally.channelId }, apiKey, at, database, fetchFn, MANUAL_UNITS_RESERVE)
      await writeRun(tally.id, channel, read, at, database)
    } catch (error) {
      // Left claimed, so a channel that keeps failing is tried again half an hour later, not every tick.
      console.error("A tally's weekly run failed", tally.id, error)
    }
  }
}
