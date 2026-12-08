import { DEFAULT_WATCHED_OUT_OF_100, kindTotals, type KindTotals, type TallyVideo, type VideoKind } from "@/lib/content-app/channel-tracker/tally"
import { now, uuid } from "@/server/auth/security"
import { contentChannelSampleMade, contentChannelTallies, contentChannelTallyRuns, contentChannelTallyVideos } from "@/server/content-app/schema"
import type { CustomShellDb } from "@/server/db"

/**
 * The sample tally, so YT Channel Tracker has something in it before a real
 * channel is tallied (`workspace/docs/tools.md`). A made-up channel about
 * desk stretches, the sample project's subject: two years of long videos,
 * Shorts and a few live streams, and two runs a week apart, so Runs has a
 * change to show. Its numbers are made up, its name says "Sample", it never
 * runs again and nothing in it reaches YouTube.
 *
 * Made once per person, the first time their list is read; deleted, it stays
 * deleted.
 */

const SAMPLE_TITLE = "Sample: Desk Stretch Daily"

const LONG_TITLES = [
  "Full desk stretch routine for back pain",
  "Why your neck hurts after work, and the fix",
  "Desk stretches I do every morning",
  "Hip openers for people who sit all day",
  "10 minute office yoga, no mat needed",
  "What sitting 8 hours does to your spine",
  "The posture fix that finally worked",
  "Wrist and forearm stretches for typing",
]

const SHORT_TITLES = [
  "30 second neck fix",
  "Do this stretch at your desk",
  "Back pain fix in one move",
  "Try this in your next meeting",
  "The wrist stretch nobody does",
  "Shoulder reset in 20 seconds",
]

const STREAM_TITLES = ["Live: stretch with me for an hour", "Live: your posture questions answered"]

/** The same made-up numbers every time, from a seed. */
function seeded(seed: number) {
  let state = seed
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648
    return state / 2_147_483_648
  }
}

/** The sample's videos, newest last, posted over the two years before `at`. */
export function sampleVideos(at: Date): TallyVideo[] {
  const random = seeded(42)
  const day = 24 * 60 * 60 * 1000
  const videos: TallyVideo[] = []
  const add = (kind: VideoKind, index: number, daysAgo: number) => {
    const titles = kind === "long" ? LONG_TITLES : kind === "short" ? SHORT_TITLES : STREAM_TITLES
    const durationSeconds = kind === "long" ? Math.round(360 + random() * 1_500) : kind === "short" ? Math.round(15 + random() * 45) : Math.round(2_400 + random() * 3_000)
    // A few big hits on each side, as a real channel has.
    const hit = random() > 0.92 ? 8 : 1
    const views = Math.round((kind === "short" ? 40_000 + random() * 260_000 : kind === "long" ? 6_000 + random() * 60_000 : 2_000 + random() * 6_000) * hit)
    videos.push({
      id: `sample${{ long: "l", short: "s", stream: "t" }[kind]}${String(index).padStart(4, "0")}`,
      title: `${titles[index % titles.length]}${index >= titles.length ? ` (part ${Math.floor(index / titles.length) + 1})` : ""}`,
      thumbnailUrl: null,
      kind,
      durationSeconds,
      views,
      likes: Math.round(views * (0.02 + random() * 0.03)),
      comments: Math.round(views * (0.001 + random() * 0.002)),
      // Made-up numbers have no Effort: the sample shows "-" for it, as for its Rating.
      subtitleLines: null,
      subtitleLanguages: null,
      timestamps: null,
      roughDate: false,
      monthKnown: true,
      postedAt: new Date(at.getTime() - daysAgo * day - Math.round(random() * 12) * 60 * 60 * 1000).toISOString(),
    })
  }
  for (let index = 0; index < 60; index += 1) add("long", index, 730 - index * 12)
  // Shorts start a year in, as many channels did.
  for (let index = 0; index < 150; index += 1) add("short", index, 360 - Math.round(index * 2.3))
  for (let index = 0; index < 4; index += 1) add("stream", index, 500 - index * 120)
  return videos
}

/** The run a week before: the newest week's videos not yet up, and the rest with a little fewer views. */
function weekEarlier(videos: TallyVideo[], at: Date): KindTotals {
  const weekAgo = at.getTime() - 7 * 24 * 60 * 60 * 1000
  return kindTotals(
    videos.filter((video) => Date.parse(video.postedAt) < weekAgo).map((video) => ({ kind: video.kind, views: Math.round(video.views * 0.96) }))
  )
}

export async function ensureSampleTally(ownerId: string, database: CustomShellDb) {
  const [made] = await database
    .insert(contentChannelSampleMade)
    .values({ ownerId, madeAt: now() })
    .onConflictDoNothing()
    .returning({ ownerId: contentChannelSampleMade.ownerId })
  if (!made) return
  const at = now()
  const id = uuid()
  const videos = sampleVideos(at)
  await database.insert(contentChannelTallies).values({
    id,
    ownerId,
    channelId: "UCsampledeskstretchdaily",
    handle: null,
    title: SAMPLE_TITLE,
    subscribers: 184_000,
    channelVideos: videos.length,
    longCpm: 4,
    shortsCpm: 0.05,
    watchedOutOf100: DEFAULT_WATCHED_OUT_OF_100,
    isSample: true,
    savedAt: at,
    lastRunAt: at,
    createdAt: at,
    updatedAt: at,
  })
  const weekAgo = new Date(at.getTime() - 7 * 24 * 60 * 60 * 1000)
  const before = weekEarlier(videos, at)
  await database.insert(contentChannelTallyRuns).values([
    {
      id: uuid(),
      tallyId: id,
      ranAt: weekAgo,
      subscribers: 181_500,
      totals: before,
      counted: before.long.videos + before.short.videos + before.stream.videos,
      capped: false,
      split: "lists",
      units: 0,
    },
    { id: uuid(), tallyId: id, ranAt: at, subscribers: 184_000, totals: kindTotals(videos), counted: videos.length, capped: false, split: "lists", units: 0 },
  ])
  await database.insert(contentChannelTallyVideos).values(
    videos.map((video) => ({
      tallyId: id,
      videoId: video.id,
      title: video.title,
      thumbnailUrl: null,
      kind: video.kind,
      durationSeconds: video.durationSeconds,
      views: video.views,
      likes: video.likes,
      comments: video.comments,
      postedAt: new Date(video.postedAt),
    }))
  )
}
