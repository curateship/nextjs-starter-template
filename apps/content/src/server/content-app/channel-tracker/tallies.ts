import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lt, ne, or, sql, type SQL } from "drizzle-orm"

import { readChannelInput, CHANNEL_INPUT_ERROR, type ChannelLookup } from "@/lib/content-app/channel-tracker/channel-input"
import { effortList, effortFacts, effortMeasures, NO_EFFORT_FACTS, type EffortFacts, type EffortList } from "@/lib/content-app/channel-tracker/effort"
import {
  DEFAULT_WATCHED_OUT_OF_100,
  CPM_MAX,
  EXACT_NEWEST,
  kindTotals,
  monetizedSides,
  moneyByVideo,
  moneyTotals,
  type KindTotals,
  type TallyMoneySettings,
  type TallyReadBy,
  type TallyVideo,
  type TallyVideoDetail,
  type VideoKind,
} from "@/lib/content-app/channel-tracker/tally"
import { keptNotes } from "@/lib/viral/notes"
import { MANUAL_UNITS_RESERVE, VIRAL_SAYS, viralSays, YOUTUBE_QUOTA_MESSAGE } from "@/lib/viral/viral"
import { countingMonths, planMonths, settledVideos } from "@/server/content-app/channel-tracker/month-finder"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { findChannel, readChannelVideos, unitsToRead, type ChannelFound, type ChannelRead } from "@/server/content-app/channel-tracker/read-channel"
import {
  countSubtitleLines,
  KEYLESS_BLOCKED_MESSAGE,
  KeylessReadError,
  readChannelKeyless,
  readVideoKeyless,
  type QuickRead,
  type YtDlp,
} from "@/server/content-app/channel-tracker/read-channel-keyless"
import { readJoinButton } from "@/server/content-app/channel-tracker/channel-page"
import { ringNewVideoOutliers } from "@/server/content-app/channel-tracker/outlier-bell"
import { ensureSampleTally } from "@/server/content-app/channel-tracker/sample"
import type { ProjectMedian } from "@/lib/content-app/channel-tracker/project-sums"
import {
  contentChannelTallies,
  contentChannelTallyPins,
  contentChannelTallyRuns,
  contentChannelTallyVideos,
  type ContentChannelTallyRow,
} from "@/server/content-app/schema"
import { promoProjects } from "@/server/social/schema"
import { backgroundReadsEnabled } from "@/server/viral/watch-switch"
import { getYoutubeApiKey } from "@/server/viral/settings"
import { runYtDlp } from "@/server/viral/download"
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
 *
 * A tally reads with the YouTube key when one is saved and today's units
 * cover it, and without one otherwise (Tyler, 29 Nov 2026: "Key if saved,
 * else scrape"). A read without a key waits for the worker, which has yt-dlp
 * (`read-channel-keyless.ts`): `readWantedAt` is set until it is done.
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
  /** A read without a key is waiting for the worker, or under way. */
  reading: boolean
  totals: KindTotals
  money: TallyMoneySettings
  /** Dollars on each side; null on a side with no CPM. */
  dollars: Record<VideoKind, number | null>
  /** Whether any video on each side is past YouTube's bar; a side with none reads "Not monetized". */
  monetized: Record<VideoKind, boolean>
  runs: number
  /** The sums its Effort is worked out from, over its long videos (`effort.ts`). */
  effort: EffortFacts
  /** Pinned to the top of the list. */
  pinned: boolean
  /** The notes typed about the channel; null while a pasted channel is not known yet (`notesOf`). */
  notes: string | null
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
  readBy: TallyReadBy
  /** The sums its Effort is worked out from, as the run left them; null for runs from before Effort. */
  effort: EffortFacts | null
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
  /** A read without a key is waiting for the worker, or under way. */
  reading: boolean
  /** How far the read without a key under way has got, out of 100; 0 while it waits for the worker. */
  readProgress: number
  /** Months, "2021-03", whose videos are still being found without a key; the Months tab says "Counting" for them. */
  countingMonths: string[]
  /** Why the last read without a key failed, in plain words; null when it did not. */
  readError: string | null
  /** The newest videos being read one by one after a read without a key; null after a read with the key. */
  exact: { done: number; target: number; stopped: boolean } | null
  /** The saved tally this pasted channel turned out to be: the screen moves there. */
  movedTo: string | null
  /** Whether the channel's page showed a Join button at the last read; null until one could read it. */
  joinButton: boolean | null
  /** Every saved channel's measure on each Effort check, which a check is ranked on (`effortList`); null while no channel's is known. */
  effortList: EffortList | null
  /** The videos pinned to the top of the list. One the newest run missed is here too, and comes back with the video. */
  pinnedVideos: string[]
  /** The notes typed about the channel; null while a pasted channel is not known yet (`notesOf`). */
  notes: string | null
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

/** A read is waiting for the worker or under way: one without a key, or its new videos with the rest of its project's. */
function isReading(row: Pick<ContentChannelTallyRow, "readWantedAt" | "newVideosWantedAt">) {
  return row.readWantedAt !== null || row.newVideosWantedAt !== null
}

function moneyOf(row: ContentChannelTallyRow): TallyMoneySettings {
  return { longCpm: row.longCpm, shortsCpm: row.shortsCpm, watchedOutOf100: row.watchedOutOf100 }
}

/**
 * The channel's notes, or null while a pasted one is still to be found: it
 * can turn out to be a channel already saved, and the screen then moves to
 * that one (`movedToId`), leaving anything typed here behind.
 */
function notesOf(row: ContentChannelTallyRow): string | null {
  return row.channelId ? row.notes : null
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
export async function ownedProjectId(ownerId: string, projectId: string | null, database: CustomShellDb) {
  if (!projectId) return null
  const [project] = await database
    .select({ id: promoProjects.id })
    .from(promoProjects)
    .where(and(eq(promoProjects.id, projectId), eq(promoProjects.userId, ownerId)))
    .limit(1)
  if (!project) throw viralSays("That project is gone. Pick another, or file the tally under none.")
  return project.id
}

/**
 * Today's units, or YouTube itself, would not cover a read with the key, so
 * the tally reads without one (Part 41). Carries the channel when it was
 * already found.
 */
class UnitsShort extends Error {
  readonly channel: ChannelFound | null
  constructor(channel: ChannelFound | null = null) {
    super(YOUTUBE_QUOTA_MESSAGE)
    this.channel = channel
  }
}

/** Refuses a read today's units would not cover, before anything is spent. */
async function requireUnits(needed: number, at: Date, database: CustomShellDb, channel: ChannelFound | null = null) {
  const left = await youtubeUnitsLeftToday(at, database)
  if (needed > left) throw new UnitsShort(channel)
}

/** YouTube's own "today's allowance is used up", which `callYoutube` names. */
function isQuotaError(error: unknown) {
  return error instanceof Error && error.message === "YOUTUBE_QUOTA"
}

type VideoRow = typeof contentChannelTallyVideos.$inferInsert
/** A video as an earlier run left it on the tally. */
type KnownVideo = typeof contentChannelTallyVideos.$inferSelect

/** Every video the tally has now, which a run builds on. */
async function knownVideos(tallyId: string, database: CustomShellDb): Promise<KnownVideo[]> {
  return database.select().from(contentChannelTallyVideos).where(eq(contentChannelTallyVideos.tallyId, tallyId))
}

/**
 * The videos a run that read only the newest (Get new videos) did not reach,
 * kept as the last run left them: on a side whose list was not read to its
 * end, a known video not read this time is older than the ones read, not
 * gone. Each sits one place further down its tab for every new video above
 * it, so the month finder's places still line up. On a side read to its end,
 * a video not read has left YouTube and is not kept.
 */
export function carryKnown(rows: VideoRow[], known: readonly KnownVideo[], wholeSide: (kind: VideoKind) => boolean): VideoRow[] {
  const read = new Set(rows.map((row) => row.videoId))
  const was = new Set(known.map((row) => row.videoId))
  const added: Partial<Record<VideoKind, number>> = {}
  for (const row of rows) if (!was.has(row.videoId)) added[row.kind] = (added[row.kind] ?? 0) + 1
  const carried = known
    .filter((row) => !read.has(row.videoId) && !wholeSide(row.kind))
    .map((row): VideoRow => ({ ...row, tabPlace: row.tabPlace === null ? null : row.tabPlace + (added[row.kind] ?? 0) }))
  return [...rows, ...carried]
}

/** Whether the tally's newest run counted only the newest `TALLY_VIDEO_CAP`, which a run that read only the newest keeps saying. */
async function lastRunCapped(tallyId: string, database: CustomShellDb): Promise<boolean> {
  const [last] = await database
    .select({ capped: contentChannelTallyRuns.capped })
    .from(contentChannelTallyRuns)
    .where(eq(contentChannelTallyRuns.tallyId, tallyId))
    .orderBy(desc(contentChannelTallyRuns.ranAt))
    .limit(1)
  return last?.capped ?? false
}

/** What a run counted, beside the videos it read. */
type RunFacts = { capped: boolean; split: "lists" | "length"; units: number; readBy: TallyReadBy }

/**
 * Writes one run: its totals, the videos it read in place of the last run's,
 * and the channel as it is now. Any read without a key still waiting ends.
 */
async function writeRunRows(
  tallyId: string,
  channel: ChannelFound,
  facts: RunFacts,
  rows: VideoRow[],
  at: Date,
  database: CustomShellDb,
  extra: Partial<typeof contentChannelTallies.$inferInsert> = {}
) {
  // The videos as the last run left them, so the bell can tell which outliers are new (Features task Part 1).
  const before = (
    await database
      .select({ id: contentChannelTallyVideos.videoId, kind: contentChannelTallyVideos.kind, views: contentChannelTallyVideos.views, title: contentChannelTallyVideos.title, postedAt: contentChannelTallyVideos.postedAt })
      .from(contentChannelTallyVideos)
      .where(eq(contentChannelTallyVideos.tallyId, tallyId))
  ).map((video) => ({ ...video, postedAt: video.postedAt.toISOString() }))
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
        readWantedAt: null,
        readNewOnly: false,
        newVideosWantedAt: null,
        readProgress: 0,
        readInput: null,
        readError: null,
        readErrorAt: null,
        exactTarget: 0,
        updatedAt: at,
        ...extra,
      })
      .where(eq(contentChannelTallies.id, tallyId))
    await tx.insert(contentChannelTallyRuns).values({
      id: uuid(),
      tallyId,
      ranAt: at,
      subscribers: channel.subscribers,
      totals: kindTotals(rows.map((row) => ({ kind: row.kind, views: row.views }))),
      counted: rows.length,
      capped: facts.capped,
      split: facts.split,
      units: facts.units,
      readBy: facts.readBy,
      effort: rowsEffort(rows),
    })
    await tx.delete(contentChannelTallyVideos).where(eq(contentChannelTallyVideos.tallyId, tallyId))
    for (let start = 0; start < rows.length; start += 500) {
      await tx.insert(contentChannelTallyVideos).values(rows.slice(start, start + 500).map((row) => ({ ...row, tallyId })))
    }
  })
  // The run is written whatever the bell does.
  await ringNewVideoOutliers(
    tallyId,
    before,
    rows.map((row) => ({ id: row.videoId, kind: row.kind, views: row.views, title: row.title, postedAt: row.postedAt.toISOString() })),
    at,
    database
  ).catch((error: unknown) => console.error("A tally's outlier bell failed", tallyId, error))
}

/** A run's Effort sums, from the videos it holds. */
function rowsEffort(rows: readonly VideoRow[]): EffortFacts {
  return effortFacts(
    rows.map((row) => ({
      kind: row.kind,
      durationSeconds: row.durationSeconds,
      subtitleLines: row.subtitleLines ?? null,
      subtitleLanguages: row.subtitleLanguages ?? null,
      timestamps: row.timestamps ?? null,
    }))
  )
}

/**
 * A video's effort facts after a read with the key (`effortOfItem`): its
 * timestamps are new, and so is "no subtitles". When the channel has
 * subtitles on it, the lines and languages an earlier full read counted stay
 * (with when they were read); with none counted yet they wait for one.
 */
export function keyedEffort(
  read: Pick<TallyVideo, "subtitleLines" | "subtitleLanguages" | "timestamps">,
  was: Pick<KnownVideo, "subtitleLines" | "subtitleLanguages" | "timestamps" | "effortReadAt"> | undefined
): Pick<VideoRow, "subtitleLines" | "subtitleLanguages" | "timestamps" | "effortReadAt"> {
  const kept = read.subtitleLines === null && was !== undefined && was.subtitleLines !== null && (was.subtitleLanguages ?? 0) > 0
  return {
    timestamps: read.timestamps ?? was?.timestamps ?? null,
    subtitleLines: kept ? was.subtitleLines : read.subtitleLines,
    subtitleLanguages: kept ? was.subtitleLanguages : read.subtitleLanguages,
    effortReadAt: kept ? was.effortReadAt : null,
  }
}

/** The channel's Join button for a run's write, left out when the page could not be read so the last answer stays. */
async function joinButtonOf(channelId: string, fetchFn: typeof fetch): Promise<Partial<typeof contentChannelTallies.$inferInsert>> {
  const joinButton = await readJoinButton(channelId, fetchFn)
  return joinButton === null ? {} : { joinButton }
}

/**
 * A run read with the key: everything about every video read is exact. A run
 * that read only the newest (`read.whole` false) keeps the older videos from
 * `known`, and each video read keeps the side the tally already had it on.
 */
async function writeRun(
  tallyId: string,
  channel: ChannelFound,
  read: ChannelRead,
  at: Date,
  database: CustomShellDb,
  fetchFn: typeof fetch,
  known: readonly KnownVideo[] = []
) {
  const sideOf = new Map(known.map((row) => [row.videoId, row.kind]))
  // Refresh everything reads no known videos for their sides, but their effort facts still carry over.
  const stored = new Map((known.length ? known : await knownVideos(tallyId, database)).map((row) => [row.videoId, row]))
  const listed: VideoRow[] = read.videos.map((video) => ({
    tallyId,
    videoId: video.id,
    title: video.title,
    thumbnailUrl: video.thumbnailUrl,
    kind: sideOf.get(video.id) ?? video.kind,
    durationSeconds: video.durationSeconds,
    views: video.views,
    likes: video.likes,
    comments: video.comments,
    postedAt: new Date(video.postedAt),
    detail: "exact",
    ...keyedEffort(video, stored.get(video.id)),
  }))
  const rows = read.whole ? listed : carryKnown(listed, known, () => false)
  const capped = read.capped || (!read.whole && (await lastRunCapped(tallyId, database)))
  const join = await joinButtonOf(channel.channelId, fetchFn)
  await writeRunRows(tallyId, channel, { capped, split: read.split, units: read.units, readBy: "key" }, rows, at, database, join)
}

/**
 * The rows of a read without a key (Part 40). A video an earlier run knew
 * exactly keeps its date, length, likes and comments, since a date never
 * changes; its views are the bigger of then and now, as views never go down
 * and the quick read's are rounded. Of the rest, the newest `EXACT_NEWEST`
 * wait to be read in full and the older ones stay rough. A read that stopped
 * at the first known video (Get new videos) keeps the older ones as they were
 * (`carryKnown`), and a known Short the tab gave no date keeps its own.
 */
export function quickRows(quick: QuickRead, known: readonly KnownVideo[], at: Date): VideoRow[] {
  const exact = new Map(known.filter((row) => row.detail === "exact").map((row) => [row.videoId, row]))
  // A month found by the month finder stays found; a run only adds the new videos to place.
  const placed = new Map(known.filter((row) => row.detail === "month").map((row) => [row.videoId, row]))
  const stored = new Map(known.map((row) => [row.videoId, row]))
  // Each video's place on its tab, newest first, which the month finder halves (`month-finder.ts`).
  const placeOf = new Map<string, number>()
  const nextPlace: Record<string, number> = {}
  for (const video of quick.videos) {
    placeOf.set(video.id, nextPlace[video.kind] ?? 0)
    nextPlace[video.kind] = (nextPlace[video.kind] ?? 0) + 1
  }
  // A video nothing could date (no Short could be read to date the others) goes with the oldest dated one,
  // never today, where it would fill the newest months and the newest 200.
  const dated = quick.videos.flatMap((video) => (video.postedAt ? [Date.parse(video.postedAt)] : []))
  const undatedAt = dated.length ? new Date(Math.min(...dated)) : at
  // Effort facts a full read found stay with the video, whatever this read knows of it.
  const effortOf = (videoId: string): Pick<VideoRow, "subtitleLines" | "subtitleLanguages" | "timestamps" | "effortReadAt"> => {
    const was = stored.get(videoId)
    return { subtitleLines: was?.subtitleLines ?? null, subtitleLanguages: was?.subtitleLanguages ?? null, timestamps: was?.timestamps ?? null, effortReadAt: was?.effortReadAt ?? null }
  }
  const rows = quick.videos.map((video): VideoRow => {
    if (video.full) {
      // Read in full during the quick read, to date the Shorts around it.
      return {
        tallyId: "",
        videoId: video.id,
        title: video.title,
        thumbnailUrl: `https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`,
        kind: video.kind,
        durationSeconds: video.full.durationSeconds || video.durationSeconds,
        views: video.full.views ?? video.views ?? 0,
        likes: video.full.likes,
        comments: video.full.comments,
        postedAt: video.full.postedAt ? new Date(video.full.postedAt) : undatedAt,
        detail: "exact",
        tabPlace: placeOf.get(video.id) ?? null,
        ...effortOf(video.id),
      }
    }
    const was = exact.get(video.id)
    const found = placed.get(video.id)
    return {
      tallyId: "",
      videoId: video.id,
      title: video.title,
      // The same picture a read with the key keeps, YouTube's medium one.
      thumbnailUrl: `https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`,
      kind: video.kind,
      durationSeconds: video.durationSeconds || was?.durationSeconds || 0,
      views: Math.max(video.views ?? 0, was?.views ?? 0),
      likes: was?.likes ?? null,
      comments: was?.comments ?? null,
      postedAt: was?.postedAt ?? found?.postedAt ?? (video.postedAt ? new Date(video.postedAt) : (stored.get(video.id)?.postedAt ?? undatedAt)),
      detail: was ? "exact" : found ? "month" : "rough",
      tabPlace: placeOf.get(video.id) ?? null,
      ...effortOf(video.id),
    }
  })
  const all = carryKnown(rows, known, (kind) => quick.whole.includes(kind))
  const newest = [...all].sort((a, b) => b.postedAt.getTime() - a.postedAt.getTime()).slice(0, EXACT_NEWEST)
  // One YouTube would not show stays skipped, as the one-by-one read left it.
  for (const row of newest) if (row.detail !== "exact" && row.detail !== "skipped") row.detail = "waiting"
  return all
}

/** A run read without a key, from the quick read; its newest videos are then read one by one. */
async function writeQuickRun(tallyId: string, quick: QuickRead, at: Date, database: CustomShellDb, fetchFn: typeof fetch) {
  const rows = quickRows(quick, await knownVideos(tallyId, database), at)
  const partial = quick.whole.length < 3
  const capped = quick.capped || (partial && (await lastRunCapped(tallyId, database)))
  // The newest set, whose exact numbers count up as its waiting videos are read (some may be known already).
  const exactTarget = Math.min(EXACT_NEWEST, rows.length)
  const join = await joinButtonOf(quick.channel.channelId, fetchFn)
  await writeRunRows(
    tallyId,
    { ...quick.channel, videoCount: rows.length },
    { capped, split: "lists", units: 0, readBy: "scrape" },
    rows,
    at,
    database,
    { exactTarget, ...join }
  )
}

/** Finds and reads a channel, recording every unit spent, the find's even when the read is refused. */
async function readWholeChannel(
  lookup: Parameters<typeof findChannel>[0],
  apiKey: string,
  at: Date,
  database: CustomShellDb,
  fetchFn: typeof fetch,
  reserve = 0,
  known: ReadonlySet<string> = new Set()
): Promise<{ channel: ChannelFound; read: ChannelRead }> {
  await requireUnits(1 + reserve, at, database)
  const found = await findChannel(lookup, apiKey, fetchFn).catch((error: unknown) => {
    throw isQuotaError(error) ? new UnitsShort() : error
  })
  await recordYoutubeUnits(found.units, "channel-tracker", database)
  if (!found.channel) throw viralSays("YouTube has no channel at that link. Check the address and try again.")
  await requireUnits(unitsToRead(found.channel.videoCount) + reserve, at, database, found.channel)
  const spent = { units: 0 }
  try {
    const read = await readChannelVideos(found.channel.channelId, apiKey, fetchFn, spent, known)
    return { channel: found.channel, read }
  } catch (error) {
    throw isQuotaError(error) ? new UnitsShort(found.channel) : error
  } finally {
    // A read that fails halfway has still spent what it asked for.
    await recordYoutubeUnits(spent.units, "channel-tracker", database)
  }
}

/** What a tally waiting for its first read without a key is called, until the worker finds the channel's name. */
function waitingTitle(lookup: ChannelLookup) {
  return "handle" in lookup ? `@${lookup.handle}` : "username" in lookup ? lookup.username : "A YouTube channel"
}

/**
 * Asks the worker to read the tally without a key, unless it already is:
 * every video, or with `newOnly` (Get new videos) only until the first one
 * the tally has.
 */
async function queueKeylessRead(id: string, at: Date, database: CustomShellDb, newOnly: boolean) {
  await database
    .update(contentChannelTallies)
    .set({ readWantedAt: at, readNewOnly: newOnly, newVideosWantedAt: null, readProgress: 0, readError: null, readErrorAt: null, updatedAt: at })
    .where(and(eq(contentChannelTallies.id, id), isNull(contentChannelTallies.readWantedAt)))
}

/** The saved tally of this channel, found by its id, or by its handle while the id is not known yet. */
async function savedTallyOf(ownerId: string, channelId: string | null, lookup: ChannelLookup, database: CustomShellDb) {
  const match = channelId
    ? eq(contentChannelTallies.channelId, channelId)
    : "handle" in lookup
      ? sql`lower(${contentChannelTallies.handle}) = ${lookup.handle.toLowerCase()}`
      : null
  if (!match) return null
  const [saved] = await database
    .select({ id: contentChannelTallies.id })
    .from(contentChannelTallies)
    .where(and(eq(contentChannelTallies.ownerId, ownerId), isNotNull(contentChannelTallies.savedAt), match))
    .limit(1)
  return saved ?? null
}

/**
 * Tally a channel (Part 2). A channel already saved runs again in place, so
 * one channel is one tally; anything else becomes a new tally, unsaved until
 * Save. Answers the tally's id and whether it was a saved one.
 *
 * With the key, the read is done before this answers. Without one, or when
 * today's units run short, the tally is answered at once and the worker
 * reads it (Parts 39 and 41).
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
  const apiKey = await getYoutubeApiKey(database)
  let keyed: { channel: ChannelFound; read: ChannelRead } | null = null
  let found: ChannelFound | null = null
  if (apiKey) {
    try {
      keyed = await readWholeChannel(lookup, apiKey, at, database, fetchFn)
    } catch (error) {
      if (!(error instanceof UnitsShort)) throw error
      found = error.channel
    }
  }
  const channelId = keyed?.channel.channelId ?? found?.channelId ?? ("channelId" in lookup ? lookup.channelId : null)

  const saved = await savedTallyOf(ownerId, channelId, lookup, database)
  if (saved) {
    if (keyed) await writeRun(saved.id, keyed.channel, keyed.read, at, database, fetchFn)
    else await queueKeylessRead(saved.id, at, database, false)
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
  const known = keyed?.channel ?? found
  await database.insert(contentChannelTallies).values({
    id,
    ownerId,
    projectId,
    // Empty while a pasted @handle waits for the worker, which finds the id.
    channelId: channelId ?? "",
    title: known?.title ?? waitingTitle(lookup),
    handle: known?.handle ?? ("handle" in lookup ? lookup.handle : null),
    avatarUrl: known?.avatarUrl ?? null,
    subscribers: known?.subscribers ?? null,
    watchedOutOf100: DEFAULT_WATCHED_OUT_OF_100,
    lastRunAt: keyed ? at : null,
    readWantedAt: keyed ? null : at,
    readInput: keyed || channelId ? null : input.text.trim(),
    createdAt: at,
    updatedAt: at,
  })
  if (keyed) await writeRun(id, keyed.channel, keyed.read, at, database, fetchFn)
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

/**
 * Pins the channel to the top of the list, or with `pinned` false unpins it
 * (Tyler, 19 Dec 2026: "Add Pin function in right click to pin items to the tip").
 */
export async function pinTally(ownerId: string, id: string, pinned: boolean, database: CustomShellDb = db) {
  await ownedTally(ownerId, id, database)
  await database
    .update(contentChannelTallies)
    .set({ pinnedAt: pinned ? now() : null })
    .where(eq(contentChannelTallies.id, id))
}

/** Pins one of the tally's videos to the top of its list, or unpins it. Kept apart from the videos, which a run writes again. */
export async function pinTallyVideo(ownerId: string, id: string, videoId: string, pinned: boolean, database: CustomShellDb = db) {
  await ownedTally(ownerId, id, database)
  if (!pinned) {
    await database.delete(contentChannelTallyPins).where(and(eq(contentChannelTallyPins.tallyId, id), eq(contentChannelTallyPins.videoId, videoId)))
    return
  }
  const [video] = await database
    .select({ id: contentChannelTallyVideos.videoId })
    .from(contentChannelTallyVideos)
    .where(and(eq(contentChannelTallyVideos.tallyId, id), eq(contentChannelTallyVideos.videoId, videoId)))
    .limit(1)
  if (!video) throw viralSays("That video is not in this tally any more.")
  await database.insert(contentChannelTallyPins).values({ tallyId: id, videoId, pinnedAt: now() }).onConflictDoNothing()
}

/** The notes typed about the channel, the editor's document, cleaned as Vault's are. No run writes them. */
export async function setTallyNotes(ownerId: string, id: string, notes: string, database: CustomShellDb = db) {
  await ownedTally(ownerId, id, database)
  await database
    .update(contentChannelTallies)
    .set({ notes: keptNotes(notes) })
    .where(eq(contentChannelTallies.id, id))
}

/**
 * Run again (Part 17): reads the channel and keeps the run beside every one
 * before it. Its two choices (Tyler, 5 Dec 2026: "2 options when pressing
 * rerun. Refresh everything or just get new ones"): `newOnly` reads each list
 * only until the first video the tally has, so the older ones keep their last
 * numbers and no YouTube units or reads go on them; without it every video is
 * read again.
 */
export async function runTallyAgain(
  ownerId: string,
  id: string,
  { newOnly }: { newOnly: boolean },
  database: CustomShellDb = db,
  fetchFn: typeof fetch = fetch,
  at: Date = now()
) {
  const row = await ownedTally(ownerId, id, database)
  if (row.isSample) throw viralSays("This is a sample, so it never runs again. Tally a real channel with Tally a channel.")
  // A read without a key already waiting finishes on its own.
  if (row.readWantedAt) return
  const apiKey = await getYoutubeApiKey(database)
  const lookup = lookupOf(row)
  if (apiKey && lookup) {
    try {
      const known = newOnly ? await knownVideos(id, database) : []
      const { channel, read } = await readWholeChannel(lookup, apiKey, at, database, fetchFn, 0, new Set(known.map((video) => video.videoId)))
      await writeRun(id, channel, read, at, database, fetchFn, known)
      return
    } catch (error) {
      if (!(error instanceof UnitsShort)) throw error
    }
  }
  await queueKeylessRead(id, at, database, newOnly)
}

/** What the channel is read by: its id once known, else what was pasted. */
function lookupOf(row: Pick<ContentChannelTallyRow, "channelId" | "readInput">): ChannelLookup | null {
  if (row.channelId) return { channelId: row.channelId }
  return row.readInput ? readChannelInput(row.readInput) : null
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
  const [sums, videos, runCounts, names, efforts] = await Promise.all([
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
    effortSums(ids, database),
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
    const byVideo = moneyByVideo(own, money)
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
      reading: isReading(row),
      totals: totalsByTally.get(row.id) ?? kindTotals([]),
      money,
      dollars: moneyTotals(own, byVideo, money),
      monetized: monetizedSides(own, byVideo),
      runs: runs.get(row.id) ?? 0,
      effort: efforts.get(row.id) ?? NO_EFFORT_FACTS,
      pinned: row.pinnedAt !== null,
      notes: notesOf(row),
    }
  })
}

/** A video whose effort facts are all known (`effortKnown`), as the database asks it. */
const EFFORT_KNOWN = sql`${contentChannelTallyVideos.durationSeconds} > 0 and ${contentChannelTallyVideos.subtitleLines} is not null and ${contentChannelTallyVideos.subtitleLanguages} is not null and ${contentChannelTallyVideos.timestamps} is not null`

/** Each tally's Effort sums over its long videos (`effortFacts`), added up by the database. */
async function effortSums(ids: readonly string[], database: CustomShellDb): Promise<Map<string, EffortFacts>> {
  if (!ids.length) return new Map()
  const rows = await database
    .select({
      tallyId: contentChannelTallyVideos.tallyId,
      long: sql<number>`count(*)::int`,
      known: sql<number>`count(*) filter (where ${EFFORT_KNOWN})::int`,
      seconds: sql<number>`coalesce(sum(${contentChannelTallyVideos.durationSeconds}) filter (where ${EFFORT_KNOWN}), 0)::float8`,
      lines: sql<number>`coalesce(sum(${contentChannelTallyVideos.subtitleLines}) filter (where ${EFFORT_KNOWN}), 0)::float8`,
      timestamps: sql<number>`coalesce(sum(${contentChannelTallyVideos.timestamps}) filter (where ${EFFORT_KNOWN}), 0)::float8`,
      languages: sql<number>`coalesce(sum(${contentChannelTallyVideos.subtitleLanguages}) filter (where ${EFFORT_KNOWN}), 0)::float8`,
    })
    .from(contentChannelTallyVideos)
    .where(and(inArray(contentChannelTallyVideos.tallyId, [...ids]), eq(contentChannelTallyVideos.kind, "long")))
    .groupBy(contentChannelTallyVideos.tallyId)
  return new Map(rows.map(({ tallyId, ...facts }) => [tallyId, facts]))
}

/**
 * Every saved channel's measure on each Effort check (`effortList`), the sample left
 * out: what a tally opened and every run measure against, so they agree with
 * the list.
 */
async function savedEffortList(ownerId: string, database: CustomShellDb = db): Promise<EffortList | null> {
  const saved = await database
    .select({ id: contentChannelTallies.id })
    .from(contentChannelTallies)
    .where(and(eq(contentChannelTallies.ownerId, ownerId), isNotNull(contentChannelTallies.savedAt), eq(contentChannelTallies.isSample, false)))
  const sums = await effortSums(
    saved.map((row) => row.id),
    database
  )
  return effortList([...sums.values()].map(effortMeasures))
}

/**
 * Each project's median views a video on the Projects table (Tyler, 2 Dec
 * 2026, picking "Median views a video"): the middle of every video's views
 * over the project's saved channels, all sides, so one viral video does not
 * lift it as it lifts Avg views. The sample's made-up numbers are left out.
 * A null project is the tallies filed under none; a project with no video
 * read has no row. One read for every project.
 */
export async function projectMedianViews(ownerId: string, database: CustomShellDb = db): Promise<ProjectMedian[]> {
  return database
    .select({
      projectId: contentChannelTallies.projectId,
      median: sql<number>`percentile_cont(0.5) within group (order by ${contentChannelTallyVideos.views})::float8`,
    })
    .from(contentChannelTallyVideos)
    .innerJoin(contentChannelTallies, eq(contentChannelTallies.id, contentChannelTallyVideos.tallyId))
    .where(and(eq(contentChannelTallies.ownerId, ownerId), isNotNull(contentChannelTallies.savedAt), eq(contentChannelTallies.isSample, false)))
    .groupBy(contentChannelTallies.projectId)
}

/** One tally opened, saved or not: the channel, every video and every run. */
export async function loadTally(ownerId: string, id: string, database: CustomShellDb = db): Promise<TallyView> {
  const row = await ownedTally(ownerId, id, database)
  const [videos, runs, names, list, pins] = await Promise.all([
    database.select().from(contentChannelTallyVideos).where(eq(contentChannelTallyVideos.tallyId, id)),
    database.select().from(contentChannelTallyRuns).where(eq(contentChannelTallyRuns.tallyId, id)).orderBy(asc(contentChannelTallyRuns.ranAt)),
    projectNames(ownerId, database),
    savedEffortList(ownerId, database),
    database.select({ videoId: contentChannelTallyPins.videoId }).from(contentChannelTallyPins).where(eq(contentChannelTallyPins.tallyId, id)),
  ])
  const settled = new Set<string>()
  const counting = new Set<string>()
  for (const kind of ["long", "short", "stream"] as const) {
    const side = videos.filter((video) => video.kind === kind && video.tabPlace !== null).sort((a, b) => (a.tabPlace ?? 0) - (b.tabPlace ?? 0))
    for (const videoId of settledVideos(side)) settled.add(videoId)
    for (const month of countingMonths(side, now())) counting.add(month)
  }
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
    // Only months the finder has finished count (`settledVideos`); a read with the key has no places, and every month is known.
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
      roughDate: video.detail !== "exact",
      monthKnown: video.tabPlace === null ? video.detail === "exact" || video.detail === "month" : settled.has(video.videoId),
      subtitleLines: video.subtitleLines,
      subtitleLanguages: video.subtitleLanguages,
      timestamps: video.timestamps,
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
      readBy: run.readBy,
      effort: run.effort,
    })),
    reading: isReading(row),
    readProgress: row.readWantedAt ? row.readProgress : 0,
    countingMonths: [...counting].sort().reverse(),
    readError: row.readError,
    exact: exactProgress(row, videos, runs[runs.length - 1]?.readBy ?? null),
    movedTo: row.movedToId,
    joinButton: row.joinButton,
    effortList: list,
    pinnedVideos: pins.map((pin) => pin.videoId),
    notes: notesOf(row),
  }
}

/**
 * How far the newest videos' one-by-one read has got (Part 40). It stopped
 * when YouTube refused it after the newest run, and starts again with the
 * next run.
 */
function exactProgress(
  row: ContentChannelTallyRow,
  videos: readonly { detail: TallyVideoDetail }[],
  readBy: TallyReadBy | null
): TallyView["exact"] {
  if (readBy !== "scrape" || row.exactTarget <= 0) return null
  const waiting = videos.filter((video) => video.detail === "waiting").length
  return { done: Math.max(0, row.exactTarget - waiting), target: row.exactTarget, stopped: waiting > 0 && readStoppedSinceRun(row) }
}

/** A read failed since the newest run, which holds the one-by-one read until the next run. */
function readStoppedSinceRun(row: Pick<ContentChannelTallyRow, "readErrorAt" | "lastRunAt">) {
  return row.readErrorAt !== null && (row.lastRunAt === null || row.readErrorAt >= row.lastRunAt)
}

/** Not being read now, or its read stalled half an hour ago. */
function notRunning(at: Date) {
  return or(isNull(contentChannelTallies.runningSince), lt(contentChannelTallies.runningSince, new Date(at.getTime() - RUN_STALE_MS)))
}

/**
 * Re-run every week (Part 18; Tyler: "Every saved tally"). Each tick takes
 * the saved tallies whose last run is a week old, longest waiting first, and
 * gets their new videos, as Run again's Get new videos does (Tyler, 5 Dec
 * 2026: "use get new videos"): each list is read only until the first video
 * the tally has, so the older ones keep their last numbers and cost nothing.
 * A tally never read yet has nothing to stop at, so it is read whole. With the key, a read that would dip into the 1,000 units
 * kept for searches somebody presses reads without the key instead, as does
 * every tally when no key is saved (Part 41). A tally whose read without a
 * key was refused waits a week from the refusal (Part 42). Runs only with
 * `VIRAL_WATCH_ENABLED=1`, like every background YouTube read in the app.
 */
export async function weeklyTallyTick(at: Date = now(), database: CustomShellDb = db, fetchFn: typeof fetch = fetch): Promise<void> {
  if (!backgroundReadsEnabled()) return
  const apiKey = await getYoutubeApiKey(database).catch(() => null)
  const weekAgo = new Date(at.getTime() - WEEKLY_MS)
  const due = await database
    .select()
    .from(contentChannelTallies)
    .where(
      and(
        isNotNull(contentChannelTallies.savedAt),
        eq(contentChannelTallies.isSample, false),
        // Never read yet, or read a week ago.
        or(isNull(contentChannelTallies.lastRunAt), lt(contentChannelTallies.lastRunAt, weekAgo)),
        isNull(contentChannelTallies.readWantedAt),
        or(isNull(contentChannelTallies.readErrorAt), lt(contentChannelTallies.readErrorAt, weekAgo)),
        notRunning(at)
      )
    )
    .orderBy(sql`${contentChannelTallies.lastRunAt} asc nulls first`)
    .limit(TALLIES_PER_TICK)
  for (const tally of due) {
    try {
      await getNewVideosOf(tally, tally.lastRunAt ? eq(contentChannelTallies.lastRunAt, tally.lastRunAt) : isNull(contentChannelTallies.lastRunAt), apiKey, at, database, fetchFn)
    } catch (error) {
      // Left claimed, so a channel that keeps failing is tried again half an hour later, not every tick.
      console.error("A tally's weekly run failed", tally.id, error)
    }
  }
}

/**
 * One tally's new videos, read in the background: with the key when the units
 * cover it and leave the 1,000 kept for searches somebody presses, else
 * handed to the read without one. `still` is what must still hold as the
 * tally is claimed, so two overlapping ticks read a channel once. Answers
 * whether it read with the key; a read that throws leaves the tally claimed.
 */
async function getNewVideosOf(
  tally: ContentChannelTallyRow,
  still: SQL | undefined,
  apiKey: string | null,
  at: Date,
  database: CustomShellDb,
  fetchFn: typeof fetch
): Promise<boolean> {
  const lookup = lookupOf(tally)
  const left = apiKey && lookup ? await youtubeUnitsLeftToday(at, database) : 0
  if (!apiKey || !lookup || left - unitsToRead(tally.channelVideos) - 1 < MANUAL_UNITS_RESERVE) {
    await queueKeylessRead(tally.id, at, database, true)
    return false
  }
  const [claimed] = await database
    .update(contentChannelTallies)
    .set({ runningSince: at })
    .where(and(eq(contentChannelTallies.id, tally.id), still, notRunning(at)))
    .returning({ id: contentChannelTallies.id })
  if (!claimed) return false
  try {
    const known = await knownVideos(tally.id, database)
    const { channel, read } = await readWholeChannel(lookup, apiKey, at, database, fetchFn, MANUAL_UNITS_RESERVE, new Set(known.map((video) => video.videoId)))
    await writeRun(tally.id, channel, read, at, database, fetchFn, known)
  } catch (error) {
    if (!(error instanceof UnitsShort)) throw error
    await database.update(contentChannelTallies).set({ runningSince: null }).where(eq(contentChannelTallies.id, tally.id))
    await queueKeylessRead(tally.id, at, database, true)
  }
  return true
}

/** A refusal already worded for the screen, or YouTube's own reason; anything else in plain words. */
function newVideosErrorText(error: unknown): string {
  const message = error instanceof Error ? error.message : ""
  if (message.startsWith(VIRAL_SAYS)) return message.slice(VIRAL_SAYS.length)
  if (message.startsWith("YouTube said:")) return message
  return "This channel's new videos could not be read. Press Run again in a few minutes."
}

/** How many channels one tick reads with the key; the rest wait for the next, 15 seconds later. */
const NEW_VIDEOS_PER_TICK = 3

/**
 * Reads the channels whose new videos were asked for with the rest of their
 * project's (`new-videos.ts`), longest waiting first. Not behind
 * `VIRAL_WATCH_ENABLED`: somebody pressed Get new videos, or picked the time.
 * A channel that cannot be read says why, as a read without a key does, and
 * never holds up the others.
 */
export async function wantedNewVideosTick(at: Date = now(), database: CustomShellDb = db, fetchFn: typeof fetch = fetch): Promise<void> {
  const wanted = await database
    .select()
    .from(contentChannelTallies)
    .where(and(isNotNull(contentChannelTallies.newVideosWantedAt), notRunning(at)))
    .orderBy(asc(contentChannelTallies.newVideosWantedAt), asc(contentChannelTallies.id))
    .limit(200)
  if (!wanted.length) return
  const apiKey = await getYoutubeApiKey(database).catch(() => null)
  let read = 0
  for (const tally of wanted) {
    if (read >= NEW_VIDEOS_PER_TICK) return
    try {
      if (await getNewVideosOf(tally, isNotNull(contentChannelTallies.newVideosWantedAt), apiKey, at, database, fetchFn)) read += 1
    } catch (error) {
      read += 1
      console.error("A tally's new videos could not be read", tally.id, error)
      await database
        .update(contentChannelTallies)
        .set({ newVideosWantedAt: null, runningSince: null, readError: newVideosErrorText(error), readErrorAt: at, updatedAt: at })
        .where(eq(contentChannelTallies.id, tally.id))
    }
  }
}

/** Quick reads running at once on the server, for everybody. */
export const QUICK_READS_AT_ONCE = 2

/**
 * Reads without a key, on the worker, which has yt-dlp (Parts 39 and 40).
 * Every pass:
 *
 * - **Quick reads:** claims waiting ones, up to `QUICK_READS_AT_ONCE`, and
 *   starts them without waiting, as Video's link imports do, so a big channel
 *   never holds up the worker's other jobs.
 * - **One video read in full**, for the tally whose turn it is. YouTube lets
 *   a server without an account read about 300 videos an hour (yt-dlp's
 *   guide), and the Vault's downloads share that, so the worker's pass every
 *   15 seconds paces it at about 240 an hour.
 *
 * A pressed tally reads whether or not `VIRAL_WATCH_ENABLED` is on: only the
 * weekly run waits for it.
 */
export async function keylessTallyTick(at: Date = now(), database: CustomShellDb = db, run: YtDlp = runYtDlp, fetchFn: typeof fetch = fetch): Promise<void> {
  void (await startQuickReads(at, database, run, fetchFn))
  await readOneVideoInFull(at, database, run, fetchFn)
}

/** Claims the waiting quick reads and starts them, answering the reads under way, which the tick does not wait for. */
export async function startQuickReads(
  at: Date = now(),
  database: CustomShellDb = db,
  run: YtDlp = runYtDlp,
  fetchFn: typeof fetch = fetch
): Promise<Promise<void>[]> {
  const claimed = await claimQuickReads(at, database)
  return claimed.map((tally) =>
    quickRead(tally, database, run, fetchFn).catch((error: unknown) => console.error("A tally's read without a key failed to finish", tally.id, error))
  )
}

/** The waiting quick reads this pass takes, oldest first, each claimed so two passes never read one twice. */
async function claimQuickReads(at: Date, database: CustomShellDb): Promise<ContentChannelTallyRow[]> {
  const since = new Date(at.getTime() - RUN_STALE_MS)
  const [{ running }] = await database
    .select({ running: sql<number>`count(*)::int` })
    .from(contentChannelTallies)
    .where(and(isNotNull(contentChannelTallies.readWantedAt), gte(contentChannelTallies.runningSince, since)))
  const claimed: ContentChannelTallyRow[] = []
  for (let slot = running; slot < QUICK_READS_AT_ONCE; slot += 1) {
    const [waiting] = await database
      .select({ id: contentChannelTallies.id })
      .from(contentChannelTallies)
      .where(and(isNotNull(contentChannelTallies.readWantedAt), notRunning(at)))
      .orderBy(asc(contentChannelTallies.readWantedAt))
      .limit(1)
    if (!waiting) break
    const [row] = await database
      .update(contentChannelTallies)
      .set({ runningSince: at })
      .where(and(eq(contentChannelTallies.id, waiting.id), isNotNull(contentChannelTallies.readWantedAt), notRunning(at)))
      .returning()
    if (row) claimed.push(row)
  }
  return claimed
}

/**
 * One quick read, written as a run. A pasted channel that turns out to be one
 * already saved is written on the saved tally, and the pasted one points
 * there and leaves the list. A refusal is kept on the tally in plain words.
 */
export async function quickRead(tally: ContentChannelTallyRow, database: CustomShellDb = db, run: YtDlp = runYtDlp, fetchFn: typeof fetch = fetch): Promise<void> {
  try {
    const lookup = lookupOf(tally)
    if (!lookup) throw new KeylessReadError("no-channel", "YouTube has no channel at that link. Check the address and try again.")
    // Get new videos stops each tab at the first video the tally has.
    const known = tally.readNewOnly ? new Set((await knownVideos(tally.id, database)).map((video) => video.videoId)) : new Set<string>()
    // Each step saved as it ends, so the tally's bar fills while the read runs; never lowered.
    const read = await readChannelKeyless(
      lookup,
      run,
      async (outOf100) => {
        await database
          .update(contentChannelTallies)
          .set({ readProgress: sql`greatest(${contentChannelTallies.readProgress}, ${outOf100})` })
          .where(eq(contentChannelTallies.id, tally.id))
      },
      known
    )
    const at = now()
    const [other] =
      read.channel.channelId === tally.channelId
        ? []
        : await database
            .select({ id: contentChannelTallies.id })
            .from(contentChannelTallies)
            .where(
              and(
                eq(contentChannelTallies.ownerId, tally.ownerId),
                eq(contentChannelTallies.channelId, read.channel.channelId),
                isNotNull(contentChannelTallies.savedAt),
                ne(contentChannelTallies.id, tally.id)
              )
            )
            .limit(1)
    if (other) {
      await writeQuickRun(other.id, read, at, database, fetchFn)
      await database
        .update(contentChannelTallies)
        .set({ movedToId: other.id, savedAt: null, readWantedAt: null, readProgress: 0, runningSince: null, updatedAt: at })
        .where(eq(contentChannelTallies.id, tally.id))
      return
    }
    await writeQuickRun(tally.id, read, at, database, fetchFn)
  } catch (error) {
    const message = error instanceof KeylessReadError ? error.message : "YouTube's page for this channel could not be read. Press Run again in a few minutes."
    if (!(error instanceof KeylessReadError)) console.error("A tally's read without a key failed", tally.id, error)
    const at = now()
    await database
      .update(contentChannelTallies)
      .set({ readError: message, readErrorAt: at, readWantedAt: null, newVideosWantedAt: null, readProgress: 0, runningSince: null, updatedAt: at })
      .where(eq(contentChannelTallies.id, tally.id))
  }
}

/**
 * Reads one video in full a pass (Part 40): the newest waiting video of the
 * tally whose turn it is, or one that finds an older month. Tallies take turns
 * by when one of theirs was last read. A video YouTube will not show
 * (private, removed, members only) stays rough. A refusal of the server
 * itself stops that tally's read until its next run. With none of those to
 * do, the pass fills in a long video's effort facts (`readEffortTurn`).
 */
export async function readOneVideoInFull(at: Date = now(), database: CustomShellDb = db, run: YtDlp = runYtDlp, fetchFn: typeof fetch = fetch): Promise<void> {
  const [tally] = await database
    .select({ id: contentChannelTallies.id })
    .from(contentChannelTallies)
    .where(
      and(
        isNull(contentChannelTallies.readWantedAt),
        or(isNull(contentChannelTallies.readErrorAt), lt(contentChannelTallies.readErrorAt, contentChannelTallies.lastRunAt)),
        sql`exists (select 1 from ${contentChannelTallyVideos} v where v.tally_id = ${contentChannelTallies.id} and (v.detail = 'waiting' or (v.detail = 'rough' and v.tab_place is not null)))`
      )
    )
    .orderBy(sql`${contentChannelTallies.exactReadAt} asc nulls first`)
    .limit(1)
  if (tally) {
    await database.update(contentChannelTallies).set({ exactReadAt: at }).where(eq(contentChannelTallies.id, tally.id))
    const [video] = await database
      .select({ videoId: contentChannelTallyVideos.videoId })
      .from(contentChannelTallyVideos)
      .where(and(eq(contentChannelTallyVideos.tallyId, tally.id), eq(contentChannelTallyVideos.detail, "waiting")))
      .orderBy(desc(contentChannelTallyVideos.postedAt))
      .limit(1)
    if (video) return readInFull(tally.id, video.videoId, at, database, run, fetchFn)
    // Its newest are all read: its turn goes to finding its older videos' months.
    if (await findMonthFor(tally.id, at, database, run, fetchFn)) return
  }
  await readEffortTurn(at, database, run, fetchFn)
}

/**
 * Old videos fill in by themselves (Tyler, 7 Dec 2026, picking "Old videos
 * fill in by themselves"). Get new videos and the weekly run never read old
 * videos again, so a saved tally would know the effort of new uploads alone.
 * A pass with no other video to read takes one long video still owed its
 * effort facts, newest first, from the saved tally whose turn it is, and
 * reads it in full. Run again keeps its two choices (Tyler, 5 Dec 2026). Like
 * every background YouTube read, only with `VIRAL_WATCH_ENABLED=1`. A tally
 * YouTube refused waits for its next run, as its own reads do.
 */
async function readEffortTurn(at: Date, database: CustomShellDb, run: YtDlp, fetchFn: typeof fetch): Promise<void> {
  if (!backgroundReadsEnabled()) return
  const [tally] = await database
    .select({ id: contentChannelTallies.id })
    .from(contentChannelTallies)
    .where(
      and(
        isNotNull(contentChannelTallies.savedAt),
        eq(contentChannelTallies.isSample, false),
        isNull(contentChannelTallies.readWantedAt),
        or(isNull(contentChannelTallies.readErrorAt), lt(contentChannelTallies.readErrorAt, contentChannelTallies.lastRunAt)),
        sql`exists (select 1 from ${contentChannelTallyVideos} v where v.tally_id = ${contentChannelTallies.id} and ${EFFORT_OWED_V})`
      )
    )
    .orderBy(sql`${contentChannelTallies.exactReadAt} asc nulls first`)
    .limit(1)
  if (!tally) return
  await database.update(contentChannelTallies).set({ exactReadAt: at }).where(eq(contentChannelTallies.id, tally.id))
  const [video] = await database
    .select({ videoId: contentChannelTallyVideos.videoId })
    .from(contentChannelTallyVideos)
    .where(and(eq(contentChannelTallyVideos.tallyId, tally.id), EFFORT_OWED))
    .orderBy(desc(contentChannelTallyVideos.postedAt))
    .limit(1)
  if (video) await readInFull(tally.id, video.videoId, at, database, run, fetchFn)
}

/** A long video still owed a full read for its effort facts: not tried yet, and its subtitles or timestamps not known. */
const EFFORT_OWED = sql`${contentChannelTallyVideos.kind} = 'long' and ${contentChannelTallyVideos.effortReadAt} is null and (${contentChannelTallyVideos.subtitleLines} is null or ${contentChannelTallyVideos.timestamps} is null)`
/** The same, inside a query that names the videos `v`. */
const EFFORT_OWED_V = sql.raw(`v.kind = 'long' and v.effort_read_at is null and (v.subtitle_lines is null or v.timestamps is null)`)

/**
 * One video read in full and written exactly, with its effort facts: its
 * timestamps, its subtitle languages, and for a long video with subtitles the
 * lines of one subtitle file. One YouTube will not show is marked skipped
 * (a video a read with the key already knows exactly keeps its numbers) and
 * never asked for again; a refusal of the server itself stops the tally's
 * reads until its next run.
 */
async function readInFull(tallyId: string, videoId: string, at: Date, database: CustomShellDb, run: YtDlp, fetchFn: typeof fetch): Promise<void> {
  const here = and(eq(contentChannelTallyVideos.tallyId, tallyId), eq(contentChannelTallyVideos.videoId, videoId))
  try {
    const full = await readVideoKeyless(videoId, run)
    const [row] = await database.select({ kind: contentChannelTallyVideos.kind }).from(contentChannelTallyVideos).where(here).limit(1)
    const long = row?.kind === "long"
    // Lines are counted on long videos alone, the only ones Effort reads. A file that would not open leaves them not known.
    const counted = full.subtitleLanguages === 0 ? 0 : long && full.subtitleFile ? await countSubtitleLines(full.subtitleFile, fetchFn) : null
    // YouTube refusing the file is YouTube refusing the server: the numbers read are kept, the video stays owed, and
    // the tally's reads wait for its next run, as a refused video read does.
    const refused = counted === "refused"
    const lines = refused ? null : counted
    await database
      .update(contentChannelTallyVideos)
      .set({
        detail: "exact",
        ...(full.postedAt ? { postedAt: new Date(full.postedAt) } : {}),
        ...(full.views !== null ? { views: full.views } : {}),
        ...(full.durationSeconds ? { durationSeconds: full.durationSeconds } : {}),
        likes: full.likes,
        comments: full.comments,
        ...(full.timestamps !== null ? { timestamps: full.timestamps } : {}),
        ...(full.subtitleLanguages !== null ? { subtitleLanguages: full.subtitleLanguages } : {}),
        ...(lines !== null ? { subtitleLines: lines } : {}),
        effortReadAt: refused ? null : at,
      })
      .where(here)
    if (long) await refreshRunEffort(tallyId, database)
    if (refused) await database.update(contentChannelTallies).set({ readError: KEYLESS_BLOCKED_MESSAGE, readErrorAt: at }).where(eq(contentChannelTallies.id, tallyId))
  } catch (error) {
    if (!(error instanceof KeylessReadError) || error.failure === "missing") throw error
    if (error.failure === "blocked") {
      await database.update(contentChannelTallies).set({ readError: error.message, readErrorAt: at }).where(eq(contentChannelTallies.id, tallyId))
      return
    }
    await database
      .update(contentChannelTallyVideos)
      .set({ detail: sql`case when ${contentChannelTallyVideos.detail} = 'exact' then 'exact' else 'skipped' end`, effortReadAt: at })
      .where(here)
  }
}

/** The newest run's Effort sums, written again as the fill-in finds more, so its Runs row keeps up. */
async function refreshRunEffort(tallyId: string, database: CustomShellDb) {
  const [newest] = await database
    .select({ id: contentChannelTallyRuns.id })
    .from(contentChannelTallyRuns)
    .where(eq(contentChannelTallyRuns.tallyId, tallyId))
    .orderBy(desc(contentChannelTallyRuns.ranAt))
    .limit(1)
  if (!newest) return
  const sums = await effortSums([tallyId], database)
  await database.update(contentChannelTallyRuns).set({ effort: sums.get(tallyId) ?? NO_EFFORT_FACTS }).where(eq(contentChannelTallyRuns.id, newest.id))
}

/**
 * Once a tally's newest videos are all read, its older ones get their months
 * on its turns (Tyler, 29 Nov 2026: "It just needs to read each month
 * individually"): `planMonths` places every video between two read ones of
 * the same month, then one video it names is read in full. Long videos
 * first, then live streams, then Shorts. Says whether it read one.
 */
async function findMonthFor(tallyId: string, at: Date, database: CustomShellDb, run: YtDlp, fetchFn: typeof fetch): Promise<boolean> {
  for (const kind of ["long", "stream", "short"] as const) {
    const rows = await database
      .select({ videoId: contentChannelTallyVideos.videoId, detail: contentChannelTallyVideos.detail, postedAt: contentChannelTallyVideos.postedAt })
      .from(contentChannelTallyVideos)
      .where(and(eq(contentChannelTallyVideos.tallyId, tallyId), eq(contentChannelTallyVideos.kind, kind), isNotNull(contentChannelTallyVideos.tabPlace)))
      .orderBy(asc(contentChannelTallyVideos.tabPlace))
    const plan = planMonths(rows)
    for (const done of plan.placed) {
      await database
        .update(contentChannelTallyVideos)
        .set({ detail: "month", postedAt: done.postedAt })
        .where(and(eq(contentChannelTallyVideos.tallyId, tallyId), eq(contentChannelTallyVideos.videoId, done.videoId)))
    }
    if (!plan.read) continue
    await readInFull(tallyId, plan.read, at, database, run, fetchFn)
    return true
  }
  return false
}
