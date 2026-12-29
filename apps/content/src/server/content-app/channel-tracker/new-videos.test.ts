import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  dailyNewVideosTick,
  getNewVideosOfProject,
  listNewVideos,
  newVideoFigures,
  newVideosState,
  setDailyNewVideos,
} from "@/server/content-app/channel-tracker/new-videos"
import { moneyByVideo, videoOutlierTimes } from "@/lib/content-app/channel-tracker/tally"
import { loadTally, wantedNewVideosTick } from "@/server/content-app/channel-tracker/tallies"
import { contentChannelTallies, contentChannelTallyRuns, contentChannelTallyVideos } from "@/server/content-app/schema"
import { promoProjects } from "@/server/social/schema"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"

const AT = new Date("2026-12-24T15:00:00Z")
const channelId = (letter: string) => `UC${letter.repeat(22)}`

describe("a project's new videos in YT Channel Tracker (Misc 10)", () => {
  let client: PGlite
  let db: TestDatabase
  let me: string

  beforeEach(async () => {
    ;({ client, db } = await createTestDatabase())
    vi.stubEnv("VIRAL_YOUTUBE_API_KEY", "")
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    me = (await insertUser(db, { role: "admin" })).id
    await db.insert(promoProjects).values([
      { id: "walks", userId: me, name: "Walks", createdAt: AT, updatedAt: AT },
      { id: "other", userId: me, name: "Other", createdAt: AT, updatedAt: AT },
    ])
  })
  afterEach(async () => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    await client.close()
  })

  const tally = (id: string, over: Partial<typeof contentChannelTallies.$inferInsert> = {}) =>
    db.insert(contentChannelTallies).values({ id, ownerId: me, projectId: "walks", channelId: channelId(id[0]), title: `Channel ${id}`, savedAt: AT, lastRunAt: AT, createdAt: AT, updatedAt: AT, ...over })
  const video = (tallyId: string, videoId: string, daysAgo: number, over: Partial<typeof contentChannelTallyVideos.$inferInsert> = {}) =>
    db.insert(contentChannelTallyVideos).values({ tallyId, videoId, title: `Walk ${videoId}`, kind: "long", durationSeconds: 60, views: 10, postedAt: new Date(AT.getTime() - daysAgo * 86_400_000), ...over })
  const row = async (id: string) => (await db.select().from(contentChannelTallies).where(eq(contentChannelTallies.id, id)))[0]

  it("lists every channel's videos together, newest first, leaving out the sample, unsaved channels and other projects", async () => {
    await tally("a")
    await tally("b")
    await tally("sample", { isSample: true })
    await tally("unsaved", { savedAt: null })
    await tally("elsewhere", { projectId: "other" })
    await tally("loose", { projectId: null })
    await video("a", "a1", 3)
    await video("b", "b1", 1, { detail: "rough" })
    await video("a", "a2", 2, { title: "100% rain" })
    for (const hidden of ["sample", "unsaved", "elsewhere", "loose"]) await video(hidden, `${hidden[0]}x`, 0)

    const all = await listNewVideos(me, "walks", { q: "", limit: 60 }, db)
    expect(all.videos.map((one) => [one.id, one.channel.title, one.roughDate])).toEqual([
      ["b1", "Channel b", true],
      ["a2", "Channel a", false],
      ["a1", "Channel a", false],
    ])
    expect(all.total).toBe(3)
    expect((await listNewVideos(me, "walks", { q: "RAIN 0%", limit: 60 }, db)).videos.map((one) => one.id)).toEqual(["a2"])
    expect((await listNewVideos(me, null, { q: "", limit: 60 }, db)).videos.map((one) => one.id)).toEqual(["lx"])
    const stranger = (await insertUser(db, { role: "admin" })).id
    await expect(listNewVideos(stranger, "walks", { q: "", limit: 60 }, db)).rejects.toThrow("That project is gone")
  })

  it("says when each video's channel was read last, and the read before that one", async () => {
    const run = (tallyId: string, daysAgo: number) =>
      db.insert(contentChannelTallyRuns).values({ id: `${tallyId}${daysAgo}`, tallyId, ranAt: new Date(AT.getTime() - daysAgo * 86_400_000), totals: {} as never, counted: 1, split: "lists", units: 0 })
    await tally("a")
    await tally("b")
    for (const daysAgo of [7, 0, 2]) await run("a", daysAgo)
    await run("b", 0)
    await video("a", "a1", 1)
    await video("b", "b1", 3)
    const all = await listNewVideos(me, "walks", { q: "", limit: 60 }, db)
    expect(all.videos.map((one) => [one.id, one.channel.lastReadAt, one.channel.readBeforeAt])).toEqual([
      ["a1", "2026-12-24T15:00:00.000Z", "2026-12-22T15:00:00.000Z"],
      ["b1", "2026-12-24T15:00:00.000Z", null],
    ])
  })

  it("hands out as many as asked for, and says how many there are", async () => {
    await tally("a")
    for (let n = 0; n < 5; n += 1) await video("a", `v${n}`, n)
    const page = await listNewVideos(me, "walks", { q: "", limit: 2 }, db)
    expect(page.videos.map((one) => one.id)).toEqual(["v0", "v1"])
    expect(page.total).toBe(5)
  })

  it("sorts by any heading over every video, not only the newest handed out, with an unknown length last both ways", async () => {
    await tally("a")
    await tally("b")
    await video("a", "a1", 9, { title: "zebra", views: 900, durationSeconds: 30 })
    await video("a", "a2", 1, { title: "Apple", views: 5, durationSeconds: 0 })
    await video("b", "b1", 2, { title: "banana", views: 50, durationSeconds: 600 })
    const ids = async (sort: "title" | "views" | "length" | "posted", direction: "asc" | "desc", limit = 60) =>
      (await listNewVideos(me, "walks", { q: "", limit, order: { sort, direction } }, db)).videos.map((one) => one.id)
    // The most viewed is the oldest, so sorting the newest one alone would miss it.
    expect(await ids("views", "desc", 1)).toEqual(["a1"])
    expect(await ids("views", "asc")).toEqual(["a2", "b1", "a1"])
    expect(await ids("title", "asc")).toEqual(["a2", "b1", "a1"])
    expect(await ids("title", "desc")).toEqual(["a1", "b1", "a2"])
    expect(await ids("length", "desc")).toEqual(["b1", "a1", "a2"])
    expect(await ids("length", "asc")).toEqual(["a1", "b1", "a2"])
    expect(await ids("posted", "asc")).toEqual(["a1", "b1", "a2"])
  })

  it("filters by channel, kind and time together, and counts only what is left", async () => {
    await tally("a")
    await tally("b")
    await tally("elsewhere", { projectId: "other" })
    await video("a", "a1", 1)
    await video("a", "a2", 2, { kind: "short" })
    await video("a", "a3", 60, { kind: "short" })
    await video("b", "b1", 3, { kind: "short" })
    await video("elsewhere", "e1", 1)
    const found = async (filters: Parameters<typeof listNewVideos>[2]["filters"], limit = 60) => {
      const page = await listNewVideos(me, "walks", { q: "", limit, filters }, db, AT)
      return [page.videos.map((one) => one.id), page.total]
    }
    expect(await found({ channel: "a" })).toEqual([["a1", "a2", "a3"], 3])
    expect(await found({ kind: "short" }, 1)).toEqual([["a2"], 3])
    expect(await found({ since: "month" })).toEqual([["a1", "a2", "b1"], 3])
    expect(await found({ channel: "a", kind: "short", since: "month" })).toEqual([["a2"], 1])
    // Another project's channel shows nothing here.
    expect(await found({ channel: "elsewhere" })).toEqual([[], 0])
  })

  it("works out one video's money and its usual as its channel's tally does, for its owner alone", async () => {
    await tally("a", { longCpm: 4 })
    for (let n = 0; n < 12; n += 1) await video("a", `v${n}`, n, { views: n === 0 ? 9_000_000 : 1_000_000, durationSeconds: 3600 })
    const { videos, money } = await loadTally(me, "a", db)
    const figures = await newVideoFigures(me, "a", "v0", db)
    expect(figures).toEqual({ money: moneyByVideo(videos, money).get("v0"), outlier: videoOutlierTimes(videos).get("v0") })
    expect(figures.money?.dollars).toBeGreaterThan(0)
    expect(figures.outlier).toBeGreaterThan(1)
    expect(await newVideoFigures(me, "a", "dropped", db)).toEqual({ money: null, outlier: null })
    const stranger = (await insertUser(db, { role: "admin" })).id
    await expect(newVideoFigures(stranger, "a", "v0", db)).rejects.toThrow()
  })

  it("asks for every channel in the project, and hands them to the read without a key when none is saved", async () => {
    await tally("a", { readError: "It failed.", readErrorAt: AT })
    await tally("b")
    await tally("elsewhere", { projectId: "other" })
    await tally("sample", { isSample: true })
    expect((await newVideosState(me, "walks", db)).failed).toEqual(["Channel a"])
    expect(await getNewVideosOfProject(me, "walks", db, AT)).toEqual({ reading: 2, failed: [], daily: null })
    expect((await row("elsewhere")).newVideosWantedAt).toBeNull()
    expect((await row("sample")).newVideosWantedAt).toBeNull()

    await wantedNewVideosTick(AT, db)
    // Waiting for the worker now: its new videos alone, and still counted as being read.
    expect(await row("a")).toMatchObject({ newVideosWantedAt: null, readWantedAt: AT, readNewOnly: true })
    expect((await newVideosState(me, "walks", db)).reading).toBe(2)
  })

  it("says so when the project has no channel to read", async () => {
    await tally("sample", { isSample: true })
    await expect(getNewVideosOfProject(me, "walks", db, AT)).rejects.toThrow("No channels to read here yet")
  })

  it("reads with the key a few channels a pass, and one that fails says why without holding up the rest", async () => {
    vi.stubEnv("VIRAL_YOUTUBE_API_KEY", "test-key")
    for (const id of ["a", "b", "c", "d"]) await tally(id)
    await getNewVideosOfProject(me, "walks", db, AT)
    // YouTube knows none of them, so every read ends in the same refusal.
    const nobody = (async () => new Response(JSON.stringify({ items: [] }))) as typeof fetch
    await wantedNewVideosTick(AT, db, nobody)
    expect(await newVideosState(me, "walks", db)).toMatchObject({ reading: 1, failed: ["Channel a", "Channel b", "Channel c"] })
    expect(await row("a")).toMatchObject({ newVideosWantedAt: null, runningSince: null, readError: "YouTube has no channel at that link. Check the address and try again." })
    await wantedNewVideosTick(AT, db, nobody)
    expect(await newVideosState(me, "walks", db)).toMatchObject({ reading: 0, failed: ["Channel a", "Channel b", "Channel c", "Channel d"] })
  })

  it("runs at the time picked each day on that clock, once after being off for days", async () => {
    await tally("a")
    // 15:00 UTC is 10:00 in Toronto, so 7:30 AM is tomorrow's.
    const saved = await setDailyNewVideos(me, "walks", { minuteOfDay: 450, timeZone: "America/Toronto" }, db, AT)
    expect(saved.daily).toEqual({ minuteOfDay: 450, timeZone: "America/Toronto", nextRunAt: "2026-12-25T12:30:00.000Z" })
    await dailyNewVideosTick(AT, db)
    expect((await newVideosState(me, "walks", db)).reading).toBe(0)

    const back = new Date("2026-12-28T20:00:00Z")
    await dailyNewVideosTick(back, db)
    const state = await newVideosState(me, "walks", db)
    expect(state.reading).toBe(1)
    expect(state.daily?.nextRunAt).toBe("2026-12-29T12:30:00.000Z")
  })

  it("runs today when the time picked is the next minute", async () => {
    const saved = await setDailyNewVideos(me, "walks", { minuteOfDay: 960, timeZone: "UTC" }, db, new Date("2026-12-24T15:59:30Z"))
    expect(saved.daily?.nextRunAt).toBe("2026-12-24T16:00:00.000Z")
  })

  it("runs once on the night the clocks skip its time, and once on the night they repeat it", async () => {
    await tally("a")
    const next = async (minuteOfDay: number, set: string, tick: string) => {
      const saved = await setDailyNewVideos(me, "walks", { minuteOfDay, timeZone: "America/Toronto" }, db, new Date(set))
      await dailyNewVideosTick(new Date(tick), db)
      return [saved.daily?.nextRunAt, (await newVideosState(me, "walks", db)).daily?.nextRunAt]
    }
    // 14 March 2027 has no 2:30 AM in Toronto, 7 November 2027 has two 1:30 AMs.
    expect(await next(150, "2027-03-13T12:00:00Z", "2027-03-14T06:30:05Z")).toEqual(["2027-03-14T06:30:00.000Z", "2027-03-15T06:30:00.000Z"])
    expect(await next(90, "2027-11-06T12:00:00Z", "2027-11-07T05:30:05Z")).toEqual(["2027-11-07T05:30:00.000Z", "2027-11-08T06:30:00.000Z"])
  })

  it("keeps one time a project, also for the channels in none, and takes it off", async () => {
    await tally("loose", { projectId: null })
    await setDailyNewVideos(me, null, { minuteOfDay: 60, timeZone: "UTC" }, db, AT)
    const changed = await setDailyNewVideos(me, null, { minuteOfDay: 16 * 60, timeZone: "Nowhere/Place" }, db, AT)
    expect(changed.daily).toEqual({ minuteOfDay: 960, timeZone: "UTC", nextRunAt: "2026-12-24T16:00:00.000Z" })
    expect((await newVideosState(me, "walks", db)).daily).toBeNull()
    expect((await setDailyNewVideos(me, null, null, db, AT)).daily).toBeNull()
    await dailyNewVideosTick(new Date("2026-12-25T16:00:00Z"), db)
    expect((await newVideosState(me, null, db)).reading).toBe(0)
  })
})
