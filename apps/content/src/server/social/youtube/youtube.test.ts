import type { PGlite } from "@electric-sql/pglite"
import { and, eq, sql } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { uuid } from "@/server/auth/security"
import { promoArchiveItems } from "@/server/archive/schema"
import { createProfile } from "@/server/browser/profiles"
import { promoProxies } from "@/server/browser/schema"
import { setDbForTests } from "@/server/db"
import { customShellMedia } from "@/server/schema"
import { addAccount } from "@/server/social/accounts"
import { failExpiredClaims } from "@/server/social/jobs"
import { queueInboxRead, sendInboxReply } from "@/server/social/phone-apps/inbox"
import { addAccountToProject, createProject } from "@/server/social/projects"
import { promoAccounts, promoBehaviourSettings, promoInbox, promoJobs } from "@/server/social/schema"
import { createTestDatabase, insertUser, insertWorkspace, type TestDatabase } from "@/server/test-support"
import { hasLink, isShort, splitTags, uploadWordsProblem, youtubeVideoLink } from "@/lib/social/youtube/options"

import { buildYoutubePrompt, joinTemplate, readYoutubeAnswer, subtitleWords, writeYoutubeWords } from "./drafts"
import { readYoutubeModuleView } from "./module"
import { recordYoutubeHealth } from "./run"
import { promoYoutubePosts } from "./schema"
import { saveYoutubeSettings } from "./settings"
import { settleFailedYoutubeJob } from "./settle"
import { arrangeYoutubeTemplates, cleanSections, createYoutubeTemplate, deleteYoutubeTemplate, listYoutubeTemplates } from "./templates"
import { OLD_ROUTINE_NOTE, PHONE_UPLOAD_NOTE, extraNote } from "./upload-extras"
import { cancelYoutubePosts, listYoutubePosts, queueYoutubeUpload, relatedVideoFor, runYoutubeUpload } from "./uploads"
import { videoProjects, videoProjectVideos, videoRenderJobs } from "@/server/video/schema"
import { queueYoutubeReadings } from "./upkeep"

// The media library's addresses need a storage bucket; here an address is
// the file's own key under one made-up host.
vi.mock("@/server/media/library", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/media/library")>()
  const key = (url: string) => (url.startsWith("https://media.test/") ? url.slice("https://media.test/".length) : null)
  return { ...actual, storagePathForUrl: async (url: string) => key(url) }
})

// The browser and the phone: each test says what YouTube "answered".
const calls = vi.hoisted(() => ({
  upload: vi.fn(),
  health: vi.fn(),
  subtitles: vi.fn(),
}))
vi.mock("./calls", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./calls")>()
  return { ...actual, youtubeUpload: calls.upload, youtubeHealth: calls.health, youtubeSubtitles: calls.subtitles }
})

// The AI: each test hands back the answer the model gave.
const model = vi.hoisted(() => ({ answer: "" }))
vi.mock("@/server/social/drafts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/social/drafts")>()
  return {
    ...actual,
    pickProvider: async () => ({ provider: "anthropic", model: "test", key: "k" }),
    askModel: async (_call: unknown, read: (answer: string) => unknown) => read(model.answer),
  }
})

const TARGET = { host: "127.0.0.1", port: 1, token: "t" }

/**
 * YouTube's server side (`workspace/tasks/YouTube/01-youtube-features.md`):
 * the checks on Post, the upload tried once, the daily reading with its
 * comments, the three titles and templates, the number in the ⋮ of Projects,
 * under Behaviour, and comments answered without links. The browser and the phone
 * are stand-ins; their own steps are tested in
 * `docker/browser/test_youtube.py` and `rack/test_promo_rack.py`.
 */
describe("YouTube", () => {
  let client: PGlite
  let db: TestDatabase
  let userId: string
  let workspaceId: string
  let projectId: string
  let profileId: string

  beforeEach(async () => {
    vi.stubEnv("CUSTOM_SHELL_SECRET_ENCRYPTION_KEY", "a key for these tests only")
    const made = await createTestDatabase()
    client = made.client
    db = made.db
    setDbForTests(db)
    userId = (await insertUser(db, { role: "admin" })).id
    workspaceId = (await insertWorkspace(db)).id
    await db.insert(promoBehaviourSettings).values({ userId, wakeFromMinute: 0, wakeUntilMinute: 0 })
    projectId = await createProject(userId, "Pomoder", db, ["youtube"])
    profileId = await ispProfile("Channel browser")
    calls.upload.mockReset()
    calls.health.mockReset()
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    await client.close()
  })

  /** A browser profile going out through an ISP proxy, the only kind a YouTube channel's profile uses (`isp-only.ts`). */
  async function ispProfile(name: string) {
    const proxyId = uuid()
    await db.insert(promoProxies).values({ id: proxyId, userId, kind: "isp", host: "203.0.113.10", port: 8000 })
    return createProfile(userId, { name, proxyId }, db)
  }

  /** A YouTube channel in a browser profile, signed in, in the project. */
  async function channel(handle = "pomoder", profile = profileId, inProject = true) {
    const id = await addAccount(userId, { profileId: profile, phoneId: null, voiceId: null, platform: "youtube" }, db)
    await db.update(promoAccounts).set({ handle, signedInAt: new Date(Date.now() - 7 * 86_400_000) }).where(eq(promoAccounts.id, id))
    if (inProject) await addAccountToProject(userId, projectId, id, db)
    return id
  }

  async function mediaFile(name: string, mimeType: string, fileType: "image" | "video") {
    await db.insert(customShellMedia).values({
      id: uuid(),
      workspaceId,
      userId,
      filename: name,
      originalName: name,
      fileSize: 1000,
      mimeType,
      fileType,
      storagePath: name,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    return `https://media.test/${name}`
  }

  /** A ready Archive video of the size and length given, and its address. */
  async function archiveVideo(width: number, height: number, seconds: number, extra: Partial<typeof promoArchiveItems.$inferInsert> = {}) {
    const id = uuid()
    const storagePath = `promo/archive/${userId}/${id}/main.mp4`
    await db.insert(promoArchiveItems).values({
      id,
      userId,
      projectId,
      kind: "video",
      status: "ready",
      title: "Study night",
      storagePath,
      mimeType: "video/mp4",
      fileSize: 100,
      source: "upload",
      width,
      height,
      durationMs: seconds * 1000,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...extra,
    })
    return { id, url: `https://media.test/${storagePath}` }
  }

  const upload = (accountId: string, mediaUrl: string, patch: Partial<Parameters<typeof queueYoutubeUpload>[1]> = {}) =>
    queueYoutubeUpload(
      userId,
      {
        accountId,
        mediaUrl,
        title: "Set up the timer for a study night",
        description: "Three steps.",
        tags: "study timer, pomodoro, focus",
        thumbnailUrl: "",
        aiMade: false,
        paidPromotion: false,
        templateId: null,
        draftTitle: "",
        draftDescription: "",
        ...patch,
      },
      db
    )

  describe("the words YouTube allows", () => {
    it("refuses a missing or long title, < and >, and tags past 500 characters", () => {
      expect(uploadWordsProblem({ title: " ", description: "", tags: [] })).toBe("Give the video a title first.")
      expect(uploadWordsProblem({ title: "x".repeat(101), description: "", tags: [] })).toContain("YouTube allows 100")
      expect(uploadWordsProblem({ title: "a <b>", description: "", tags: [] })).toContain("< and >")
      expect(uploadWordsProblem({ title: "ok", description: "", tags: Array.from({ length: 30 }, (_, i) => `tag number ${i} here`) })).toContain("YouTube allows 500")
      expect(uploadWordsProblem({ title: "ok", description: "fine", tags: ["a", "b"] })).toBeNull()
    })

    it("splits tags on commas, drops repeats and hash marks, and counts them with commas", () => {
      expect(splitTags(" study timer,#Focus, study timer ,, focus")).toEqual(["study timer", "Focus"])
    })

    it("makes a Short of a tall or square video of three minutes or less only", () => {
      expect(isShort({ width: 1080, height: 1920, durationMs: 60_000 })).toBe(true)
      expect(isShort({ width: 1080, height: 1080, durationMs: 180_000 })).toBe(true)
      expect(isShort({ width: 1080, height: 1920, durationMs: 181_000 })).toBe(false)
      expect(isShort({ width: 1920, height: 1080, durationMs: 30_000 })).toBe(false)
      expect(isShort({ width: null, height: null, durationMs: 30_000 })).toBe(false)
    })

    it("keeps only YouTube's own video links", () => {
      expect(youtubeVideoLink("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ")
      expect(youtubeVideoLink("https://youtube.com/shorts/abcdefghijk")).toBe("https://youtube.com/shorts/abcdefghijk")
      expect(youtubeVideoLink("https://evil.test/watch?v=dQw4w9WgXcQ")).toBe("")
      expect(youtubeVideoLink("javascript:alert(1)")).toBe("")
    })

    it("sees a link written any common way", () => {
      expect(hasLink("see https://pomoder.app")).toBe(true)
      expect(hasLink("go to pomoder.app now")).toBe(true)
      expect(hasLink("www.pomoder.com")).toBe(true)
      expect(hasLink("Thanks, glad it helped!")).toBe(false)
    })
  })

  describe("Post", () => {
    it("writes one upload and one job, a wide Archive video as a long video with its thumbnail", async () => {
      const accountId = await channel()
      const video = await archiveVideo(1920, 1080, 600)
      const thumbnail = await mediaFile("cover.jpg", "image/jpeg", "image")
      const { id } = await upload(accountId, video.url, { thumbnailUrl: thumbnail })
      const [post] = await db.select().from(promoYoutubePosts).where(eq(promoYoutubePosts.id, id))
      expect(post).toMatchObject({ status: "waiting", isShort: false, archiveItemId: video.id, thumbnailUrl: thumbnail, tags: ["study timer", "pomodoro", "focus"] })
      const [job] = await db.select().from(promoJobs).where(eq(promoJobs.id, post!.jobId!))
      expect(job).toMatchObject({ kind: "youtube_upload", lane: profileId, payload: { accountId, postId: id } })
    })

    it("makes a tall short Archive video a Short and sends no thumbnail with it", async () => {
      const accountId = await channel()
      const video = await archiveVideo(1080, 1920, 45)
      const thumbnail = await mediaFile("cover.jpg", "image/jpeg", "image")
      const { id } = await upload(accountId, video.url, { thumbnailUrl: thumbnail })
      const [post] = await db.select().from(promoYoutubePosts).where(eq(promoYoutubePosts.id, id))
      expect(post).toMatchObject({ isShort: true, thumbnailUrl: "" })
    })

    it("refuses what is not a video of the person's own, and a thumbnail that is not a JPEG or PNG", async () => {
      const accountId = await channel()
      const picture = await mediaFile("still.png", "image/png", "image")
      await expect(upload(accountId, picture)).rejects.toThrow("YouTube can't take that file (image/png)")
      await expect(upload(accountId, "https://elsewhere.test/a.mp4")).rejects.toThrow("Pick a video")
      const video = await mediaFile("clip.mp4", "video/mp4", "video")
      const gif = await mediaFile("cover.gif", "image/gif", "image")
      await expect(upload(accountId, video, { thumbnailUrl: gif })).rejects.toThrow("JPEG or PNG thumbnail")
    })

    it("refuses a channel not seen signed in, a retired one and one a ban stopped", async () => {
      const accountId = await channel("")
      const video = await mediaFile("clip.mp4", "video/mp4", "video")
      await expect(upload(accountId, video)).rejects.toThrow("not been read signed in in this channel's browser")
      await db.update(promoAccounts).set({ handle: "pomoder", banScreenAt: new Date() }).where(eq(promoAccounts.id, accountId))
      await expect(upload(accountId, video)).rejects.toThrow("hit a ban screen")
      await db.update(promoAccounts).set({ banScreenAt: null, retiredAt: new Date() }).where(eq(promoAccounts.id, accountId))
      await expect(upload(accountId, video)).rejects.toThrow("is retired")
    })

    it("holds a channel to its uploads a day, counting the ones on their way", async () => {
      await saveYoutubeSettings(userId, { uploadsPerDay: 2 }, db)
      const accountId = await channel()
      const one = await mediaFile("one.mp4", "video/mp4", "video")
      const two = await mediaFile("two.mp4", "video/mp4", "video")
      const three = await mediaFile("three.mp4", "video/mp4", "video")
      await upload(accountId, one)
      await upload(accountId, two)
      await expect(upload(accountId, three)).rejects.toThrow("may upload 2 videos a day, and that many are up or on their way")
    })

    it("never counts an upload whose job failed before it ran, and marks its row failed", async () => {
      await saveYoutubeSettings(userId, { uploadsPerDay: 1 }, db)
      const accountId = await channel()
      const one = await mediaFile("one.mp4", "video/mp4", "video")
      const two = await mediaFile("two.mp4", "video/mp4", "video")
      const { id } = await upload(accountId, one)
      const [row] = await db.select({ jobId: promoYoutubePosts.jobId }).from(promoYoutubePosts).where(eq(promoYoutubePosts.id, id))
      // The browser would not open: the job failed at the door, before the upload's own code ran.
      await db.update(promoJobs).set({ status: "failed", lastError: "The browser would not open." }).where(eq(promoJobs.id, row!.jobId!))
      await settleFailedYoutubeJob({ id: row!.jobId!, kind: "youtube_upload" }, "The browser would not open.", db)
      const [post] = await db.select().from(promoYoutubePosts).where(eq(promoYoutubePosts.id, id))
      expect(post).toMatchObject({ status: "failed", lastError: "The browser would not open." })
      await expect(upload(accountId, two)).resolves.toMatchObject({ id: expect.any(String) })
    })

    it("never sends the same video and title twice while one is on its way", async () => {
      const accountId = await channel()
      const video = await mediaFile("clip.mp4", "video/mp4", "video")
      await upload(accountId, video)
      await expect(upload(accountId, video)).rejects.toThrow("already on its way")
    })

    it("holds an important channel's first Short until a throwaway's has stayed up a day", async () => {
      const throwawayProfile = await ispProfile("Spare")
      const important = await channel("main")
      await db.update(promoAccounts).set({ importance: "important" }).where(eq(promoAccounts.id, important))
      const short = await archiveVideo(1080, 1920, 30)
      await expect(upload(important, short.url)).rejects.toThrow("Upload a Short from a throwaway channel first")
      // In no project: important and throwaway channels never share one.
      const spare = await channel("spare", throwawayProfile, false)
      await db.insert(promoYoutubePosts).values({
        id: uuid(),
        userId,
        accountId: spare,
        mediaUrl: "https://media.test/x.mp4",
        title: "Earlier",
        isShort: true,
        status: "posted",
        postedAt: new Date(Date.now() - 25 * 3_600_000),
      })
      await expect(upload(important, short.url)).resolves.toMatchObject({ id: expect.any(String) })
    })

    it("calls off an upload that has not started, and leaves one that has", async () => {
      const accountId = await channel()
      const video = await mediaFile("clip.mp4", "video/mp4", "video")
      const { id } = await upload(accountId, video)
      const other = await upload(accountId, video, { title: "Another title" })
      const [started] = await db.select({ jobId: promoYoutubePosts.jobId }).from(promoYoutubePosts).where(eq(promoYoutubePosts.id, other.id))
      await db.update(promoJobs).set({ status: "running" }).where(eq(promoJobs.id, started!.jobId!))
      expect(await cancelYoutubePosts(userId, [id, other.id], db)).toEqual({ completed: [id], skipped: [other.id] })
    })
  })

  /**
   * A long walk and a Short cut from it (Features/08 Parts 1 and 4), each
   * exported and in the Archive, the long one posted on the channel given.
   */
  async function walkAndShort(postedOn: string | null) {
    const at = new Date()
    const videoProjectId = uuid()
    await db.insert(videoProjects).values({ id: videoProjectId, userId, name: "Walks", createdAt: at, updatedAt: at })
    const longId = uuid()
    const shortId = uuid()
    await db.insert(videoProjectVideos).values([
      { id: longId, projectId: videoProjectId, userId, name: "Young street walk", aspect: "16:9", timeline: {}, createdAt: at, updatedAt: at },
      { id: shortId, projectId: videoProjectId, userId, name: "Young street walk Short 1", aspect: "9:16", timeline: {}, shortOf: longId, createdAt: at, updatedAt: at },
    ])
    const exported = async (videoId: string, aspect: string) => {
      const id = uuid()
      await db.insert(videoRenderJobs).values({ id, userId, kind: "video", projectId: videoProjectId, videoId, status: "ready", quality: "high", aspect, storagePath: `video/exports/${id}.mp4`, createdAt: at, updatedAt: at })
      return id
    }
    const long = await archiveVideo(1920, 1080, 600, { videoExportId: await exported(longId, "16:9") })
    const short = await archiveVideo(1080, 1920, 40, { videoExportId: await exported(shortId, "9:16") })
    const longUrl = "https://www.youtube.com/watch?v=longwalk123"
    if (postedOn) {
      await db.insert(promoYoutubePosts).values({
        id: uuid(),
        userId,
        accountId: postedOn,
        projectId,
        mediaUrl: long.url,
        archiveItemId: long.id,
        title: "Young street walk",
        status: "posted",
        postUrl: longUrl,
        postedAt: at,
        createdAt: at,
      })
    }
    return { short, long, longUrl }
  }

  describe("a Short's Related video and a long video's end screen (Features/08 Parts 4 and 7)", () => {
    it("finds the long video a Short was cut from, once it is posted on the same channel", async () => {
      const accountId = await channel()
      const { short, longUrl } = await walkAndShort(accountId)
      expect(await relatedVideoFor(userId, accountId, short.url, db)).toEqual({ longVideo: "Young street walk", post: { url: longUrl, title: "Young street walk" } })
    })

    it("names the long video but finds no upload when it is on another channel, and nothing for a long video", async () => {
      const accountId = await channel()
      const other = await channel("other", await ispProfile("Other browser"))
      const { short, long } = await walkAndShort(other)
      expect(await relatedVideoFor(userId, accountId, short.url, db)).toEqual({ longVideo: "Young street walk", post: null })
      expect(await relatedVideoFor(userId, accountId, long.url, db)).toEqual({ longVideo: null, post: null })
    })

    it("sends the link and the end screen to the browser, and keeps why each did not take", async () => {
      const accountId = await channel()
      const { short, long, longUrl } = await walkAndShort(accountId)
      const shortPost = await upload(accountId, short.url, { relatedVideoUrl: longUrl, endScreen: true })
      const longPost = await upload(accountId, long.url, { title: "Another walk", endScreen: true })
      const [account] = await db.select().from(promoAccounts).where(eq(promoAccounts.id, accountId))
      const jobOf = async (id: string) => (await db.select().from(promoYoutubePosts).where(eq(promoYoutubePosts.id, id)))[0]!.jobId!

      calls.upload.mockResolvedValueOnce({ postUrl: "https://www.youtube.com/watch?v=shortwalk12", thumbnailSet: null, thumbnailNote: "", relatedVideoSet: false, relatedVideoNote: "Studio showed no Related video box", endScreenSet: null, endScreenNote: "" })
      await runYoutubeUpload(userId, account!, TARGET, { postId: shortPost.id }, await jobOf(shortPost.id), db)
      // A Short gets no end screen, whatever was sent.
      expect(calls.upload).toHaveBeenLastCalledWith(TARGET, expect.objectContaining({ short: true, relatedVideoUrl: longUrl, relatedVideoTitle: "Young street walk", endScreen: false }))

      calls.upload.mockResolvedValueOnce({ postUrl: "https://www.youtube.com/watch?v=anotherwalk", thumbnailSet: null, thumbnailNote: "", relatedVideoSet: null, relatedVideoNote: "", endScreenSet: true, endScreenNote: "" })
      await runYoutubeUpload(userId, account!, TARGET, { postId: longPost.id }, await jobOf(longPost.id), db)
      expect(calls.upload).toHaveBeenLastCalledWith(TARGET, expect.objectContaining({ short: false, relatedVideoUrl: "", endScreen: true }))

      const rows = await listYoutubePosts(userId, projectId, db)
      expect(rows.find((row) => row.id === shortPost.id)).toMatchObject({ status: "posted", relatedVideoNote: "Studio showed no Related video box", endScreenNote: "" })
      expect(rows.find((row) => row.id === longPost.id)).toMatchObject({ status: "posted", endScreen: true, endScreenNote: "" })
    })

    it("refuses a Related video this channel has not posted", async () => {
      const accountId = await channel()
      const { short } = await walkAndShort(accountId)
      await expect(upload(accountId, short.url, { relatedVideoUrl: "https://www.youtube.com/watch?v=notmine1234" })).rejects.toThrow("not one this channel has posted")
    })

    it("says a phone upload, an older browser routine, or Studio's own words", () => {
      expect(extraNote(false, true, { set: null, note: "" })).toBe("")
      expect(extraNote(true, true, { set: null, note: "" })).toBe(PHONE_UPLOAD_NOTE)
      expect(extraNote(true, false, { set: null, note: "" })).toBe(OLD_ROUTINE_NOTE)
      expect(extraNote(true, false, { set: false, note: " The video is still processing " })).toBe("The video is still processing")
      expect(extraNote(true, false, { set: true, note: "" })).toBe("")
    })
  })

  describe("the upload", () => {
    it("marks it posted with YouTube's link and says why a thumbnail did not take", async () => {
      const accountId = await channel()
      const video = await archiveVideo(1920, 1080, 600)
      const thumbnail = await mediaFile("cover.jpg", "image/jpeg", "image")
      const { id } = await upload(accountId, video.url, { thumbnailUrl: thumbnail, aiMade: true, paidPromotion: true })
      const [post] = await db.select().from(promoYoutubePosts).where(eq(promoYoutubePosts.id, id))
      calls.upload.mockResolvedValue({ postUrl: "https://www.youtube.com/watch?v=abcdefghijk", thumbnailSet: false, thumbnailNote: "" })
      const [account] = await db.select().from(promoAccounts).where(eq(promoAccounts.id, accountId))
      await runYoutubeUpload(userId, account!, TARGET, { postId: id }, post!.jobId!, db)
      expect(calls.upload).toHaveBeenCalledWith(TARGET, expect.objectContaining({ short: false, aiMade: true, paidPromotion: true, thumbnailUrl: thumbnail, tags: ["study timer", "pomodoro", "focus"] }))
      const [after] = await db.select().from(promoYoutubePosts).where(eq(promoYoutubePosts.id, id))
      expect(after).toMatchObject({ status: "posted", postUrl: "https://www.youtube.com/watch?v=abcdefghijk" })
      expect(after!.thumbnailNote).toContain("verified with a phone number")
    })

    it("sends the video's own subtitles and each language copy's as caption tracks, and keeps which went up (Features task Part 13)", async () => {
      const accountId = await channel()
      const srt = (words: string) => `1\n00:00:00,000 --> 00:00:02,000\n${words}\n`
      const video = await archiveVideo(1920, 1080, 600, { subtitles: srt("Hello"), groupKey: "copies-1" })
      // Made a minute apart, as copies are.
      await archiveVideo(1920, 1080, 600, { subtitles: srt("Hola"), groupKey: "copies-1", language: "Spanish", createdAt: new Date(Date.now() + 60_000) })
      await archiveVideo(1920, 1080, 600, { subtitles: srt("Bonjour"), groupKey: "copies-1", language: "French", createdAt: new Date(Date.now() + 120_000) })
      await archiveVideo(1920, 1080, 600, { subtitles: "", groupKey: "copies-1", language: "German" })
      await archiveVideo(1920, 1080, 600, { subtitles: srt("Ni hao"), groupKey: "someone-else", language: "Chinese" })
      const { id } = await upload(accountId, video.url)
      const [post] = await db.select().from(promoYoutubePosts).where(eq(promoYoutubePosts.id, id))
      expect(post!.archiveItemId).toBe(video.id)
      calls.upload.mockResolvedValue({ postUrl: "https://www.youtube.com/watch?v=abcdefghijk", thumbnailSet: null, thumbnailNote: "" })
      calls.subtitles.mockResolvedValue({ tracks: [{ sent: true, note: "" }, { sent: true, note: "" }, { sent: false, note: "subtitles: Studio's language list has no French" }] })
      const [account] = await db.select().from(promoAccounts).where(eq(promoAccounts.id, accountId))
      await runYoutubeUpload(userId, account!, TARGET, { postId: id }, post!.jobId!, db)
      expect(calls.subtitles).toHaveBeenCalledWith(TARGET, {
        videoUrl: "https://www.youtube.com/watch?v=abcdefghijk",
        videoLanguage: "English",
        tracks: [
          { language: "English", srt: srt("Hello"), own: true },
          { language: "Spanish", srt: srt("Hola"), own: false },
          { language: "French", srt: srt("Bonjour"), own: false },
        ],
      })
      const [row] = (await listYoutubePosts(userId, projectId, db)).filter((each) => each.id === id)
      expect(row!.status).toBe("posted")
      expect(row!.subtitleTracks).toEqual([
        { language: "English", sent: true, note: "" },
        { language: "Spanish", sent: true, note: "" },
        { language: "French", sent: false, note: "subtitles: Studio's language list has no French" },
      ])
    })

    it("uploading a language copy sends its own track first and the original's as English", async () => {
      const accountId = await channel()
      const srt = (words: string) => `1\n00:00:00,000 --> 00:00:02,000\n${words}\n`
      await archiveVideo(1920, 1080, 600, { subtitles: srt("Hello"), groupKey: "copies-2" })
      const spanish = await archiveVideo(1920, 1080, 600, { subtitles: srt("Hola"), groupKey: "copies-2", language: "Spanish" })
      const { id } = await upload(accountId, spanish.url)
      const [post] = await db.select().from(promoYoutubePosts).where(eq(promoYoutubePosts.id, id))
      calls.upload.mockResolvedValue({ postUrl: "https://www.youtube.com/watch?v=abcdefghijk", thumbnailSet: null, thumbnailNote: "" })
      calls.subtitles.mockReset()
      calls.subtitles.mockResolvedValue({ tracks: [{ sent: true, note: "" }, { sent: true, note: "" }] })
      const [account] = await db.select().from(promoAccounts).where(eq(promoAccounts.id, accountId))
      await runYoutubeUpload(userId, account!, TARGET, { postId: id }, post!.jobId!, db)
      expect(calls.subtitles).toHaveBeenCalledWith(TARGET, {
        videoUrl: "https://www.youtube.com/watch?v=abcdefghijk",
        videoLanguage: "Spanish",
        tracks: [
          { language: "Spanish", srt: srt("Hola"), own: true },
          { language: "English", srt: srt("Hello"), own: false },
        ],
      })
    })

    it("keeps an upload posted when the subtitles step fails, and says why on each track", async () => {
      const accountId = await channel()
      const video = await archiveVideo(1920, 1080, 600, { subtitles: "1\n00:00:00,000 --> 00:00:01,000\nHi\n" })
      const { id } = await upload(accountId, video.url)
      const [post] = await db.select().from(promoYoutubePosts).where(eq(promoYoutubePosts.id, id))
      calls.upload.mockResolvedValue({ postUrl: "https://www.youtube.com/watch?v=abcdefghijk", thumbnailSet: null, thumbnailNote: "" })
      calls.subtitles.mockRejectedValue(new Error("subtitles: the video's Subtitles page would not open"))
      const [account] = await db.select().from(promoAccounts).where(eq(promoAccounts.id, accountId))
      await runYoutubeUpload(userId, account!, TARGET, { postId: id }, post!.jobId!, db)
      const [after] = await db.select().from(promoYoutubePosts).where(eq(promoYoutubePosts.id, id))
      expect(after!.status).toBe("posted")
      expect(after!.subtitleTracks).toEqual([{ language: "English", sent: false, note: "subtitles: the video's Subtitles page would not open" }])
    })

    it("names every track too long for YouTube, and does not open Studio when none can go", async () => {
      const accountId = await channel()
      const long = `1\n00:00:00,000 --> 00:00:01,000\n${"x".repeat(200_001)}\n`
      const video = await archiveVideo(1920, 1080, 600, { subtitles: long, groupKey: "copies-long" })
      await archiveVideo(1920, 1080, 600, { subtitles: long, groupKey: "copies-long", language: "Spanish", createdAt: new Date(Date.now() + 60_000) })
      const { id } = await upload(accountId, video.url)
      const [post] = await db.select().from(promoYoutubePosts).where(eq(promoYoutubePosts.id, id))
      calls.upload.mockResolvedValue({ postUrl: "https://www.youtube.com/watch?v=abcdefghijk", thumbnailSet: null, thumbnailNote: "" })
      calls.subtitles.mockReset()
      const [account] = await db.select().from(promoAccounts).where(eq(promoAccounts.id, accountId))
      await runYoutubeUpload(userId, account!, TARGET, { postId: id }, post!.jobId!, db)
      expect(calls.subtitles).not.toHaveBeenCalled()
      const [after] = await db.select().from(promoYoutubePosts).where(eq(promoYoutubePosts.id, id))
      expect(after!.subtitleTracks.map((track) => [track.language, track.sent])).toEqual([
        ["English", false],
        ["Spanish", false],
      ])
    })

    it("marks a failed upload failed with why, and lists an abandoned one as failed", async () => {
      const accountId = await channel()
      const video = await mediaFile("clip.mp4", "video/mp4", "video")
      const { id } = await upload(accountId, video)
      const [post] = await db.select().from(promoYoutubePosts).where(eq(promoYoutubePosts.id, id))
      calls.upload.mockRejectedValue(new Error("upload: YouTube Studio would not open"))
      const [account] = await db.select().from(promoAccounts).where(eq(promoAccounts.id, accountId))
      await expect(runYoutubeUpload(userId, account!, TARGET, { postId: id }, post!.jobId!, db)).rejects.toThrow("would not open")
      const [after] = await db.select().from(promoYoutubePosts).where(eq(promoYoutubePosts.id, id))
      expect(after).toMatchObject({ status: "failed", lastError: "upload: YouTube Studio would not open" })

      const second = await upload(accountId, video, { title: "Again" })
      const [row] = await db.select({ jobId: promoYoutubePosts.jobId }).from(promoYoutubePosts).where(eq(promoYoutubePosts.id, second.id))
      await db.update(promoJobs).set({ status: "failed", lastError: "The upload stopped part-way." }).where(eq(promoJobs.id, row!.jobId!))
      const listed = await listYoutubePosts(userId, projectId, db)
      expect(listed.find((one) => one.id === second.id)).toMatchObject({ status: "failed", lastError: "The upload stopped part-way." })
    })

    it("never runs an upload the job no longer carries", async () => {
      const accountId = await channel()
      const video = await mediaFile("clip.mp4", "video/mp4", "video")
      const { id } = await upload(accountId, video)
      const [account] = await db.select().from(promoAccounts).where(eq(promoAccounts.id, accountId))
      await expect(runYoutubeUpload(userId, account!, TARGET, { postId: id }, "another-job", db)).rejects.toThrow("not waiting for this job")
      expect(calls.upload).not.toHaveBeenCalled()
    })

    it("gives an upload 75 minutes before calling it abandoned, then never tries it again, and marks its row failed", async () => {
      const accountId = await channel()
      const video = await mediaFile("clip.mp4", "video/mp4", "video")
      const { id } = await upload(accountId, video)
      const [row] = await db.select({ jobId: promoYoutubePosts.jobId }).from(promoYoutubePosts).where(eq(promoYoutubePosts.id, id))
      const jobId = row!.jobId!
      await db.update(promoJobs).set({ status: "running", claimedAt: sql`now() - interval '70 minutes'` }).where(eq(promoJobs.id, jobId))
      await failExpiredClaims(db)
      expect((await db.select().from(promoJobs).where(eq(promoJobs.id, jobId)))[0]!.status).toBe("running")
      await db.update(promoJobs).set({ claimedAt: sql`now() - interval '80 minutes'` }).where(eq(promoJobs.id, jobId))
      await failExpiredClaims(db)
      const [job] = await db.select().from(promoJobs).where(eq(promoJobs.id, jobId))
      expect(job!.status).toBe("failed")
      expect(job!.lastError).toContain("may already be on YouTube")
      // Its row says so too, and no longer counts as on its way.
      const [post] = await db.select().from(promoYoutubePosts).where(eq(promoYoutubePosts.id, id))
      expect(post).toMatchObject({ status: "failed", lastError: expect.stringContaining("may already be on YouTube") })
    })
  })

  describe("the daily reading", () => {
    it("keeps subscribers, each video's numbers and the new comments under them", async () => {
      const accountId = await channel()
      const postId = uuid()
      await db.insert(promoYoutubePosts).values({
        id: postId,
        userId,
        accountId,
        projectId,
        mediaUrl: "https://media.test/clip.mp4",
        title: "Study night",
        status: "posted",
        postUrl: "https://www.youtube.com/watch?v=abcdefghijk",
        postedAt: new Date(),
      })
      calls.health.mockResolvedValue({
        handle: "pomoder",
        subscribers: 1200,
        videos: 14,
        verified: true,
        numbers: [{ url: "https://www.youtube.com/watch?v=abcdefghijk", views: 340, likes: 21, comments: 3 }],
        comments: [{ thread: "Study night", author: "@sam", text: "Does it work offline?" }],
        banScreen: null,
      })
      const [account] = await db.select().from(promoAccounts).where(eq(promoAccounts.id, accountId))
      await recordYoutubeHealth(userId, account!, TARGET, db)
      expect(calls.health).toHaveBeenCalledWith(TARGET, { videoUrls: ["https://www.youtube.com/watch?v=abcdefghijk"] })
      const [after] = await db.select().from(promoAccounts).where(eq(promoAccounts.id, accountId))
      expect(after).toMatchObject({ followers: 1200, postCount: 14 })
      const [post] = await db.select().from(promoYoutubePosts).where(eq(promoYoutubePosts.id, postId))
      expect(post).toMatchObject({ views: 340, likes: 21, comments: 3 })
      const comments = await db.select().from(promoInbox).where(eq(promoInbox.accountId, accountId))
      expect(comments).toHaveLength(1)
      expect(comments[0]).toMatchObject({ kind: "comment", platform: "youtube", author: "@sam" })
      // The same comment read again the next day is not listed twice.
      await recordYoutubeHealth(userId, account!, TARGET, db)
      expect(await db.select().from(promoInbox).where(eq(promoInbox.accountId, accountId))).toHaveLength(1)
    })

    it("stops the channel at once on a strike or terminated page", async () => {
      const accountId = await channel()
      calls.health.mockResolvedValue({ handle: null, subscribers: null, videos: null, verified: null, numbers: [], comments: [], banScreen: "This channel was terminated" })
      const [account] = await db.select().from(promoAccounts).where(eq(promoAccounts.id, accountId))
      await recordYoutubeHealth(userId, account!, TARGET, db)
      const [after] = await db.select().from(promoAccounts).where(eq(promoAccounts.id, accountId))
      expect(after!.banScreenAt).not.toBeNull()
      expect(after!.blockedReason).toBe("This channel was terminated")
    })

    it("asks for each signed-in channel's reading once a day", async () => {
      const accountId = await channel()
      expect(await queueYoutubeReadings(db)).toBe(1)
      expect(await queueYoutubeReadings(db)).toBe(0)
      const jobs = await db.select().from(promoJobs).where(and(eq(promoJobs.kind, "youtube_health"), sql`${promoJobs.payload}->>'accountId' = ${accountId}`))
      expect(jobs).toHaveLength(1)
    })
  })

  describe("comments under videos", () => {
    async function comment(accountId: string) {
      const id = uuid()
      await db.insert(promoInbox).values({
        id,
        userId,
        accountId,
        platform: "youtube",
        kind: "comment",
        thread: "Study night",
        author: "@sam",
        lines: [{ from: "@sam", text: "Where do I get it?", mine: false }],
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      return id
    }

    it("refuses an answer with a link in it and sends one without from the channel's browser", async () => {
      const accountId = await channel()
      const id = await comment(accountId)
      await expect(sendInboxReply(userId, id, "Grab it at pomoder.app")).rejects.toThrow("never does")
      await sendInboxReply(userId, id, "Search Pomoder in your app store.", db)
      const [job] = await db.select().from(promoJobs).where(eq(promoJobs.kind, "inbox_reply"))
      expect(job).toMatchObject({ lane: profileId, payload: expect.objectContaining({ accountId, inboxId: id }) })
    })

    it("reads comments for a YouTube channel and never messages, which YouTube has none of", async () => {
      const accountId = await channel()
      expect(await queueInboxRead(userId, accountId, "message", "inbox", db)).toBe(false)
      expect(await queueInboxRead(userId, accountId, "comment", "inbox", db)).toBe(true)
    })

    it("lists them on the module with the project's channels, uploads and templates", async () => {
      const accountId = await channel()
      await comment(accountId)
      await createYoutubeTemplate(userId, { projectId, name: "Tutorial", sections: [{ name: "Hook", kind: "ai", text: "" }] }, db)
      const view = await readYoutubeModuleView(userId, projectId, db)
      expect(view.channels.map((row) => row.handle)).toEqual(["pomoder"])
      expect(view.channels[0]!.profileName).toBe("Channel browser")
      expect(view.comments).toHaveLength(1)
      expect(view.templates.map((row) => row.name)).toEqual(["Tutorial"])
      expect(view.uploadsPerDay).toBe(3)
    })
  })

  describe("titles, descriptions and templates", () => {
    it("reads three titles, the tags and the description off the model's answer", () => {
      const read = readYoutubeAnswer(
        ['TITLE: "Study nights, sorted"', "TITLE: Study nights, sorted", "TITLE: A timer for late study", "TITLE: Focus after dark", "TITLE: one too many", "TAGS: study timer, #focus, study timer", "[[DESCRIPTION]]", "Line one.", "", "Line two."].join("\n"),
        0
      )
      expect(read.titles).toEqual(["Study nights, sorted", "A timer for late study", "Focus after dark"])
      expect(read.tags).toEqual(["study timer", "focus"])
      expect(read.description).toBe("Line one.\n\nLine two.")
    })

    it("fills a template's AI parts in order and copies its fixed words as typed", () => {
      const sections = [
        { name: "Hook", kind: "ai" as const, text: "" },
        { name: "Links", kind: "fixed" as const, text: "Get the app: https://pomoder.app" },
        { name: "What it covers", kind: "ai" as const, text: "" },
        { name: "Sign-off", kind: "fixed" as const, text: "Subscribe for more." },
      ]
      const read = readYoutubeAnswer(["TITLE: T", "[[PART 1]] Hook", "Study at night without burning out.", "[[PART 2]] What it covers", "- setting a timer", "- breaks"].join("\n"), 2)
      expect(joinTemplate(sections, read.parts)).toBe(
        "Study at night without burning out.\n\nGet the app: https://pomoder.app\n\n- setting a timer\n- breaks\n\nSubscribe for more."
      )
    })

    it("tells the model only the AI parts of a template, never the fixed words", () => {
      const prompt = buildYoutubePrompt({
        voice: "",
        rules: "",
        product: "",
        about: "A timer",
        caption: "",
        subtitles: "",
        short: false,
        aiSections: [{ name: "Hook", note: "One line" }],
      })
      expect(prompt).toContain("[[PART 1]] Hook: One line")
      expect(prompt).not.toContain("[[DESCRIPTION]]")
    })

    it("keeps the words of subtitles without their numbers and timings", () => {
      expect(subtitleWords("1\n00:00:01,000 --> 00:00:02,000\nHello there\n\n2\n00:00:02,500 --> 00:00:04,000\n<i>Set a timer</i>")).toBe("Hello there Set a timer")
    })

    it("writes the words in the channel's voice from an Archive video's caption and subtitles, through a template", async () => {
      const accountId = await channel()
      const video = await archiveVideo(1920, 1080, 600, { caption: "Night study", subtitles: "1\n00:00:01,000 --> 00:00:02,000\nHi" })
      const template = await createYoutubeTemplate(
        userId,
        { projectId, name: "Tutorial", sections: [{ name: "Hook", kind: "ai", text: "" }, { name: "Sign-off", kind: "fixed", text: "Subscribe." }] },
        db
      )
      model.answer = ["TITLE: One", "TITLE: Two", "TITLE: Three", "TAGS: a, b", "[[PART 1]] Hook", "Study better."].join("\n")
      const words = await writeYoutubeWords(userId, { accountId, about: "", mediaUrl: video.url, templateId: template.id }, db)
      expect(words).toEqual({ titles: ["One", "Two", "Three"], description: "Study better.\n\nSubscribe.", tags: ["a", "b"] })
    })

    it("refuses a section with no name and fixed words with no words", () => {
      expect(() => cleanSections([{ name: " ", kind: "ai", text: "" }])).toThrow("Section 1 needs a name.")
      expect(() => cleanSections([{ name: "Links", kind: "fixed", text: " " }])).toThrow("needs its words")
    })

    it("keeps templates in the order given, and an upload keeps its words when its template is deleted", async () => {
      const a = await createYoutubeTemplate(userId, { projectId, name: "A", sections: [] }, db)
      const b = await createYoutubeTemplate(userId, { projectId, name: "B", sections: [] }, db)
      await arrangeYoutubeTemplates(userId, { projectId, ids: [b.id, a.id] }, db)
      expect((await templatesInOrder()).map((row) => row.name)).toEqual(["B", "A"])
      const accountId = await channel()
      const video = await mediaFile("clip.mp4", "video/mp4", "video")
      const { id } = await upload(accountId, video, { templateId: a.id, description: "Kept words." })
      await deleteYoutubeTemplate(userId, a.id, db)
      const [post] = await db.select().from(promoYoutubePosts).where(eq(promoYoutubePosts.id, id))
      expect(post).toMatchObject({ templateId: null, description: "Kept words." })
    })

    function templatesInOrder() {
      return listYoutubeTemplates(userId, projectId, db)
    }
  })

  it("refuses an uploads-a-day number outside 1 to 50", async () => {
    await expect(saveYoutubeSettings(userId, { uploadsPerDay: 0 }, db)).rejects.toThrow("from 1 to 50")
    await expect(saveYoutubeSettings(userId, { uploadsPerDay: 5 }, db)).resolves.toEqual({ uploadsPerDay: 5 })
  })
})
