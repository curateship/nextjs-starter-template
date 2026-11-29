import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { contentChannelTallies } from "@/server/content-app/schema"
import {
  deleteTallies,
  listTallies,
  loadTally,
  runTallyAgain,
  saveTally,
  setTallyMoney,
  startTally,
  weeklyTallyTick,
} from "@/server/content-app/channel-tracker/tallies"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"
import { youtubeUnitsUsedToday } from "@/server/viral/youtube-units"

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
    expect(await deleteTallies(other.id, [id], db)).toBe(0)
    expect(await deleteTallies(owner.id, [id], db)).toBe(1)
  })

  it("refuses a link that is not YouTube before spending anything, and a sample's Run again", async () => {
    const user = await insertUser(db, { role: "admin" })
    const youtube = fakeYoutube(channelOf())
    await expect(startTally(user.id, { text: "https://vimeo.com/someone", projectId: null }, db, youtube.fetchFn)).rejects.toThrow("Paste a YouTube channel link")
    expect(youtube.calls).toHaveLength(0)
    const [sample] = await listTallies(user.id, db)
    await expect(runTallyAgain(user.id, sample.id, db, youtube.fetchFn)).rejects.toThrow("This is a sample")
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

    await weeklyTallyTick(later, db, youtube.fetchFn)
    expect((await loadTally(user.id, id, db)).runs).toHaveLength(2)
    const [row] = await db.select().from(contentChannelTallies).where(eq(contentChannelTallies.id, id))
    expect(row.runningSince).toBeNull()
    expect(row.lastRunAt?.getTime()).toBe(later.getTime())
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
