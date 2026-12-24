import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { DEFAULT_LONG_CPM, DEFAULT_SHORTS_CPM, EXACT_NEWEST } from "@/lib/content-app/channel-tracker/tally"
import { contentChannelTallies, contentChannelTallyVideos } from "@/server/content-app/schema"
import type { YtDlp } from "@/server/content-app/channel-tracker/read-channel-keyless"
import {
  deleteTallies,
  keyedEffort,
  listTallies,
  loadTally,
  pinTally,
  pinTallyVideo,
  projectMedianViews,
  quickRows,
  readOneVideoInFull,
  runTallyAgain,
  saveTally,
  setTallyMoney,
  setTallyNotes,
  startQuickReads,
  startTally,
  wantedNewVideosTick,
  weeklyTallyTick,
} from "@/server/content-app/channel-tracker/tallies"
import { getNewVideosOfProject } from "@/server/content-app/channel-tracker/new-videos"
import { promoProjects } from "@/server/social/schema"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"
import { recordYoutubeUnits, youtubeUnitsUsedToday } from "@/server/viral/youtube-units"

const CHANNEL = `UC${"a".repeat(22)}`

/** A video id of 11 characters. */
const vid = (n: number) => `v${String(n).padStart(10, "0")}`

type FakeChannel = {
  uploads: string[]
  /** Null: YouTube has no such list. */
  shorts: string[] | null
  streams: string[] | null
  longList: boolean
  durations: Record<string, number>
}

/** A YouTube that answers from one made-up channel, counting each call. */
function fakeYoutube(channel: FakeChannel) {
  const calls: string[] = []
  const fetchFn = (async (input: string | URL | Request) => {
    const url = new URL(String(input))
    // The channel's own page, read for its Join button (Part 45), is no API call and costs no units.
    if (url.hostname === "www.youtube.com") return new Response("", { status: 404 })
    const resource = url.pathname.split("/").pop()!
    calls.push(resource)
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
    const notFound = () => json({ error: { message: "The playlist identified with the request's playlistId parameter cannot be found.", errors: [{ reason: "playlistNotFound" }] } }, 404)
    if (resource === "channels") {
      return json({
        items: [
          {
            id: CHANNEL,
            snippet: { title: "Desk Stretch Daily", customUrl: "@deskstretch", thumbnails: { high: { url: "https://yt.example/a.jpg" } } },
            statistics: { subscriberCount: "1000", videoCount: String(channel.uploads.length) },
          },
        ],
      })
    }
    if (resource === "playlistItems") {
      const playlist = url.searchParams.get("playlistId")!
      const list =
        playlist.startsWith("UUSH") ? channel.shorts : playlist.startsWith("UULV") ? channel.streams : playlist.startsWith("UULF") ? (channel.longList ? ["x"] : null) : channel.uploads
      if (!list) return notFound()
      const from = Number(url.searchParams.get("pageToken") ?? 0)
      const page = list.slice(from, from + 50)
      return json({ items: page.map((videoId) => ({ contentDetails: { videoId } })), ...(from + 50 < list.length ? { nextPageToken: String(from + 50) } : {}) })
    }
    if (resource === "videos") {
      const ids = url.searchParams.get("id")!.split(",")
      return json({
        items: ids.map((id, index) => ({
          id,
          snippet: { title: `Video ${id}`, publishedAt: new Date(Date.UTC(2099, 0, 1 + index)).toISOString(), thumbnails: {} },
          contentDetails: { duration: `PT${channel.durations[id] ?? 600}S` },
          statistics: { viewCount: "1000", likeCount: "10", commentCount: "1" },
        })),
      })
    }
    return json({ error: { message: "unexpected" } }, 500)
  }) as typeof fetch
  return { fetchFn, calls }
}

/** 120 uploads: the first 30 Shorts, the next 2 streams, the rest long; video 40 is 2 minutes long but no Short. */
function channelOf(over: Partial<FakeChannel> = {}): FakeChannel {
  const uploads = Array.from({ length: 120 }, (_, index) => vid(index))
  return {
    uploads,
    shorts: uploads.slice(0, 30),
    streams: uploads.slice(30, 32),
    longList: true,
    durations: { ...Object.fromEntries(uploads.slice(0, 30).map((id) => [id, 40])), [vid(40)]: 120 },
    ...over,
  }
}

describe("YT Channel Tracker's tallies", () => {
  let client: PGlite
  let db: TestDatabase

  beforeEach(async () => {
    ;({ client, db } = await createTestDatabase())
    vi.stubEnv("VIRAL_YOUTUBE_API_KEY", "test-key")
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    await client.close()
  })

  it("starts every tally on a $4 long CPM and a $0.05 Shorts CPM, and an emptied box stays empty", async () => {
    const user = await insertUser(db, { role: "admin" })
    const { id } = await startTally(user.id, { text: "@deskstretch", projectId: null }, db, fakeYoutube(channelOf()).fetchFn)
    expect((await loadTally(user.id, id, db)).money).toEqual({ longCpm: DEFAULT_LONG_CPM, shortsCpm: DEFAULT_SHORTS_CPM, watchedOutOf100: 5 })
    await setTallyMoney(user.id, id, { longCpm: null, shortsCpm: 0.05, watchedOutOf100: 5 }, db)
    expect((await loadTally(user.id, id, db)).money.longCpm).toBeNull()
  })

  it("splits by YouTube's own Shorts and live lists, and records every unit spent", async () => {
    const user = await insertUser(db, { role: "admin" })
    const youtube = fakeYoutube(channelOf())
    const { id, existing } = await startTally(user.id, { text: "https://www.youtube.com/@deskstretch", projectId: null }, db, youtube.fetchFn)
    expect(existing).toBe(false)
    const tally = await loadTally(user.id, id, db)
    const count = (kind: string) => tally.videos.filter((video) => video.kind === kind).length
    // The 2-minute video 40 is long: it is not on the Shorts list.
    expect([count("long"), count("short"), count("stream")]).toEqual([88, 30, 2])
    expect(tally.videos.find((video) => video.id === vid(40))?.kind).toBe("long")
    expect(tally.runs).toHaveLength(1)
    expect(tally.runs[0]).toMatchObject({ split: "lists", counted: 120, capped: false })
    // 1 to find it, 3 pages of uploads, 1 of Shorts, 1 of streams, 3 batches of numbers.
    expect(youtube.calls).toHaveLength(9)
    expect(await youtubeUnitsUsedToday(new Date(), db)).toBe(9)
    expect(tally.saved).toBe(false)
  })

  it("falls back to length, 3 minutes or less a Short, when YouTube keeps neither list", async () => {
    const user = await insertUser(db, { role: "admin" })
    const youtube = fakeYoutube(channelOf({ shorts: null, streams: null, longList: false }))
    const { id } = await startTally(user.id, { text: "@deskstretch", projectId: null }, db, youtube.fetchFn)
    const tally = await loadTally(user.id, id, db)
    expect(tally.runs[0].split).toBe("length")
    // The 30 short ones and the 2-minute video 40.
    expect(tally.videos.filter((video) => video.kind === "short")).toHaveLength(31)
  })

  it("reads a channel with no Shorts list but a long-videos list as having no Shorts", async () => {
    const user = await insertUser(db, { role: "admin" })
    const youtube = fakeYoutube(channelOf({ shorts: null }))
    const { id } = await startTally(user.id, { text: "@deskstretch", projectId: null }, db, youtube.fetchFn)
    const tally = await loadTally(user.id, id, db)
    expect(tally.runs[0].split).toBe("lists")
    expect(tally.videos.filter((video) => video.kind === "short")).toHaveLength(0)
  })

  it("keeps a tally only once saved, and runs a saved channel again in place", async () => {
    const user = await insertUser(db, { role: "admin" })
    const youtube = fakeYoutube(channelOf())
    const first = await startTally(user.id, { text: "@deskstretch", projectId: null }, db, youtube.fetchFn)
    // The sample is the only saved one until Save.
    expect((await listTallies(user.id, db)).map((row) => row.isSample)).toEqual([true])
    await saveTally(user.id, first.id, db)
    expect((await listTallies(user.id, db)).some((row) => row.id === first.id)).toBe(true)

    const again = await startTally(user.id, { text: CHANNEL, projectId: null }, db, youtube.fetchFn)
    expect(again).toEqual({ id: first.id, existing: true })
    expect((await loadTally(user.id, first.id, db)).runs).toHaveLength(2)
  })

  it("gets only the new videos when asked, stopping each list at its first page holding one the tally has (Misc 4)", async () => {
    const user = await insertUser(db, { role: "admin" })
    const { id } = await startTally(user.id, { text: CHANNEL, projectId: null }, db, fakeYoutube(channelOf()).fetchFn)
    // Three new long videos since, at the top of the uploads.
    const later = channelOf()
    later.uploads = [vid(500), vid(501), vid(502), ...later.uploads]
    const youtube = fakeYoutube(later)
    await runTallyAgain(user.id, id, { newOnly: true }, db, youtube.fetchFn)
    // 1 to find it, one page each of uploads, Shorts and streams, one batch of numbers: not the whole channel.
    expect(youtube.calls).toEqual(["channels", "playlistItems", "playlistItems", "playlistItems", "videos"])
    const tally = await loadTally(user.id, id, db)
    expect(tally.videos).toHaveLength(123)
    expect(tally.runs.map((run) => run.counted)).toEqual([120, 123])
    // The older videos are kept on their sides, though this run did not reach them.
    const count = (kind: string) => tally.videos.filter((video) => video.kind === kind).length
    expect([count("long"), count("short"), count("stream")]).toEqual([91, 30, 2])

    // Refresh everything reads every page again.
    const all = fakeYoutube(later)
    await runTallyAgain(user.id, id, { newOnly: false }, db, all.fetchFn)
    expect(all.calls.filter((call) => call === "playlistItems")).toHaveLength(5)
    expect((await loadTally(user.id, id, db)).videos).toHaveLength(123)
  })

  it("keeps a channel's pin, its pinned videos and its notes through a run, even a video the run misses", async () => {
    const user = await insertUser(db, { role: "admin" })
    const { id } = await startTally(user.id, { text: CHANNEL, projectId: null }, db, fakeYoutube(channelOf()).fetchFn)
    await saveTally(user.id, id, db)
    const notes = JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Films at night" }] }] })
    await pinTally(user.id, id, true, db)
    await pinTallyVideo(user.id, id, vid(40), true, db)
    await pinTallyVideo(user.id, id, vid(41), true, db)
    await pinTallyVideo(user.id, id, vid(41), false, db)
    await setTallyNotes(user.id, id, notes, db)

    const without = channelOf()
    without.uploads = without.uploads.filter((video) => video !== vid(40))
    await runTallyAgain(user.id, id, { newOnly: false }, db, fakeYoutube(without).fetchFn)
    expect((await loadTally(user.id, id, db)).videos.some((video) => video.id === vid(40))).toBe(false)
    await runTallyAgain(user.id, id, { newOnly: false }, db, fakeYoutube(channelOf()).fetchFn)

    expect(await loadTally(user.id, id, db)).toMatchObject({ pinnedVideos: [vid(40)], notes })
    expect((await listTallies(user.id, db)).find((row) => row.id === id)).toMatchObject({ pinned: true, notes })
    await pinTally(user.id, id, false, db)
    expect((await listTallies(user.id, db)).find((row) => row.id === id)?.pinned).toBe(false)
    await expect(pinTallyVideo(user.id, id, "nosuchvideo", true, db)).rejects.toThrow("not in this tally")
  })

  it("lets one unsaved tally wait at a time", async () => {
    const user = await insertUser(db, { role: "admin" })
    const youtube = fakeYoutube(channelOf())
    const first = await startTally(user.id, { text: "@deskstretch", projectId: null }, db, youtube.fetchFn)
    await startTally(user.id, { text: "@deskstretch", projectId: null }, db, youtube.fetchFn)
    await expect(loadTally(user.id, first.id, db)).rejects.toThrow("That tally is gone")
  })

  it("keeps every tally its owner's own", async () => {
    const owner = await insertUser(db, { role: "admin" })
    const other = await insertUser(db, { role: "admin" })
    const { id } = await startTally(owner.id, { text: "@deskstretch", projectId: null }, db, fakeYoutube(channelOf()).fetchFn)
    await expect(loadTally(other.id, id, db)).rejects.toThrow("That tally is gone")
    await expect(setTallyMoney(other.id, id, { longCpm: 4, shortsCpm: null, watchedOutOf100: 5 }, db)).rejects.toThrow("That tally is gone")
    await expect(pinTally(other.id, id, true, db)).rejects.toThrow("That tally is gone")
    await expect(pinTallyVideo(other.id, id, vid(40), true, db)).rejects.toThrow("That tally is gone")
    await expect(setTallyNotes(other.id, id, "", db)).rejects.toThrow("That tally is gone")
    expect(await deleteTallies(other.id, [id], db)).toBe(0)
    expect(await deleteTallies(owner.id, [id], db)).toBe(1)
  })

  it("refuses a link that is not YouTube before spending anything, and a sample's Run again", async () => {
    const user = await insertUser(db, { role: "admin" })
    const youtube = fakeYoutube(channelOf())
    await expect(startTally(user.id, { text: "https://vimeo.com/someone", projectId: null }, db, youtube.fetchFn)).rejects.toThrow("Paste a YouTube channel link")
    expect(youtube.calls).toHaveLength(0)
    const [sample] = await listTallies(user.id, db)
    await expect(runTallyAgain(user.id, sample.id, { newOnly: false }, db, youtube.fetchFn)).rejects.toThrow("This is a sample")
  })

  it("checks the money boxes", async () => {
    const user = await insertUser(db, { role: "admin" })
    const { id } = await startTally(user.id, { text: "@deskstretch", projectId: null }, db, fakeYoutube(channelOf()).fetchFn)
    await setTallyMoney(user.id, id, { longCpm: 4.5, shortsCpm: 0.05, watchedOutOf100: 7 }, db)
    expect((await loadTally(user.id, id, db)).money).toEqual({ longCpm: 4.5, shortsCpm: 0.05, watchedOutOf100: 7 })
    await expect(setTallyMoney(user.id, id, { longCpm: -1, shortsCpm: null, watchedOutOf100: 5 }, db)).rejects.toThrow("A CPM is dollars per 1,000 views")
    await expect(setTallyMoney(user.id, id, { longCpm: null, shortsCpm: null, watchedOutOf100: 0 }, db)).rejects.toThrow("Watched out of 100")
  })

  it("makes the sample once, and never again once deleted", async () => {
    const user = await insertUser(db, { role: "admin" })
    const [sample] = await listTallies(user.id, db)
    expect(sample).toMatchObject({ isSample: true, runs: 2 })
    expect(sample.dollars.short).toBeGreaterThan(0)
    // The sample's Shorts are past YouTube's bar, so its list row says so alongside the dollars.
    expect(sample.monetized.short).toBe(true)
    await deleteTallies(user.id, [sample.id], db)
    expect(await listTallies(user.id, db)).toEqual([])
  })

  it("runs saved tallies again once a week, and leaves the sample and unsaved ones alone", async () => {
    vi.stubEnv("VIRAL_WATCH_ENABLED", "1")
    const user = await insertUser(db, { role: "admin" })
    await listTallies(user.id, db)
    const youtube = fakeYoutube(channelOf())
    const { id } = await startTally(user.id, { text: "@deskstretch", projectId: null }, db, youtube.fetchFn)
    await saveTally(user.id, id, db)
    const later = new Date(Date.now() + 8 * 24 * 60 * 60 * 1000)

    const callsBefore = youtube.calls.length
    await weeklyTallyTick(new Date(Date.now() + 24 * 60 * 60 * 1000), db, youtube.fetchFn)
    expect(youtube.calls.length).toBe(callsBefore)

    // It gets the new videos only (Tyler, 5 Dec 2026: "use get new videos"): one page of each list, nothing new.
    const weekly = fakeYoutube(channelOf())
    await weeklyTallyTick(later, db, weekly.fetchFn)
    expect(weekly.calls).toEqual(["channels", "playlistItems", "playlistItems", "playlistItems", "videos"])
    const run = await loadTally(user.id, id, db)
    expect(run.runs).toHaveLength(2)
    expect(run.videos).toHaveLength(120)
    const [row] = await db.select().from(contentChannelTallies).where(eq(contentChannelTallies.id, id))
    expect(row.runningSince).toBeNull()
    expect(row.lastRunAt?.getTime()).toBe(later.getTime())
  })

  it("reads a channel asked for with the rest of its project once, for its new videos alone (Misc 10)", async () => {
    const user = await insertUser(db, { role: "admin" })
    const { id } = await startTally(user.id, { text: "@deskstretch", projectId: null }, db, fakeYoutube(channelOf()).fetchFn)
    await saveTally(user.id, id, db)
    await getNewVideosOfProject(user.id, null, db)
    expect((await loadTally(user.id, id, db)).reading).toBe(true)

    const old = channelOf()
    const youtube = fakeYoutube({ ...old, uploads: [vid(900), ...old.uploads] })
    await wantedNewVideosTick(new Date(), db, youtube.fetchFn)
    const tally = await loadTally(user.id, id, db)
    expect(tally.reading).toBe(false)
    expect(tally.videos).toHaveLength(121)
    // Nothing is waiting any more, so the next pass reads nothing.
    const calls = youtube.calls.length
    await wantedNewVideosTick(new Date(), db, youtube.fetchFn)
    expect(youtube.calls).toHaveLength(calls)
  })

  it("reads a tally never read yet, as a followed creator becomes (Part 30), before the ones a week old", async () => {
    vi.stubEnv("VIRAL_WATCH_ENABLED", "1")
    const user = await insertUser(db, { role: "admin" })
    const at = new Date()
    const weekAgo = new Date(at.getTime() - 8 * 24 * 60 * 60 * 1000)
    const row = (id: string, lastRunAt: Date | null) => ({
      id,
      ownerId: user.id,
      channelId: CHANNEL,
      title: id,
      savedAt: weekAgo,
      lastRunAt,
      createdAt: weekAgo,
      updatedAt: weekAgo,
    })
    // Two read a week ago, and the unread one: a tick reads two, and the unread one is one of them.
    await db.insert(contentChannelTallies).values([row("old-1", weekAgo), row("old-2", new Date(weekAgo.getTime() + 60_000)), row("unread", null)])
    const listed = await listTallies(user.id, db)
    expect(listed.find((one) => one.id === "unread")?.lastRunAt).toBeNull()
    expect((await loadTally(user.id, "unread", db)).runs).toEqual([])

    const youtube = fakeYoutube(channelOf())
    await weeklyTallyTick(at, db, youtube.fetchFn)
    const read = await loadTally(user.id, "unread", db)
    expect(read.runs).toHaveLength(1)
    expect(read.videos).toHaveLength(120)
    expect(read.lastRunAt).toBe(at.toISOString())
    const [old2] = await db.select().from(contentChannelTallies).where(eq(contentChannelTallies.id, "old-2"))
    // The newer of the two read a week ago waits for the next tick.
    expect(old2.lastRunAt?.getTime()).toBe(weekAgo.getTime() + 60_000)
  })
})

/**
 * A channel's three tabs and its videos read in full, as yt-dlp prints them,
 * for reads without a key (Parts 39 to 42): the Videos tab gives rough dates,
 * the Shorts tab none, as YouTube's do. Long videos are a day apart from
 * `newestLongDaysAgo`; Shorts a day apart from `newestShortDaysAgo`.
 */
function fakeYtDlp(channel: {
  longs: number
  shorts: number
  newestLongDaysAgo?: number
  newestShortDaysAgo?: number
  blocked?: boolean
  missingVideo?: string
  /** Posted since, above the others: long videos `vid(500 + n)` and Shorts `vid(2000 + n)`, a few hours old. */
  newLongs?: number
  newShorts?: number
  /** A full read gives two timestamps in the description and English subtitles uploaded. */
  subtitles?: boolean
}) {
  const asked: string[] = []
  /** Each call's `--playlist-end`, or null for a video read in full. */
  const ends: (number | null)[] = []
  const DAY = 24 * 60 * 60
  const now = Math.floor(Date.now() / 1000)
  const truth = new Map<string, number>()
  const longs = Array.from({ length: channel.longs }, (_, index) => {
    const at = now - ((channel.newestLongDaysAgo ?? 1) + index) * DAY
    truth.set(vid(index), at)
    return { id: vid(index), title: `Long ${index}`, duration: 600, view_count: 8_200_000, timestamp: at - (at % DAY) }
  })
  const shorts = Array.from({ length: channel.shorts }, (_, index) => {
    truth.set(vid(1000 + index), now - ((channel.newestShortDaysAgo ?? 1) + index) * DAY - 3600)
    return { id: vid(1000 + index), title: `Short ${index}`, view_count: 1_100_000 }
  })
  const newLongs = Array.from({ length: channel.newLongs ?? 0 }, (_, index) => {
    const at = now - 3600 * (index + 1)
    truth.set(vid(500 + index), at)
    return { id: vid(500 + index), title: `New long ${index}`, duration: 300, view_count: 900, timestamp: at - (at % DAY) }
  })
  const newShorts = Array.from({ length: channel.newShorts ?? 0 }, (_, index) => {
    truth.set(vid(2000 + index), now - 3600 * (index + 1))
    return { id: vid(2000 + index), title: `New Short ${index}`, view_count: 500 }
  })
  /** The tab as yt-dlp prints it, no further than `--playlist-end`. */
  const tab = (entries: unknown[], args: string[]) => {
    const end = Number(args[args.indexOf("--playlist-end") + 1])
    return JSON.stringify({ channel: "Desk Stretch Daily", channel_id: CHANNEL, channel_follower_count: 1000, uploader_id: "@deskstretch", thumbnails: [], entries: entries.slice(0, end) })
  }
  const run: YtDlp = async (args) => {
    const url = args[args.length - 1]
    asked.push(url)
    ends.push(args.includes("--playlist-end") ? Number(args[args.indexOf("--playlist-end") + 1]) : null)
    if (channel.blocked) throw new Error("The video could not be downloaded: ERROR: [youtube] x: Sign in to confirm you're not a bot")
    if (url.endsWith("/videos")) return tab([...newLongs, ...longs], args)
    if (url.endsWith("/shorts")) return tab([...newShorts, ...shorts], args)
    if (url.endsWith("/streams")) throw new Error("The video could not be downloaded: ERROR: [youtube:tab] @deskstretch: This channel does not have a streams tab")
    const id = new URL(url).searchParams.get("v")!
    if (id === channel.missingVideo) throw new Error("The video could not be downloaded: ERROR: [youtube] x: Private video")
    const effort = channel.subtitles
      ? { language: "en", description: "0:00 Start\n5:00 The end", subtitles: { en: [{ ext: "vtt", url: `https://www.youtube.com/api/timedtext?v=${id}` }] } }
      : {}
    return JSON.stringify({ id, channel_id: CHANNEL, timestamp: truth.get(id), view_count: 8_234_567, like_count: 50, comment_count: 5, duration: 601, ...effort })
  }
  return { run, asked, ends }
}

/** YouTube's channel page, with or without its Join button (Part 45). */
function fakeChannelPage(join: boolean) {
  return (async () => new Response(`<script>var ytInitialData = {${join ? '"iconName":"SPONSORSHIP_STAR"' : ""}}</script>`, { status: 200 })) as typeof fetch
}
const channelPage = fakeChannelPage(false)

describe("YT Channel Tracker without a YouTube key", () => {
  let client: PGlite
  let db: TestDatabase

  beforeEach(async () => {
    ;({ client, db } = await createTestDatabase())
    vi.stubEnv("VIRAL_YOUTUBE_API_KEY", "")
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    await client.close()
  })

  it("answers a pasted @handle at once and lets the worker read it: the quick read, then the newest videos one by one", async () => {
    const user = await insertUser(db, { role: "admin" })
    const { id } = await startTally(user.id, { text: "@deskstretch", projectId: null }, db)
    const waiting = await loadTally(user.id, id, db)
    expect(waiting).toMatchObject({ title: "@deskstretch", channelId: "", reading: true, runs: [], exact: null })

    const ytDlp = fakeYtDlp({ longs: 230, shorts: 20 })
    await Promise.all(await startQuickReads(new Date(), db, ytDlp.run, channelPage))
    // The three tabs, then 5 Shorts spread along the Shorts tab, read in full to date the rest.
    expect(ytDlp.asked.slice(0, 3)).toEqual(["https://www.youtube.com/@deskstretch/videos", "https://www.youtube.com/@deskstretch/shorts", "https://www.youtube.com/@deskstretch/streams"])
    expect(ytDlp.asked.slice(3)).toEqual([0, 5, 10, 14, 19].map((n) => `https://www.youtube.com/watch?v=${vid(1000 + n)}`))
    const read = await loadTally(user.id, id, db)
    expect(read).toMatchObject({ channelId: CHANNEL, title: "Desk Stretch Daily", reading: false, readError: null })
    expect(read.runs.map((run) => [run.readBy, run.units, run.split])).toEqual([["scrape", 0, "lists"]])
    expect(read.videos).toHaveLength(250)
    expect(read.videos.filter((video) => !video.roughDate)).toHaveLength(5)
    expect(read.exact).toEqual({ done: 5, target: EXACT_NEWEST, stopped: false })

    // One video a pass, the newest waiting first.
    await readOneVideoInFull(new Date(), db, ytDlp.run)
    const after = await loadTally(user.id, id, db)
    expect(after.exact).toEqual({ done: 6, target: EXACT_NEWEST, stopped: false })
    expect(after.videos.find((video) => video.id === vid(0))).toMatchObject({ roughDate: false, views: 8_234_567, likes: 50, comments: 5, durationSeconds: 601 })

    // Run again carries what is known exactly, so the count starts where it was.
    await runTallyAgain(user.id, id, { newOnly: false }, db)
    await Promise.all(await startQuickReads(new Date(), db, ytDlp.run, channelPage))
    expect((await loadTally(user.id, id, db)).exact).toEqual({ done: 6, target: EXACT_NEWEST, stopped: false })
  })

  it("dates Shorts the tab gives no date by their place between a few read in full, so they never crowd out newer long videos", async () => {
    const user = await insertUser(db, { role: "admin" })
    const { id } = await startTally(user.id, { text: CHANNEL, projectId: null }, db)
    // 300 Shorts from a year ago and older, and 50 long videos from the last 50 days.
    await Promise.all(await startQuickReads(new Date(), db, fakeYtDlp({ longs: 50, shorts: 300, newestShortDaysAgo: 400 }).run, channelPage))
    const tally = await loadTally(user.id, id, db)
    const yearAgo = Date.now() - 365 * 24 * 60 * 60 * 1000
    expect(tally.videos.filter((video) => video.kind === "short").every((video) => Date.parse(video.postedAt) < yearAgo)).toBe(true)
    // Short 150 sits a day from its neighbours, so its worked-out date lands within a day of its real one.
    const short150 = tally.videos.find((video) => video.id === vid(1150))!
    expect(Math.abs(Date.parse(short150.postedAt) - (Date.now() - 550 * 24 * 60 * 60 * 1000))).toBeLessThan(24 * 60 * 60 * 1000 + 3_600_000)
    const waiting = await db.select().from(contentChannelTallyVideos).where(eq(contentChannelTallyVideos.detail, "waiting"))
    expect(waiting.filter((row) => row.videoId.startsWith("v00000000") && Number(row.videoId.slice(1)) < 50)).toHaveLength(50)
  })

  it("keeps a full read's subtitle counts through a run with the key, which only knows whether there are any", () => {
    const at = new Date(Date.UTC(2099, 0, 2))
    const was = { subtitleLines: 120, subtitleLanguages: 2, timestamps: 4, effortReadAt: at }
    // The key says it has subtitles: the lines counted before stay, with the new timestamps.
    expect(keyedEffort({ subtitleLines: null, subtitleLanguages: null, timestamps: 6 }, was)).toEqual({ ...was, timestamps: 6 })
    // The key says it has none: that is known at once.
    expect(keyedEffort({ subtitleLines: 0, subtitleLanguages: 0, timestamps: 6 }, was)).toEqual({ subtitleLines: 0, subtitleLanguages: 0, timestamps: 6, effortReadAt: null })
    // Subtitles added since a read found none: owed a full read again.
    expect(keyedEffort({ subtitleLines: null, subtitleLanguages: null, timestamps: null }, { ...was, subtitleLines: 0, subtitleLanguages: 0 })).toEqual({
      subtitleLines: null,
      subtitleLanguages: null,
      timestamps: 4,
      effortReadAt: null,
    })
  })

  it("keeps what a run before knew exactly, so a new run only reads the videos it did not", () => {
    const at = new Date(Date.UTC(2099, 0, 2))
    const day = (n: number) => new Date(Date.UTC(2099, 0, 1) - n * 24 * 60 * 60 * 1000)
    const quick = {
      channel: { channelId: CHANNEL, title: "x", handle: null, avatarUrl: null, subscribers: null, videoCount: 3 },
      capped: false,
      whole: ["long" as const, "short" as const, "stream" as const],
      videos: [
        { id: vid(1), title: "Known", kind: "long" as const, durationSeconds: 0, views: 8_200_000, postedAt: day(30).toISOString(), full: null },
        { id: vid(2), title: "New", kind: "long" as const, durationSeconds: 600, views: 1_000, postedAt: day(0).toISOString(), full: null },
      ],
    }
    const known = { tallyId: "t", videoId: vid(1), title: "Known", thumbnailUrl: null, kind: "long" as const, postedAt: day(29), durationSeconds: 300, views: 8_234_567, likes: 7, comments: 1, detail: "exact" as const, tabPlace: 0, subtitleLines: 120, subtitleLanguages: 2, timestamps: 6, effortReadAt: day(29) }
    const rows = quickRows(quick, [known], at)
    expect(rows.map((row) => [row.videoId, row.detail, row.postedAt.toISOString(), row.durationSeconds, row.views, row.likes])).toEqual([
      // Its exact date and length stay; views never go down, and the quick read's are rounded.
      [vid(1), "exact", day(29).toISOString(), 300, 8_234_567, 7],
      [vid(2), "waiting", day(0).toISOString(), 600, 1_000, null],
    ])
    // A full read's effort facts stay with the video; a new one has none yet.
    expect(rows.map((row) => [row.subtitleLines, row.subtitleLanguages, row.timestamps])).toEqual([
      [120, 2, 6],
      [null, null, null],
    ])
  })

  it("gets only the new videos when asked: each tab until a video the tally has, dating only the new Shorts (Misc 4)", async () => {
    const user = await insertUser(db, { role: "admin" })
    const { id } = await startTally(user.id, { text: CHANNEL, projectId: null }, db)
    await saveTally(user.id, id, db)
    await Promise.all(await startQuickReads(new Date(), db, fakeYtDlp({ longs: 230, shorts: 40 }).run, channelPage))
    await db.update(contentChannelTallyVideos).set({ detail: "exact" }).where(eq(contentChannelTallyVideos.detail, "waiting"))
    const before = await loadTally(user.id, id, db)
    const oldest = before.videos.find((video) => video.id === vid(229))!

    // 3 long videos and 2 Shorts posted since.
    const later = fakeYtDlp({ longs: 230, shorts: 40, newLongs: 3, newShorts: 2 })
    await runTallyAgain(user.id, id, { newOnly: true }, db)
    await Promise.all(await startQuickReads(new Date(), db, later.run, channelPage))
    // One look at the newest 30 of each tab, then the 2 new Shorts read in full to date them, nothing else.
    expect(later.ends).toEqual([30, 30, 30, null, null])
    expect(later.asked.slice(3)).toEqual([2000, 2001].map((n) => `https://www.youtube.com/watch?v=${vid(n)}`))
    const tally = await loadTally(user.id, id, db)
    expect(tally.videos).toHaveLength(275)
    expect(tally.runs.map((run) => run.counted)).toEqual([270, 275])
    // A video this run did not reach is kept as it was, one place further down for each new one above it.
    expect(tally.videos.find((video) => video.id === vid(229))).toEqual(oldest)
    const places = await db.select().from(contentChannelTallyVideos).where(eq(contentChannelTallyVideos.videoId, vid(229)))
    expect(places[0].tabPlace).toBe(232)
    expect(tally.videos.filter((video) => [vid(500), vid(2000)].includes(video.id)).map((video) => video.roughDate)).toEqual([true, false])

    // Refresh everything lists every video again.
    const all = fakeYtDlp({ longs: 230, shorts: 40, newLongs: 3, newShorts: 2 })
    await runTallyAgain(user.id, id, { newOnly: false }, db)
    await Promise.all(await startQuickReads(new Date(), db, all.run, channelPage))
    expect(all.ends.slice(0, 3)).toEqual([5_000, 5_000, 5_000])
    expect((await loadTally(user.id, id, db)).videos).toHaveLength(275)
  })

  it("finds each older video's month by reading a few where the months change, never all of them", async () => {
    const user = await insertUser(db, { role: "admin" })
    const { id } = await startTally(user.id, { text: CHANNEL, projectId: null }, db)
    // 290 long videos a day apart: the newest 200 read in full, the 90 older ones placed by the finder.
    const ytDlp = fakeYtDlp({ longs: 290, shorts: 0 })
    await Promise.all(await startQuickReads(new Date(), db, ytDlp.run, channelPage))
    await db.update(contentChannelTallyVideos).set({ detail: "exact" }).where(eq(contentChannelTallyVideos.detail, "waiting"))
    const before = ytDlp.asked.length
    for (let pass = 0; pass < 100; pass += 1) {
      const asked = ytDlp.asked.length
      await readOneVideoInFull(new Date(), db, ytDlp.run)
      if (ytDlp.asked.length === asked) break
    }
    const reads = ytDlp.asked.length - before
    const tally = await loadTally(user.id, id, db)
    const monthOf = (at: number) => new Date(at).toISOString().slice(0, 7)
    const DAY_MS = 24 * 60 * 60 * 1000
    // Every video now sits in its true month, and only a handful of the 90 were read to get there.
    for (let index = 0; index < 290; index += 1) {
      const video = tally.videos.find((each) => each.id === vid(index))!
      expect(video.monthKnown).toBe(true)
      expect(monthOf(Date.parse(video.postedAt))).toBe(monthOf(Date.now() - (1 + index) * DAY_MS))
    }
    expect(reads).toBeLessThan(30)
  })

  it("leaves a video YouTube will not show rough, and stops the one-by-one read when YouTube refuses the server", async () => {
    const user = await insertUser(db, { role: "admin" })
    const { id } = await startTally(user.id, { text: CHANNEL, projectId: null }, db)
    await Promise.all(await startQuickReads(new Date(), db, fakeYtDlp({ longs: 3, shorts: 0 }).run, channelPage))

    await readOneVideoInFull(new Date(), db, fakeYtDlp({ longs: 3, shorts: 0, missingVideo: vid(0) }).run)
    const [skipped] = await db.select().from(contentChannelTallyVideos).where(eq(contentChannelTallyVideos.videoId, vid(0)))
    // Never asked for again: the month finder steps round it.
    expect(skipped.detail).toBe("skipped")

    await readOneVideoInFull(new Date(), db, fakeYtDlp({ longs: 3, shorts: 0, blocked: true }).run)
    const stopped = await loadTally(user.id, id, db)
    // 3 long videos and no Shorts: the one YouTube would not show counts as done, rough.
    expect(stopped.exact).toEqual({ done: 1, target: 3, stopped: true })
    expect(stopped.readError).toMatch(/Paste a YouTube key/)
    // Stopped until the next run: no more reads.
    const after = fakeYtDlp({ longs: 3, shorts: 0 })
    await readOneVideoInFull(new Date(), db, after.run)
    expect(after.asked).toEqual([])
  })

  it("keeps whether the channel's page shows a Join button, and keeps the last answer when the page can't be read", async () => {
    const user = await insertUser(db, { role: "admin" })
    const { id } = await startTally(user.id, { text: CHANNEL, projectId: null }, db)
    await Promise.all(await startQuickReads(new Date(), db, fakeYtDlp({ longs: 3, shorts: 0 }).run, fakeChannelPage(true)))
    expect((await loadTally(user.id, id, db)).joinButton).toBe(true)

    await runTallyAgain(user.id, id, { newOnly: false }, db)
    await Promise.all(await startQuickReads(new Date(), db, fakeYtDlp({ longs: 3, shorts: 0 }).run, (async () => new Response("", { status: 429 })) as typeof fetch))
    expect((await loadTally(user.id, id, db)).joinButton).toBe(true)
  })

  it("says plainly on the tally when YouTube refuses the quick read", async () => {
    const user = await insertUser(db, { role: "admin" })
    const { id } = await startTally(user.id, { text: "@deskstretch", projectId: null }, db)
    await Promise.all(await startQuickReads(new Date(), db, fakeYtDlp({ longs: 3, shorts: 0, blocked: true }).run, channelPage))
    const tally = await loadTally(user.id, id, db)
    expect(tally).toMatchObject({ reading: false, runs: [] })
    expect(tally.readError).toMatch(/not a bot/)
  })

  it("moves a pasted channel that turns out to be one already saved onto the saved tally", async () => {
    const user = await insertUser(db, { role: "admin" })
    const first = await startTally(user.id, { text: CHANNEL, projectId: null }, db)
    await saveTally(user.id, first.id, db)
    await Promise.all(await startQuickReads(new Date(), db, fakeYtDlp({ longs: 3, shorts: 0 }).run, channelPage))

    // A video link names no channel until it is read.
    const pasted = await startTally(user.id, { text: "https://youtu.be/v0000000000", projectId: null }, db)
    expect(pasted.existing).toBe(false)
    // No Notes card yet: anything typed here would be left behind when the screen moves to the saved channel.
    expect((await loadTally(user.id, pasted.id, db)).notes).toBeNull()
    expect((await loadTally(user.id, first.id, db)).notes).toBe("")
    const ytDlp = fakeYtDlp({ longs: 3, shorts: 0 })
    await Promise.all(await startQuickReads(new Date(), db, ytDlp.run, channelPage))
    expect((await loadTally(user.id, pasted.id, db)).movedTo).toBe(first.id)
    expect((await loadTally(user.id, first.id, db)).runs).toHaveLength(2)
    expect((await listTallies(user.id, db)).map((row) => row.id)).not.toContain(pasted.id)
  })

  it("reads without the key when the key's units for today are used up (Part 41)", async () => {
    vi.stubEnv("VIRAL_YOUTUBE_API_KEY", "test-key")
    const user = await insertUser(db, { role: "admin" })
    await recordYoutubeUnits(10_000, "test", db)
    const youtube = fakeYoutube(channelOf())
    const { id } = await startTally(user.id, { text: "@deskstretch", projectId: null }, db, youtube.fetchFn)
    expect(youtube.calls).toEqual([])
    expect((await loadTally(user.id, id, db)).reading).toBe(true)
  })

  it("fills in old long videos' effort in the background, newest first, on saved tallies alone (Effort, Part 15)", async () => {
    vi.stubEnv("VIRAL_WATCH_ENABLED", "1")
    const subtitleFile = (async () => new Response("WEBVTT\n\n00:00.000 --> 00:01.000\nHi\n\n00:01.000 --> 00:02.000\nThere")) as typeof fetch
    const user = await insertUser(db, { role: "admin" })
    const { id } = await startTally(user.id, { text: CHANNEL, projectId: null }, db)
    const ytDlp = fakeYtDlp({ longs: 3, shorts: 0, subtitles: true })
    await Promise.all(await startQuickReads(new Date(), db, ytDlp.run, channelPage))
    for (let pass = 0; pass < 6; pass += 1) await readOneVideoInFull(new Date(), db, ytDlp.run, subtitleFile)
    // Each video read in full counts its effort as it goes.
    expect((await loadTally(user.id, id, db)).videos.map((video) => [video.subtitleLines, video.subtitleLanguages, video.timestamps])).toEqual([
      [2, 1, 2],
      [2, 1, 2],
      [2, 1, 2],
    ])

    // As if the videos were read before effort was counted.
    await db
      .update(contentChannelTallyVideos)
      .set({ subtitleLines: null, subtitleLanguages: null, timestamps: null, effortReadAt: null })
      .where(eq(contentChannelTallyVideos.tallyId, id))
    const asked = ytDlp.asked.length
    await readOneVideoInFull(new Date(), db, ytDlp.run, subtitleFile)
    expect(ytDlp.asked).toHaveLength(asked)

    await saveTally(user.id, id, db)
    await readOneVideoInFull(new Date(), db, ytDlp.run, subtitleFile)
    expect(ytDlp.asked.at(-1)).toBe(`https://www.youtube.com/watch?v=${vid(0)}`)
    const once = await loadTally(user.id, id, db)
    expect(once.videos.find((video) => video.id === vid(0))).toMatchObject({ subtitleLines: 2, subtitleLanguages: 1, timestamps: 2 })
    expect(once.videos.find((video) => video.id === vid(1))).toMatchObject({ subtitleLines: null, timestamps: null })

    for (let pass = 0; pass < 4; pass += 1) await readOneVideoInFull(new Date(), db, ytDlp.run, subtitleFile)
    const filled = await loadTally(user.id, id, db)
    expect(filled.videos.every((video) => video.subtitleLines === 2)).toBe(true)
    // The newest run's Effort sums keep up, and nothing is read again once every video is known.
    expect(filled.runs.some((run) => run.effort?.known === 3 && run.effort.lines === 6)).toBe(true)
    const done = ytDlp.asked.length
    await readOneVideoInFull(new Date(), db, ytDlp.run, subtitleFile)
    expect(ytDlp.asked).toHaveLength(done)
  })

  it("keeps a video owed when YouTube refuses its subtitle file, and waits for the tally's next run (Effort, Part 15)", async () => {
    vi.stubEnv("VIRAL_WATCH_ENABLED", "1")
    const refused = (async () => new Response("", { status: 429 })) as typeof fetch
    const user = await insertUser(db, { role: "admin" })
    const { id } = await startTally(user.id, { text: CHANNEL, projectId: null }, db)
    await saveTally(user.id, id, db)
    const ytDlp = fakeYtDlp({ longs: 3, shorts: 0, subtitles: true })
    await Promise.all(await startQuickReads(new Date(), db, ytDlp.run, channelPage))
    await readOneVideoInFull(new Date(), db, ytDlp.run, refused)
    const [newest] = await db.select().from(contentChannelTallyVideos).where(eq(contentChannelTallyVideos.videoId, vid(0)))
    // Its numbers and timestamps are kept; the lines are not known and it is still owed a read.
    expect(newest).toMatchObject({ detail: "exact", timestamps: 2, subtitleLanguages: 1, subtitleLines: null, effortReadAt: null })
    const [tally] = await db.select().from(contentChannelTallies).where(eq(contentChannelTallies.id, id))
    expect(tally.readErrorAt).not.toBeNull()
    // Nothing more is asked of YouTube for this tally until it runs again.
    const asked = ytDlp.asked.length
    await readOneVideoInFull(new Date(), db, ytDlp.run, refused)
    expect(ytDlp.asked).toHaveLength(asked)
  })

  it("queues a saved tally's weekly run without the key when none is saved", async () => {
    vi.stubEnv("VIRAL_WATCH_ENABLED", "1")
    const user = await insertUser(db, { role: "admin" })
    const { id } = await startTally(user.id, { text: CHANNEL, projectId: null }, db)
    await saveTally(user.id, id, db)
    await Promise.all(await startQuickReads(new Date(), db, fakeYtDlp({ longs: 3, shorts: 0 }).run, channelPage))
    expect((await loadTally(user.id, id, db)).reading).toBe(false)

    await weeklyTallyTick(new Date(Date.now() + 8 * 24 * 60 * 60 * 1000), db)
    expect((await loadTally(user.id, id, db)).reading).toBe(true)
    // As Get new videos: the worker's read stops at the first video the tally has.
    const [row] = await db.select().from(contentChannelTallies).where(eq(contentChannelTallies.id, id))
    expect(row.readNewOnly).toBe(true)
  })
  it("gives each project the middle video's views over its saved channels, leaving the sample and unsaved tallies out", async () => {
    const user = await insertUser(db, { role: "admin" })
    const other = await insertUser(db, { role: "admin" })
    const at = new Date()
    await db.insert(promoProjects).values({ id: "p-walks", userId: user.id, name: "Walks", createdAt: at, updatedAt: at })
    const tally = (id: string, ownerId: string, over: Partial<typeof contentChannelTallies.$inferInsert> = {}) => ({
      id,
      ownerId,
      channelId: CHANNEL,
      title: id,
      savedAt: at,
      lastRunAt: at,
      createdAt: at,
      updatedAt: at,
      ...over,
    })
    await db
      .insert(contentChannelTallies)
      .values([
        tally("walk-a", user.id, { projectId: "p-walks" }),
        tally("walk-b", user.id, { projectId: "p-walks" }),
        tally("loose", user.id),
        tally("sample", user.id, { isSample: true }),
        tally("unsaved", user.id, { projectId: "p-walks", savedAt: null }),
        tally("theirs", other.id),
      ])
    const videos = (tallyId: string, views: number[]) =>
      views.map((each, index) => ({ tallyId, videoId: `${tallyId}-${index}`, title: "Video", kind: "long" as const, durationSeconds: 600, views: each, postedAt: at }))
    await db
      .insert(contentChannelTallyVideos)
      .values([
        // Walks: 10, 20, 30 and one viral 1,000,000. The middle of four is halfway between 20 and 30.
        ...videos("walk-a", [10, 1_000_000]),
        ...videos("walk-b", [20, 30]),
        ...videos("loose", [7, 9, 11]),
        ...videos("sample", [5_000_000]),
        ...videos("unsaved", [9_000_000, 9_000_000, 9_000_000]),
        ...videos("theirs", [1]),
      ])
    const medians = await projectMedianViews(user.id, db)
    expect(Object.fromEntries(medians.map((row) => [row.projectId ?? "none", row.median]))).toEqual({ "p-walks": 25, none: 9 })
  })
})
