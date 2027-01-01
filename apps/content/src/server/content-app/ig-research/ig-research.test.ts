import type { PGlite } from "@electric-sql/pglite"
import { and, eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { uuid } from "@/server/auth/security"
import { createProfile } from "@/server/browser/profiles"
import { setDbForTests } from "@/server/db"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"
import { promoAccounts, promoJobs, promoProjects } from "@/server/social/schema"
import { viralChannelUsual, viralProjectKeywords, viralProjectResults, viralProjects, viralVaultItems, viralVideoComments } from "@/server/viral/schema"

import { contentIgReaders } from "../schema"
import type { IgFind } from "./calls"

vi.mock("@/server/browser/session", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/browser/session")>()
  return { ...actual, ensureSession: vi.fn(), stopSession: vi.fn(), touchSession: vi.fn() }
})

vi.mock("./calls", () => ({ igQuickState: vi.fn(), igSearch: vi.fn(), igComments: vi.fn() }))

// The topic match asks an AI; these tests are about reading, so it answers nothing.
vi.mock("@/server/viral/topic-match", () => ({ matchTopics: async () => 0 }))

const session = await import("@/server/browser/session")
const calls = await import("./calls")
const { runOneJob } = await import("@/server/social/runner")
const { createProject } = await import("@/server/social/projects")
const { adoptLooseParts, ensureProjectParts } = await import("@/server/content-app/projects")
const { addIgReader, listIgReaders, pickIgReader, saveIgPostsPerDay, saveIgTrackerPostsPerDay, igPostsLeftToday } = await import("./readers")
const { createResearchProject, listResearchProjects, pinResearchProject, saveResearchSettings } = await import("./projects")
const { ensureSampleResearch } = await import("./sample")
const { queueViralSearch } = await import("@/server/viral/project-search")
const { addViralKeyword, deleteViralProjects } = await import("@/server/viral/projects")
const { loadViralProjectScreen } = await import("@/server/viral/project-view")
const { queueVideoComments, loadVideoComments } = await import("@/server/viral/comments")
const { dailyRecheckTick } = await import("@/server/viral/daily-checks")
const { addSearcher } = await import("@/server/social/x/searchers")

const readerTarget = { host: "127.0.0.1", port: 7910, token: "reader-key" }

/** One post as the routine answers it, with what a test cares about set. */
function find(overrides: Partial<IgFind> & { code: string }): IgFind {
  return {
    kind: "reel",
    position: 0,
    caption: `A desk stretch ${overrides.code}\n#deskstretch`,
    handle: "deskfit",
    name: "Desk Fit",
    followers: 48_000,
    plays: 100_000,
    likes: 4_000,
    comments: 90,
    postedSeconds: Math.floor(Date.now() / 1000) - 3_600,
    durationSeconds: 20,
    thumbnail: "https://scontent.cdninstagram.com/a.jpg",
    slides: [],
    soundId: "555",
    soundName: "Calm Loop",
    soundArtist: "Lo Fi Co",
    soundOriginal: false,
    ...overrides,
  }
}

function signedIn() {
  vi.mocked(calls.igQuickState).mockResolvedValue({ checked: true, handle: "spare.reader", blocked: false, reason: "" })
}

describe("IG Research", () => {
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
    readerProfileId = await createProfile(userId, { name: "Spare reader" }, db)
    vi.mocked(session.ensureSession).mockImplementation(async (_user, id) => ({ id: `session-${id}`, profileId: id, target: readerTarget }) as never)
    signedIn()
  })

  afterEach(async () => {
    // A failed assertion never leaves background reads switched on for the next test.
    vi.unstubAllEnvs()
    await client.close()
  })

  async function runJobs(times = 1) {
    for (let turn = 0; turn < times; turn += 1) await runOneJob(`claim-${turn}`, db)
  }

  it("makes a research project with its keywords split, cleaned and filed, never a Content project", async () => {
    const contentProjectId = await createProject(userId, "Desk workouts", db)
    const made = await createResearchProject(userId, { name: "Stretches", keywords: "desk stretches\n#MealPrep, @DeskFit, desk stretches", contentProjectId }, db)
    const keywords = await db.select().from(viralProjectKeywords).where(eq(viralProjectKeywords.projectId, made.id))
    expect(keywords.map((row) => row.keyword).sort()).toEqual(["#mealprep", "@deskfit", "desk stretches"])
    // A research row has no Content project of its own: it is never adopted as one.
    expect(await adoptLooseParts(userId, db)).not.toContain(made.id)
    const [row] = await listResearchProjects(userId, db)
    expect(row).toMatchObject({ id: made.id, contentProjectId, contentProjectName: "Desk workouts", keywords: 3 })
  })

  it("pins a research project for its owner alone", async () => {
    const { id } = await createResearchProject(userId, { name: "Stretches", keywords: "desk stretches", contentProjectId: null }, db)
    const pinned = async () => (await listResearchProjects(userId, db)).find((row) => row.id === id)?.pinned
    expect(await pinned()).toBe(false)
    await pinResearchProject(userId, id, true, db)
    expect(await pinned()).toBe(true)
    const other = (await insertUser(db, { role: "admin" })).id
    await expect(pinResearchProject(other, id, false, db)).rejects.toThrow()
    await pinResearchProject(userId, id, false, db)
    expect(await pinned()).toBe(false)
  })

  it("refuses a keyword that is no hashtag or handle, so nothing is half made", async () => {
    await expect(createResearchProject(userId, { name: "Bad", keywords: "#two words", contentProjectId: null }, db)).rejects.toThrow("is not a hashtag")
    expect(await listResearchProjects(userId, db)).toEqual([])
  })

  it("refuses to read with no reading account, saying where to add one", async () => {
    const made = await createResearchProject(userId, { name: "Stretches", keywords: "desk stretches", contentProjectId: null }, db)
    await expect(queueViralSearch(userId, made.id, undefined, db)).rejects.toThrow("the ⋮ of Projects, under Behaviour")
  })

  it("keeps a profile that posts, or searches X, out of the reading accounts, and the other way round", async () => {
    await db.insert(promoAccounts).values({ id: uuid(), userId, platform: "reddit", profileId: readerProfileId, handle: "sam", createdAt: new Date(), updatedAt: new Date() } as never)
    await expect(addIgReader(userId, readerProfileId, db)).rejects.toThrow("holds an account that posts")
    const xProfile = await createProfile(userId, { name: "X scout" }, db)
    await addSearcher(userId, xProfile, db)
    await expect(addIgReader(userId, xProfile, db)).rejects.toThrow("already searches X")
    const igProfile = await createProfile(userId, { name: "IG reader" }, db)
    await addIgReader(userId, igProfile, db)
    await expect(addSearcher(userId, igProfile, db)).rejects.toThrow("already reads Instagram")
  })

  it("reads a keyword on a reading account and writes its reels with their sound, counting the posts shown", async () => {
    await addIgReader(userId, readerProfileId, db)
    const made = await createResearchProject(userId, { name: "Stretches", keywords: "desk stretches", contentProjectId: null }, db)
    await queueViralSearch(userId, made.id, undefined, db)
    vi.mocked(calls.igSearch).mockResolvedValue({ finds: [find({ code: "Caaa11111" }), find({ code: "Cbbb11111", kind: "carousel", slides: ["https://x/1.jpg"], plays: null, soundId: null, soundName: null, soundArtist: null })], viewed: 3, limited: false, missing: false })
    await runJobs()

    expect(calls.igSearch).toHaveBeenCalledWith(readerTarget, { kind: "word", value: "desk stretches", max: 30 })
    const rows = await db.select().from(viralProjectResults).where(eq(viralProjectResults.projectId, made.id))
    expect(rows.map((row) => [row.platformVideoId, row.kind, row.soundName, row.channelId]).sort()).toEqual([
      ["Caaa11111", "reel", "Calm Loop", "@deskfit"],
      ["Cbbb11111", "carousel", null, "@deskfit"],
    ])
    const [keyword] = await db.select().from(viralProjectKeywords).where(eq(viralProjectKeywords.projectId, made.id))
    expect(keyword.status).toBe("done")
    const [reader] = await listIgReaders(userId, db)
    expect(reader.postsToday).toBe(3)
    const screen = await loadViralProjectScreen(userId, made.id)
    expect(screen.videos.find((video) => video.platformVideoId === "Caaa11111")?.sound).toMatchObject({ name: "Calm Loop", original: false })
  })

  it("reads a #hashtag as a hashtag and an @creator as a creator, whose reels become their usual", async () => {
    await addIgReader(userId, readerProfileId, db)
    const made = await createResearchProject(userId, { name: "Stretches", keywords: "#deskstretch\n@deskfit", contentProjectId: null }, db)
    vi.mocked(calls.igSearch).mockImplementation(async (_target, args) => ({
      finds: args.kind === "creator" ? Array.from({ length: 6 }, (_, n) => find({ code: `Ccre1111${n}`, plays: 1_000 * (n + 1) })) : [find({ code: "Chas11111" })],
      viewed: 6,
      limited: false,
      missing: false,
    }))
    await queueViralSearch(userId, made.id, undefined, db)
    await runJobs(2)
    expect(vi.mocked(calls.igSearch).mock.calls.map(([, args]) => [args.kind, args.value, args.max]).sort()).toEqual([
      ["creator", "deskfit", 12],
      ["hashtag", "deskstretch", 30],
    ])
    const [usual] = await db.select().from(viralChannelUsual).where(eq(viralChannelUsual.channelId, "@deskfit"))
    expect(usual.sampleSize).toBe(6)
  })

  it("says so on the keyword when Instagram has no such creator", async () => {
    await addIgReader(userId, readerProfileId, db)
    const made = await createResearchProject(userId, { name: "Stretches", keywords: "@nobody.here", contentProjectId: null }, db)
    await queueViralSearch(userId, made.id, undefined, db)
    vi.mocked(calls.igSearch).mockResolvedValue({ finds: [], viewed: 0, limited: false, missing: true })
    await runJobs()
    const [keyword] = await db.select().from(viralProjectKeywords).where(eq(viralProjectKeywords.projectId, made.id))
    expect(keyword).toMatchObject({ status: "failed", error: "Instagram has no account @nobody.here. Check the handle." })
  })

  it("stops a reading account for the day when Instagram asks it to wait, keeping nothing read then", async () => {
    await addIgReader(userId, readerProfileId, db)
    const made = await createResearchProject(userId, { name: "Stretches", keywords: "desk stretches", contentProjectId: null }, db)
    await queueViralSearch(userId, made.id, undefined, db)
    vi.mocked(calls.igSearch).mockResolvedValue({ finds: [find({ code: "Caaa11111" })], viewed: 0, limited: true, missing: false })
    await runJobs()
    expect(await db.select().from(viralProjectResults)).toEqual([])
    const [reader] = await listIgReaders(userId, db)
    expect(reader.stoppedReason).toContain("asked it to wait")
    const [keyword] = await db.select().from(viralProjectKeywords).where(eq(viralProjectKeywords.projectId, made.id))
    expect(keyword.status).toBe("queued")
    const [job] = await db.select().from(promoJobs).where(eq(promoJobs.kind, "ig_search"))
    expect(job.status).toBe("queued")
  })

  it("stops a reading account signed in as an account that posts, before it reads anything", async () => {
    await addIgReader(userId, readerProfileId, db)
    await db.insert(promoAccounts).values({ id: uuid(), userId, platform: "instagram", handle: "spare.reader", createdAt: new Date(), updatedAt: new Date() } as never)
    const made = await createResearchProject(userId, { name: "Stretches", keywords: "desk stretches", contentProjectId: null }, db)
    await queueViralSearch(userId, made.id, undefined, db)
    await runJobs()
    expect(calls.igSearch).not.toHaveBeenCalled()
    const [reader] = await listIgReaders(userId, db)
    expect(reader.stoppedReason).toContain("one of your accounts that posts")
  })

  it("rests a reading account at its day's posts and picks the one with the fewest seen", async () => {
    await saveIgPostsPerDay(userId, 20, db)
    // IG Account Tracker's share comes out of the day (`ig-account-tracker.md`); at 0, IG Research has all 20.
    await saveIgTrackerPostsPerDay(userId, 0, db)
    await addIgReader(userId, readerProfileId, db)
    const second = await createProfile(userId, { name: "Second reader" }, db)
    await addIgReader(userId, second, db)
    await db.update(contentIgReaders).set({ views: 20, viewsOn: new Date().toISOString().slice(0, 10) }).where(eq(contentIgReaders.profileId, readerProfileId))
    expect((await pickIgReader(userId, db)).profileId).toBe(second)
    expect((await igPostsLeftToday(userId, db)).left).toBe(20)
  })

  it("reads a post's comments only on a press, and keeps them for a day", async () => {
    await addIgReader(userId, readerProfileId, db)
    const made = await createResearchProject(userId, { name: "Stretches", keywords: "", contentProjectId: null }, db)
    const post = { platform: "instagram", platformVideoId: "Caaa11111", sample: false }
    expect(await loadVideoComments(userId, post, db)).toEqual({ state: "unread" })
    expect(await queueVideoComments(userId, made.id, post, db)).toEqual({ state: "reading" })
    expect(await loadVideoComments(userId, post, db)).toEqual({ state: "reading" })
    vi.mocked(calls.igComments).mockResolvedValue({ comments: [{ id: "1", handle: "sam", text: "Saved this", likes: 40, postedSeconds: null }], off: false, viewed: 1, limited: false })
    await runJobs()
    expect(calls.igComments).toHaveBeenCalledWith(readerTarget, { code: "Caaa11111", max: 20 })
    const [kept] = await db.select().from(viralVideoComments).where(and(eq(viralVideoComments.platform, "instagram"), eq(viralVideoComments.platformVideoId, "Caaa11111")))
    expect(kept.comments).toEqual([{ author: "@sam", text: "Saved this", likes: 40, postedAt: null }])
    expect((await loadVideoComments(userId, post, db)).state).toBe("ready")
  })

  it("leaves the re-check off while 60 posts would not be left for pressed searches", async () => {
    vi.stubEnv("VIRAL_WATCH_ENABLED", "1")
    await saveIgPostsPerDay(userId, 80, db)
    await addIgReader(userId, readerProfileId, db)
    await createResearchProject(userId, { name: "Stretches", keywords: "desk stretches", contentProjectId: null }, db)
    await dailyRecheckTick()
    // 80 left, 30 for the keyword: 50 would be left, under the 60 kept.
    expect(await db.select().from(promoJobs)).toEqual([])
    await saveIgPostsPerDay(userId, 200, db)
    await dailyRecheckTick()
    expect((await db.select().from(promoJobs)).map((job) => job.kind)).toEqual(["ig_search"])
  })

  it("skips a paused research project in the daily re-check", async () => {
    vi.stubEnv("VIRAL_WATCH_ENABLED", "1")
    await addIgReader(userId, readerProfileId, db)
    const made = await createResearchProject(userId, { name: "Stretches", keywords: "desk stretches", contentProjectId: null }, db)
    await saveResearchSettings(userId, made.id, { paused: true }, db)
    await dailyRecheckTick()
    expect(await db.select().from(promoJobs)).toEqual([])
  })

  it("keeps Vault ideas when a research project is deleted, and its Content project's research when the project goes", async () => {
    const contentProjectId = await createProject(userId, "Desk workouts", db)
    await adoptLooseParts(userId, db)
    await ensureProjectParts(contentProjectId, db)
    const made = await createResearchProject(userId, { name: "Stretches", keywords: "", contentProjectId }, db)
    await db.insert(viralVaultItems).values({ id: uuid(), ownerId: userId, projectId: contentProjectId, title: "An idea", kind: "own", stats: {}, createdAt: new Date(), updatedAt: new Date() } as never)
    await deleteViralProjects(userId, [made.id])
    expect(await db.select().from(viralVaultItems)).toHaveLength(1)
    const again = await createResearchProject(userId, { name: "Again", keywords: "", contentProjectId }, db)
    await db.delete(promoProjects).where(eq(promoProjects.id, contentProjectId))
    const [row] = await db.select().from(viralProjects).where(eq(viralProjects.id, again.id))
    expect(row.contentProjectId).toBeNull()
  })

  it("saves a find into its filed project's Vault, titled by its caption, and still says so after a reload", async () => {
    const contentProjectId = await createProject(userId, "Desk workouts", db)
    await ensureProjectParts(contentProjectId, db)
    await addIgReader(userId, readerProfileId, db)
    const made = await createResearchProject(userId, { name: "Stretches", keywords: "desk stretches", contentProjectId }, db)
    await queueViralSearch(userId, made.id, undefined, db)
    vi.mocked(calls.igSearch).mockResolvedValue({ finds: [find({ code: "Caaa11111" })], viewed: 1, limited: false, missing: false })
    await runJobs()

    const { saveToVault } = await import("@/server/viral/vault")
    const item = await saveToVault(userId, { projectId: contentProjectId, url: "https://www.instagram.com/reel/Caaa11111/", analysisId: null, notes: "" })
    expect(item.title).toBe("A desk stretch Caaa11111")
    const [kept] = await db.select().from(viralVaultItems).where(eq(viralVaultItems.id, item.id))
    expect(kept.projectId).toBe(contentProjectId)
    const screen = await loadViralProjectScreen(userId, made.id)
    expect(screen.videos.find((video) => video.platformVideoId === "Caaa11111")?.vaultItemId).toBe(item.id)
  })

  it("refuses a keyword on a sample and on a Content project's own row", async () => {
    await ensureSampleResearch(userId, db)
    const [sample] = await listResearchProjects(userId, db)
    expect(sample.sample).toBe(true)
    await expect(addViralKeyword(userId, sample.id, "desk")).rejects.toThrow("This is a sample")
    await expect(queueViralSearch(userId, sample.id, undefined, db)).rejects.toThrow("This is a sample")
    // Given once: a second read of the list makes none.
    expect(await ensureSampleResearch(userId, db)).toBe(false)
  })
})
