import type { PGlite } from "@electric-sql/pglite"
import { and, eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { createProfile } from "@/server/browser/profiles"
import { setDbForTests } from "@/server/db"
import { customShellNotifications } from "@/server/schema"
import { promoJobs, promoProjects } from "@/server/social/schema"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"

import { contentIgTallies, contentIgTallyPostPlays, contentIgTallyPosts, contentIgTallyRuns } from "../schema"
import type { IgAccountAnswer, IgAccountPost, IgAccountProfile } from "../ig-research/calls"

vi.mock("@/server/browser/session", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/browser/session")>()
  return { ...actual, ensureSession: vi.fn(), stopSession: vi.fn(), touchSession: vi.fn() }
})

vi.mock("@/server/content-app/ig-research/calls", () => ({ igQuickState: vi.fn(), igSearch: vi.fn(), igComments: vi.fn(), igAccount: vi.fn() }))

const session = await import("@/server/browser/session")
const calls = await import("@/server/content-app/ig-research/calls")
const { runOneJob } = await import("@/server/social/runner")
const { addIgReader, listIgReaders, pickIgReader, saveIgTrackerPostsPerDay } = await import("@/server/content-app/ig-research/readers")
const { queueVideoComments } = await import("@/server/viral/comments")
const tallies = await import("./tallies")
const { igTrackerTick } = await import("./schedule")
const { saveSignedOutPostsPerDay } = await import("./signed-out-way")

const readerTarget = { host: "127.0.0.1", port: 7910, token: "reader-key" }
const NOW_SECONDS = Math.floor(Date.now() / 1000)

function post(code: string, overrides: Partial<IgAccountPost> = {}): IgAccountPost {
  return {
    code,
    kind: "reel",
    caption: `A desk stretch ${code}`,
    plays: 10_000,
    likes: 500,
    comments: 20,
    postedSeconds: NOW_SECONDS - 3_600,
    durationSeconds: 20,
    thumbnail: null,
    slides: [],
    pinned: false,
    paid: false,
    sponsors: [],
    coauthors: [],
    soundId: "555",
    soundName: "Calm Loop",
    soundArtist: "Lo Fi Co",
    soundOriginal: false,
    ...overrides,
  }
}

const PROFILE: IgAccountProfile = {
  userPk: "778899",
  handle: "deskfit",
  name: "Desk Fit",
  bio: "Stretches for desks",
  link: "deskfit.example",
  category: "Health/beauty",
  avatar: null,
  followers: 48_000,
  following: 310,
  mediaCount: 140,
  private: false,
}

function answer(overrides: Partial<IgAccountAnswer> = {}): IgAccountAnswer {
  return { profile: PROFILE, posts: [], cursor: null, more: false, viewed: 0, limited: false, missing: false, private: false, ...overrides }
}

/** Ten reels a day apart, newest first, as a first read would bring them. */
const tenReels = Array.from({ length: 10 }, (_, n) => post(`Creel0000${n}`, { postedSeconds: NOW_SECONDS - (n + 1) * 86_400 }))

describe("IG Account Tracker", () => {
  let client: PGlite
  let db: TestDatabase
  let userId: string
  let readerProfileId: string

  beforeEach(async () => {
    vi.clearAllMocks()
    const made = await createTestDatabase()
    client = made.client
    db = made.db
    setDbForTests(db)
    userId = (await insertUser(db, { role: "admin" })).id
    // These are about the reading accounts, so reading with no account is off; `signed-out.test.ts` has those reads.
    await saveSignedOutPostsPerDay(userId, 0, db)
    readerProfileId = await createProfile(userId, { name: "Spare reader" }, db)
    vi.mocked(session.ensureSession).mockImplementation(async (_user, id) => ({ id: `session-${id}`, profileId: id, target: readerTarget }) as never)
    vi.mocked(calls.igQuickState).mockResolvedValue({ checked: true, handle: "spare.reader", blocked: false, reason: "" })
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    await client.close()
  })

  async function runJobs(times = 1) {
    for (let turn = 0; turn < times; turn += 1) await runOneJob(`claim-${turn}`, db)
  }

  async function firstRead(text = "@DeskFit") {
    await addIgReader(userId, readerProfileId, db)
    const made = await tallies.startIgTallies(userId, { text, projectId: null }, db)
    vi.mocked(calls.igAccount).mockResolvedValueOnce(answer({ posts: tenReels, cursor: "K1", more: true, viewed: 10 }))
    await runJobs()
    return made.id as string
  }

  it("makes the tally and still says why when there is no reading account", async () => {
    const made = await tallies.startIgTallies(userId, { text: "instagram.com/deskfit", projectId: null }, db)
    expect(made.refused).toContain("the ⋮ of Projects, under Behaviour")
    const view = await tallies.loadIgTally(userId, made.id as string, db)
    expect(view).toMatchObject({ handle: "deskfit", saved: false, reading: false })
    expect(view.readError).toContain("no Instagram reading account")
  })

  it("reads the profile and the newest 100 on a first read, out of the tracker's share of the day", async () => {
    const id = await firstRead()
    expect(calls.igAccount).toHaveBeenCalledWith(readerTarget, {
      handle: "deskfit",
      userPk: null,
      withProfile: true,
      mode: "newest",
      max: 100,
      min: 0,
      known: [],
      cursor: null,
    })
    const view = await tallies.loadIgTally(userId, id, db)
    expect(view).toMatchObject({ name: "Desk Fit", followers: 48_000, mediaCount: 140, userPk: "778899", reading: false, readError: null })
    expect(view.posts).toHaveLength(10)
    expect(view.runs).toHaveLength(1)
    expect(view.runs[0]).toMatchObject({ kind: "first", followers: 48_000, postsRead: 10 })
    expect(view.runs[0].totals.reel.posts).toBe(10)
    // 10 of 140 read; the older ones wait for the filling-in, which starts where this read ended.
    expect(view.fill).toMatchObject({ read: 10, total: 140, done: false })
    const [row] = await db.select().from(contentIgTallies).where(eq(contentIgTallies.id, id))
    expect(row).toMatchObject({ fillCursor: "K1", fillDone: false })
    const [reader] = await listIgReaders(userId, db)
    expect(reader).toMatchObject({ postsToday: 10, trackerToday: 10, postsPerDay: 200, trackerPerDay: 100 })
  })

  it("keeps the tracker inside its share: used up, it rests while IG Research still reads", async () => {
    await saveIgTrackerPostsPerDay(userId, 10, db)
    await firstRead()
    // The read was given no more than the tracker's 10.
    expect(vi.mocked(calls.igAccount).mock.calls[0][1].max).toBe(10)
    await expect(pickIgReader(userId, db, new Date(), "tracker")).rejects.toThrow("can't read any more today")
    await expect(pickIgReader(userId, db, new Date(), "research")).resolves.toMatchObject({ postsLeft: 190 })
    const refused = await tallies.startIgTallies(userId, { text: "@posturelab", projectId: null }, db)
    expect(refused.refused).toContain("IG Account Tracker's 10 posts")
  })

  it("refuses a tracker number over the whole day", async () => {
    await expect(saveIgTrackerPostsPerDay(userId, 201, db)).rejects.toThrow("from 0 to 200")
  })

  it("runs again with the posts it knows, keeps hidden counts, and records each post's plays at the run", async () => {
    const id = await firstRead()
    await tallies.saveIgTally(userId, id, db)
    await tallies.runIgTallyAgain(userId, id, db)
    vi.mocked(calls.igAccount).mockResolvedValueOnce(
      answer({ profile: { ...PROFILE, followers: 49_000, link: "shop.example" }, posts: [post("Cnew00001"), post("Creel00000", { plays: 15_000, likes: null })], viewed: 2 })
    )
    await runJobs()
    const args = vi.mocked(calls.igAccount).mock.calls[1][1]
    expect(args).toMatchObject({ withProfile: true, mode: "newest", min: 24, userPk: "778899" })
    expect(args.known).toHaveLength(10)
    const [kept] = await db.select().from(contentIgTallyPosts).where(and(eq(contentIgTallyPosts.tallyId, id), eq(contentIgTallyPosts.code, "Creel00000")))
    // Likes hidden this time keep the last read's; the plays move on.
    expect(kept).toMatchObject({ plays: 15_000, likes: 500 })
    const reads = await tallies.loadIgPostReads(userId, id, "Creel00000", db)
    expect(reads.map((read) => read.plays)).toEqual([10_000, 15_000])
    const view = await tallies.loadIgTally(userId, id, db)
    expect(view.runs.map((run) => run.kind)).toEqual(["first", "again"])
    expect(view.link).toBe("shop.example")
  })

  it("keeps the account's pin, a pinned post and the notes through a read, apart from the profile's own pin", async () => {
    const id = await firstRead()
    await tallies.saveIgTally(userId, id, db)
    const notes = JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Films at night" }] }] })
    await tallies.pinIgTally(userId, id, true, db)
    await tallies.pinIgPost(userId, id, "Creel00003", true, db)
    const changedAt = async () => (await db.select({ at: contentIgTallies.updatedAt }).from(contentIgTallies).where(eq(contentIgTallies.id, id)))[0].at
    const before = await changedAt()
    await tallies.setIgTallyNotes(userId, id, notes, db)
    // The TikTok reader takes the account changed longest ago, and frees a read stuck that long, so notes must not count.
    expect(await changedAt()).toEqual(before)
    await tallies.runIgTallyAgain(userId, id, db)
    vi.mocked(calls.igAccount).mockResolvedValueOnce(answer({ posts: [post("Creel00000", { pinned: true }), post("Creel00003")], viewed: 2 }))
    await runJobs()

    const view = await tallies.loadIgTally(userId, id, db)
    expect(view).toMatchObject({ pinnedPosts: ["Creel00003"], notes })
    expect(view.posts.filter((each) => each.pinned).map((each) => each.code)).toEqual(["Creel00000"])
    expect((await tallies.listIgTallies(userId, db)).find((row) => row.id === id)).toMatchObject({ pinned: true, notes })

    const other = (await insertUser(db, { role: "admin" })).id
    await expect(tallies.pinIgTally(other, id, false, db)).rejects.toThrow("That tally is gone")
    await expect(tallies.pinIgPost(other, id, "Creel00003", false, db)).rejects.toThrow("That tally is gone")
    await expect(tallies.setIgTallyNotes(other, id, "", db)).rejects.toThrow("That tally is gone")
    await expect(tallies.pinIgPost(userId, id, "Cnosuch00", true, db)).rejects.toThrow("not in this tally")
  })

  it("rings the bell once for a new outlier found by a weekly run", async () => {
    vi.stubEnv("VIRAL_WATCH_ENABLED", "1")
    const id = await firstRead()
    await tallies.saveIgTally(userId, id, db)
    await db.update(contentIgTallies).set({ weeklyRunAt: new Date(Date.now() - 8 * 86_400_000) }).where(eq(contentIgTallies.id, id))
    await igTrackerTick(new Date(), db)
    // Five times the usual 10,000 plays.
    vi.mocked(calls.igAccount).mockResolvedValueOnce(answer({ posts: [post("Chit00001", { plays: 50_000 })], viewed: 1 }))
    await runJobs()
    const [run] = await db.select().from(contentIgTallyRuns).where(and(eq(contentIgTallyRuns.tallyId, id), eq(contentIgTallyRuns.kind, "weekly")))
    expect(run).toBeTruthy()
    const notices = await db.select().from(customShellNotifications).where(eq(customShellNotifications.recipientUserId, userId))
    expect(notices.map((notice) => notice.message)).toEqual(["New outlier from @deskfit"])
    const [hit] = await db.select().from(contentIgTallyPosts).where(eq(contentIgTallyPosts.code, "Chit00001"))
    expect(hit.outlierRungAt).not.toBeNull()
  })

  it("fills in older posts from the saved page key, until the oldest is read", async () => {
    vi.stubEnv("VIRAL_WATCH_ENABLED", "1")
    const id = await firstRead()
    await tallies.saveIgTally(userId, id, db)
    await igTrackerTick(new Date(), db)
    vi.mocked(calls.igAccount).mockResolvedValueOnce(answer({ profile: null, posts: [post("Cold00001", { kind: "photo", plays: null })], cursor: null, more: false, viewed: 1 }))
    await runJobs()
    expect(vi.mocked(calls.igAccount).mock.calls[1][1]).toMatchObject({ withProfile: false, mode: "older", cursor: "K1", max: 60 })
    const [row] = await db.select().from(contentIgTallies).where(eq(contentIgTallies.id, id))
    expect(row).toMatchObject({ fillDone: true, fillCursor: null, readJobId: null })
    // Filling in is no run.
    expect(await db.select().from(contentIgTallyRuns).where(eq(contentIgTallyRuns.tallyId, id))).toHaveLength(1)
    expect((await db.select().from(contentIgTallyPostPlays).where(eq(contentIgTallyPostPlays.code, "Cold00001"))).length).toBe(0)
  })

  it("says so when Instagram has no such account, or it is private", async () => {
    await addIgReader(userId, readerProfileId, db)
    const missing = await tallies.startIgTallies(userId, { text: "@nobody.here", projectId: null }, db)
    vi.mocked(calls.igAccount).mockResolvedValueOnce(answer({ profile: null, missing: true }))
    await runJobs()
    expect((await tallies.loadIgTally(userId, missing.id as string, db)).readError).toBe("Instagram has no account at @nobody.here. Check the handle and tally it again.")
    const shut = await tallies.startIgTallies(userId, { text: "@shut.away", projectId: null }, db)
    vi.mocked(calls.igAccount).mockResolvedValueOnce(answer({ profile: { ...PROFILE, handle: "shut.away", private: true }, private: true, viewed: 0 }))
    await runJobs()
    const view = await tallies.loadIgTally(userId, shut.id as string, db)
    expect(view).toMatchObject({ isPrivate: true, runs: [] })
    expect(view.readError).toContain("is private")
  })

  it("leaves an account Instagram said is missing alone for a week, not every hour", async () => {
    await addIgReader(userId, readerProfileId, db)
    await tallies.startIgTallies(userId, { text: "@one\n@two", projectId: null }, db)
    await igTrackerTick(new Date(), db)
    vi.mocked(calls.igAccount).mockResolvedValueOnce(answer({ profile: null, missing: true }))
    await runJobs()
    const queued = () => db.select().from(promoJobs).where(and(eq(promoJobs.kind, "ig_account"), eq(promoJobs.status, "queued")))
    // Two hours on, the tick reads the other account, not the missing one again.
    await igTrackerTick(new Date(Date.now() + 2 * 60 * 60 * 1000), db)
    const [next] = await queued()
    expect(next.payload).toMatchObject({ kind: "first" })
    const [two] = await db.select().from(contentIgTallies).where(eq(contentIgTallies.handle, "two"))
    expect(next.payload.tallyId).toBe(two.id)
    // The missing one waits about a week; Run again pressed would read it at once.
    const [one] = await db.select().from(contentIgTallies).where(eq(contentIgTallies.handle, "one"))
    expect(one.readWaitUntil?.getTime()).toBeGreaterThan(Date.now() + 6 * 24 * 60 * 60 * 1000)
  })

  it("saves several at once to wait their turn, read one at a time even with background reads off", async () => {
    await addIgReader(userId, readerProfileId, db)
    const made = await tallies.startIgTallies(userId, { text: "@one\n@two, three", projectId: null }, db)
    expect(made).toMatchObject({ id: null, added: 3, existing: 0, refused: null })
    expect(await db.select().from(promoJobs)).toHaveLength(0)
    await igTrackerTick(new Date(), db)
    await igTrackerTick(new Date(), db)
    const jobs = await db.select().from(promoJobs).where(eq(promoJobs.kind, "ig_account"))
    expect(jobs).toHaveLength(1)
    const list = await tallies.listIgTallies(userId, db)
    expect(list.filter((row) => !row.isSample).map((row) => [row.handle, row.reading])).toEqual([
      ["one", true],
      ["two", false],
      ["three", false],
    ])
  })

  it("lets go of a tally whose read ended without writing, with the job's words", async () => {
    await addIgReader(userId, readerProfileId, db)
    const made = await tallies.startIgTallies(userId, { text: "@deskfit", projectId: null }, db)
    await db.update(promoJobs).set({ status: "failed", lastError: "The browser program stopped." })
    await igTrackerTick(new Date(), db)
    const view = await tallies.loadIgTally(userId, made.id as string, db)
    expect(view).toMatchObject({ reading: false, readError: "The browser program stopped." })
  })

  it("holds as many daily checks as the tracker's number covers, 12 posts each", async () => {
    await addIgReader(userId, readerProfileId, db)
    await saveIgTrackerPostsPerDay(userId, 24, db)
    const made = await tallies.startIgTallies(userId, { text: "@a1\n@a2\n@a3", projectId: null }, db)
    expect(made.added).toBe(3)
    const ids = (await tallies.listIgTallies(userId, db)).filter((row) => !row.isSample).map((row) => row.id)
    await tallies.setIgDailyCheck(userId, ids[0], true, db)
    await tallies.setIgDailyCheck(userId, ids[1], true, db)
    await expect(tallies.setIgDailyCheck(userId, ids[2], true, db)).rejects.toThrow("holds 2 daily checks")
  })

  it("opens the saved tally from IG Research without reading it again", async () => {
    const id = await firstRead()
    await tallies.saveIgTally(userId, id, db)
    const tracked = await tallies.trackIgAccount(userId, { handle: "deskfit", projectId: null }, db)
    expect(tracked).toEqual({ id, refused: null })
    expect(await db.select().from(promoJobs).where(eq(promoJobs.status, "queued"))).toHaveLength(0)
  })

  it("counts comments asked for from the tracker against the tracker's share", async () => {
    await addIgReader(userId, readerProfileId, db)
    await queueVideoComments(userId, "", { platform: "instagram", platformVideoId: "Creel00000", sample: false }, db, "tracker")
    vi.mocked(calls.igComments).mockResolvedValue({ comments: [], off: false, viewed: 1, limited: false })
    await runJobs()
    const [reader] = await listIgReaders(userId, db)
    expect(reader).toMatchObject({ postsToday: 1, trackerToday: 1 })
  })

  it("gives each person one made-up sample, never read, with four weekly runs", async () => {
    const [sample] = await tallies.listIgTallies(userId, db)
    expect(sample).toMatchObject({ isSample: true, name: "Sample: Desk Stretch Daily", runs: 4 })
    expect(sample.followersWeek).toBe(1_500)
    expect(sample.followersSince).not.toBeNull()
    await expect(tallies.runIgTallyAgain(userId, sample.id, db)).rejects.toThrow("sample")
    await tallies.deleteIgTallies(userId, [sample.id], db)
    expect(await tallies.listIgTallies(userId, db)).toEqual([])
  })
  it("gives each project the middle reel's views over its saved accounts, leaving carousels, hidden views, the sample and unsaved tallies out", async () => {
    const at = new Date()
    const other = (await insertUser(db, { role: "admin" })).id
    await db.insert(promoProjects).values({ id: "p-desk", userId, name: "Desk", createdAt: at, updatedAt: at })
    const tally = (id: string, ownerId: string, over: Partial<typeof contentIgTallies.$inferInsert> = {}) => ({ id, ownerId, handle: id, savedAt: at, createdAt: at, updatedAt: at, ...over })
    await db
      .insert(contentIgTallies)
      .values([
        tally("desk-a", userId, { projectId: "p-desk" }),
        tally("desk-b", userId, { projectId: "p-desk" }),
        tally("loose", userId),
        tally("sample", userId, { isSample: true }),
        tally("unsaved", userId, { projectId: "p-desk", savedAt: null }),
        tally("theirs", other),
      ])
    const post = (tallyId: string, n: number, kind: "reel" | "carousel", plays: number | null) => ({ tallyId, code: `${tallyId}-${n}`.slice(0, 20), kind, plays, postedAt: at, readAt: at })
    await db
      .insert(contentIgTallyPosts)
      .values([
        // Desk's reels: 10, 20, 30 and one viral 1,000,000; the middle of four is halfway between 20 and 30.
        post("desk-a", 1, "reel", 10),
        post("desk-a", 2, "reel", 1_000_000),
        post("desk-b", 1, "reel", 20),
        post("desk-b", 2, "reel", 30),
        // A carousel has no views, and a reel whose views are hidden counts for nothing.
        post("desk-b", 3, "carousel", null),
        post("desk-b", 4, "reel", null),
        post("loose", 1, "reel", 7),
        post("loose", 2, "reel", 9),
        post("loose", 3, "reel", 11),
        post("sample", 1, "reel", 5_000_000),
        post("unsaved", 1, "reel", 9_000_000),
        post("theirs", 1, "reel", 1),
      ])
    const medians = await tallies.projectIgMedianViews(userId, db)
    expect(Object.fromEntries(medians.map((row) => [row.projectId ?? "none", row.median]))).toEqual({ "p-desk": 25, none: 9 })
  })
})
