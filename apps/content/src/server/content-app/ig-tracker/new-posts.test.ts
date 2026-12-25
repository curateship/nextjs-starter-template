import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { dailyNewVideosTick, setDailyNewVideos } from "@/server/content-app/channel-tracker/new-videos"
import { contentChannelDailyReads, contentChannelTallies, contentIgSettings, contentIgTallies, contentIgTallyPosts, contentIgTallyRuns } from "@/server/content-app/schema"
import { dailyNewPostsTick, getNewPostsOfProject, listNewPosts, newPostsState, newPostTimes, setDailyNewPosts } from "@/server/content-app/ig-tracker/new-posts"
import { igTrackerTick } from "@/server/content-app/ig-tracker/schedule"
import { saveSignedOutPostsPerDay, spendSignedOut } from "@/server/content-app/ig-tracker/signed-out-way"
import { setIgDailyCheck } from "@/server/content-app/ig-tracker/tallies"
import { runTiktokPhoneRead, tiktokTrackerTick } from "@/server/content-app/ig-tracker/tiktok-read"
import { promoProjects } from "@/server/social/schema"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"

vi.mock("@/server/social/phone-apps/calls", () => ({ tiktokReadAccount: vi.fn(async () => ({ missing: false, followers: 10, following: 1, posts: 1, numbers: [] })) }))

const AT = new Date("2026-12-24T15:00:00Z")
const HOUR = 3_600_000
const DAY = 24 * HOUR

describe("a project's new posts on Instagram and TikTok (Features 18, Part 5)", () => {
  let client: PGlite
  let db: TestDatabase
  let me: string

  beforeEach(async () => {
    ;({ client, db } = await createTestDatabase())
    vi.stubEnv("VIRAL_WATCH_ENABLED", "")
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(AT)
    me = (await insertUser(db, { role: "admin" })).id
    await db.insert(promoProjects).values(["walks", "other"].map((id) => ({ id, userId: me, name: id, createdAt: AT, updatedAt: AT })))
  })
  afterEach(async () => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    await client.close()
  })

  const account = (id: string, over: Partial<typeof contentIgTallies.$inferInsert> = {}) =>
    db.insert(contentIgTallies).values({ id, ownerId: me, projectId: "walks", handle: id, name: `Account ${id}`, savedAt: AT, lastRunAt: new Date(AT.getTime() - 2 * DAY), fillDone: true, createdAt: AT, updatedAt: AT, ...over })
  const post = (tallyId: string, code: string, daysAgo: number, over: Partial<typeof contentIgTallyPosts.$inferInsert> = {}) =>
    db.insert(contentIgTallyPosts).values({ tallyId, code, kind: "reel", caption: `Walk ${code}`, plays: 100, likes: 5, comments: 1, postedAt: new Date(AT.getTime() - daysAgo * DAY), readAt: AT, ...over })
  const row = async (id: string) => (await db.select().from(contentIgTallies).where(eq(contentIgTallies.id, id)))[0]
  /** The tick's own pass, with a page that never answers, so what it starts stays under way until `finish`. */
  const pass = async (at: Date) => void (await igTrackerTick(at, db, async () => async () => new Promise(() => undefined)))
  const finish = (id: string, at: Date) => db.update(contentIgTallies).set({ readJobId: null, readKind: null, lastRunAt: at }).where(eq(contentIgTallies.id, id))
  const state = (network: "instagram" | "tiktok" = "instagram", at = AT) => newPostsState(me, network, "walks", db, at)

  it("lists every account's reels, carousels and photos together, newest first, each network and project its own", async () => {
    await account("a")
    await account("b")
    await account("c")
    await account("sample", { isSample: true })
    await account("unsaved", { savedAt: null })
    await account("elsewhere", { projectId: "other" })
    await account("clips", { network: "tiktok" })
    await post("a", "a1", 3)
    await post("b", "b1", 1, { kind: "photo", plays: null, likes: null, caption: "100% rain" })
    await post("c", "c1", 2, { kind: "carousel", plays: null })
    for (const id of ["sample", "unsaved", "elsewhere", "clips"]) await post(id, `${id}1`, 0)

    const all = await listNewPosts(me, "instagram", "walks", { q: "", limit: 60 }, db)
    expect(all.posts.map((one) => [one.code, one.kind, one.account.handle, one.likes])).toEqual([
      ["b1", "photo", "b", null],
      ["c1", "carousel", "c", 5],
      ["a1", "reel", "a", 5],
    ])
    expect(all.total).toBe(3)
    expect((await listNewPosts(me, "instagram", "walks", { q: "RAIN 0%", limit: 60 }, db)).posts.map((one) => one.code)).toEqual(["b1"])
    expect((await listNewPosts(me, "instagram", "walks", { q: "", limit: 2 }, db)).posts).toHaveLength(2)
    expect((await listNewPosts(me, "tiktok", "walks", { q: "", limit: 60 }, db)).posts.map((one) => one.code)).toEqual(["clips1"])
    const stranger = (await insertUser(db, { role: "admin" })).id
    await expect(listNewPosts(stranger, "instagram", "walks", { q: "", limit: 60 }, db)).rejects.toThrow("That project is gone")
    await expect(newPostTimes(stranger, "a", "a1", db)).rejects.toThrow("That tally is gone")
  })

  it("says when each post's account was read last, and the read before that one", async () => {
    await account("a", { lastRunAt: AT })
    await post("a", "a1", 1)
    for (const daysAgo of [7, 0, 2]) {
      await db.insert(contentIgTallyRuns).values({ id: `r${daysAgo}`, tallyId: "a", ranAt: new Date(AT.getTime() - daysAgo * DAY), kind: "daily", totals: {} as never, profile: {} as never })
    }
    const [only] = (await listNewPosts(me, "instagram", "walks", { q: "", limit: 60 }, db)).posts
    expect([only.account.lastReadAt, only.account.readBeforeAt]).toEqual(["2026-12-24T15:00:00.000Z", "2026-12-22T15:00:00.000Z"])
  })

  it("asks for every account at once and reads them one at a time as daily checks, with background reads off", async () => {
    await account("a", { readError: "It failed.", readErrorAt: AT, readWaitUntil: new Date(AT.getTime() + 7 * DAY) })
    await account("b")
    await account("elsewhere", { projectId: "other" })
    expect((await state()).failed).toEqual(["@a"])
    expect(await getNewPostsOfProject(me, "instagram", "walks", db, AT)).toEqual({ reading: 2, failed: [], daily: null, notes: [] })
    expect((await row("elsewhere")).newPostsWantedAt).toBeNull()

    await pass(AT)
    expect(await row("a")).toMatchObject({ readKind: "daily", newPostsWantedAt: null })
    expect((await row("b")).readKind).toBeNull()
    expect((await state()).reading).toBe(2)
    await finish("a", AT)
    expect((await state()).reading).toBe(1)
    await pass(AT)
    await finish("b", AT)
    await pass(AT)
    expect((await state()).reading).toBe(0)
    expect((await row("elsewhere")).readKind).toBeNull()
  })

  it("does not count or skip an account whose older posts are being filled in", async () => {
    await account("a", { readKind: "fill", readJobId: "w:1" })
    expect((await state()).reading).toBe(0)
    expect((await getNewPostsOfProject(me, "instagram", "walks", db, AT)).reading).toBe(1)
    expect(await row("a")).toMatchObject({ readKind: "fill", newPostsWantedAt: AT })
  })

  it("keeps the accounts left for tomorrow when the day's number runs out, and says how many", async () => {
    await saveSignedOutPostsPerDay(me, 24, db)
    for (const id of ["a", "b", "c"]) await account(id)
    await getNewPostsOfProject(me, "instagram", "walks", db, AT)
    await pass(AT)
    await finish("a", AT)
    await spendSignedOut(me, 14, db, AT)
    // Ten posts are left, too few for one more account.
    await pass(AT)
    expect(await state()).toMatchObject({ reading: 0, notes: ["Today's 24 posts are used up, so 2 accounts wait for tomorrow. The day starts again at midnight UTC."] })
    const tomorrow = new Date("2026-12-25T00:01:00Z")
    await pass(tomorrow)
    expect((await row("b")).readKind).toBe("daily")
    expect(await state("instagram", tomorrow)).toMatchObject({ reading: 2, notes: [] })
  })

  it("says an account waits for the hour Instagram refused, and refuses at once when no day has posts", async () => {
    await account("a")
    await db.insert(contentIgSettings).values({ userId: me, signedOutPausedUntil: new Date(AT.getTime() + HOUR) })
    const { notes, reading } = await getNewPostsOfProject(me, "instagram", "walks", db, AT)
    expect([reading, notes]).toEqual([0, ["Instagram refused to be read, so 1 account waits until it is tried again, within the hour."]])
    await saveSignedOutPostsPerDay(me, 0, db)
    await expect(getNewPostsOfProject(me, "instagram", "walks", db, AT)).rejects.toThrow("There is no Instagram reading account")
    await expect(setDailyNewPosts(me, "instagram", "walks", { minuteOfDay: 480, timeZone: "UTC" }, db, AT)).rejects.toThrow("no posts a day to check with")
  })

  it("names an account that can't be read, and goes on with the rest", async () => {
    await account("a")
    await account("b")
    await getNewPostsOfProject(me, "instagram", "walks", db, AT)
    await pass(AT)
    await db.update(contentIgTallies).set({ readJobId: null, readKind: null, isPrivate: true, readError: "@a is private.", readErrorAt: AT, readWaitUntil: new Date(AT.getTime() + 7 * DAY) }).where(eq(contentIgTallies.id, "a"))
    await pass(AT)
    expect((await row("b")).readKind).toBe("daily")
    expect(await state()).toMatchObject({ reading: 1, failed: ["@a"] })
  })

  it("has a time each day apart from YouTube's on the same project, kept through a clock change", async () => {
    await account("a")
    await db.insert(contentChannelTallies).values({ id: "yt", ownerId: me, projectId: "walks", channelId: `UC${"y".repeat(22)}`, title: "Channel", savedAt: AT, lastRunAt: AT, createdAt: AT, updatedAt: AT })
    const toronto = { minuteOfDay: 450, timeZone: "America/Toronto" }
    const saturday = new Date("2027-03-13T15:00:00Z")
    await setDailyNewVideos(me, "walks", { ...toronto, minuteOfDay: 600 }, db, saturday)
    // 7:30 in Toronto is 12:30 UTC until that night, then 11:30.
    expect((await setDailyNewPosts(me, "instagram", "walks", toronto, db, saturday)).daily?.nextRunAt).toBe("2027-03-14T11:30:00.000Z")
    expect(await db.select().from(contentChannelDailyReads)).toHaveLength(2)

    const sunday = new Date("2027-03-14T11:31:00Z")
    await dailyNewPostsTick("tiktok", sunday, db)
    await dailyNewVideosTick(sunday, db)
    expect((await row("a")).newPostsWantedAt).toBeNull()
    await dailyNewPostsTick("instagram", sunday, db)
    expect((await row("a")).newPostsWantedAt).toEqual(sunday)
    const channel = async () => (await db.select().from(contentChannelTallies))[0].newVideosWantedAt
    expect(await channel()).toBeNull()
    const ten = new Date("2027-03-14T14:01:00Z")
    await dailyNewVideosTick(ten, db)
    expect(await channel()).toEqual(ten)

    const off = await setDailyNewPosts(me, "instagram", "walks", null, db, ten)
    expect(off.daily).toBeNull()
    expect((await db.select().from(contentChannelDailyReads)).map((daily) => daily.tracker)).toEqual(["youtube"])
  })

  it("skips an account its own Daily check read within the day, and one the network said is private", async () => {
    await account("checked", { dailyCheck: true, lastRunAt: new Date(AT.getTime() - 20 * HOUR) })
    await account("stale", { dailyCheck: true, lastRunAt: new Date(AT.getTime() - 25 * HOUR) })
    await account("private", { readError: "@private is private.", readErrorAt: AT, readWaitUntil: new Date(AT.getTime() + 5 * DAY) })
    await account("failed", { readError: "It failed.", readErrorAt: AT, readWaitUntil: new Date(AT.getTime() + HOUR / 2) })
    await setDailyNewPosts(me, "instagram", "walks", { minuteOfDay: 15 * 60 + 1, timeZone: "UTC" }, db, AT)
    const then = new Date(AT.getTime() + 60_000)
    await dailyNewPostsTick("instagram", then, db)
    const wanted = (await db.select().from(contentIgTallies)).filter((one) => one.newPostsWantedAt).map((one) => one.id)
    expect(wanted.sort()).toEqual(["failed", "stale"])
    expect(await state()).toMatchObject({ failed: ["@private"] })
  })

  it("refuses a time each day the day's number can't hold, with the sum, and counts it against Daily check", async () => {
    await saveSignedOutPostsPerDay(me, 36, db)
    for (const id of ["a", "b"]) await account(id)
    for (const id of ["x", "y"]) await account(id, { projectId: "other" })
    await setIgDailyCheck(me, "x", true, db, AT)
    await setIgDailyCheck(me, "a", true, db, AT)
    const at8 = { minuteOfDay: 480, timeZone: "UTC" }
    // Two here and one elsewhere are three, which 36 posts hold: `a` is counted once.
    expect((await setDailyNewPosts(me, "instagram", "walks", at8, db, AT)).daily).not.toBeNull()
    await expect(setIgDailyCheck(me, "y", true, db, AT)).rejects.toThrow("holds 3 daily checks")
    await expect(setDailyNewPosts(me, "instagram", "other", at8, db, AT)).rejects.toThrow(
      "This project's 2 accounts and the 2 read every day already take 48 posts a day, 12 each. The tracker reads 36, which holds 3 accounts."
    )
    // Already on, its time still moves once the project has grown past the number.
    await account("c")
    await account("d")
    expect((await setDailyNewPosts(me, "instagram", "walks", { ...at8, minuteOfDay: 540 }, db, AT)).daily?.minuteOfDay).toBe(540)
    // TikTok has no number to fit in.
    for (const id of ["t1", "t2", "t3", "t4"]) await account(id, { network: "tiktok" })
    expect((await setDailyNewPosts(me, "tiktok", "walks", at8, db, AT)).daily).not.toBeNull()
  })

  it("reads TikTok's with background reads off, and says when only a phone could", async () => {
    await account("clips", { network: "tiktok", name: "Clips" })
    await account("quiet", { network: "tiktok", projectId: "other" })
    await getNewPostsOfProject(me, "tiktok", "walks", db, AT)
    const asked: string[] = []
    const read = await tiktokTrackerTick(AT, db, async (args) => {
      asked.push(args[args.length - 1])
      return JSON.stringify({ entries: [{ id: "7714103616696660001", description: "New one", timestamp: Math.round(AT.getTime() / 1000), view_count: 5 }] })
    })
    await read
    expect(asked).toEqual(["https://www.tiktok.com/@clips"])
    expect((await listNewPosts(me, "tiktok", "walks", { q: "", limit: 60 }, db)).posts.map((one) => one.caption)).toEqual(["New one"])
    expect(await tiktokTrackerTick(AT, db, async () => "{}")).toBeNull()
    expect(await state("tiktok")).toMatchObject({ reading: 0, notes: [] })

    await db.update(contentIgTallies).set({ readKind: "daily", readJobId: "job" }).where(eq(contentIgTallies.id, "clips"))
    await runTiktokPhoneRead({ id: "job", userId: me, payload: { tallyId: "clips", kind: "daily" } } as never, {} as never, db)
    expect((await state("tiktok")).notes).toEqual(["TikTok refused the server, so a phone read @clips. A phone finds no new videos, only new numbers for the ones already here."])
  })
})
