import { readFile } from "node:fs/promises"
import type { PGlite } from "@electric-sql/pglite"
import { and, eq, sql } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  ARCHIVE_CHANGED_MESSAGE,
  ARCHIVE_DRAFT_MESSAGE,
  ARCHIVE_EXPORT_RUNNING_MESSAGE,
  ARCHIVE_KEEP_REASONS,
  ARCHIVE_POST_WAITING_MESSAGE,
  ARCHIVE_UNDO_TOO_LATE_MESSAGE,
  ARCHIVED_ALREADY_MESSAGE,
  DRIVE_ADDRESS_MESSAGE,
  NOT_ARCHIVED_MESSAGE,
  VIDEO_ARCHIVED_MESSAGE,
  YOUTUBE_ADDRESS_MESSAGE,
} from "@/lib/video/archived-videos"
import { VIDEO_NOT_FOUND_MESSAGE } from "@/lib/video/project-videos"
import type { ProjectTimeline } from "@/lib/video/timeline-schema"
import { promoArchiveItems } from "@/server/archive/schema"
import { uuid } from "@/server/auth/security"
import { videoStatuses } from "@/server/content-app/draft-status"
import type { CustomShellDb } from "@/server/db"
import { customShellMedia, customShellNotifications } from "@/server/schema"
import { promoLinkedinPosts } from "@/server/social/linkedin/schema"
import { promoJobs, promoProjects } from "@/server/social/schema"
import { createTestDatabase, insertUser, insertWorkspace } from "@/server/test-support"
import {
  videoAiGenerations,
  videoExportYoutube,
  videoMediaCleanSounds,
  videoMediaFilmstrips,
  videoMediaProxies,
  videoMediaSteadyCopies,
  videoProjectMedia,
  videoProjects,
  videoProjectVideos,
  videoRenderJobs,
  videoSpaceFrees,
} from "@/server/video/schema"

/**
 * Archived videos (`workspace/docs/archived-videos.md`), on a real test
 * database with storage stood in: what goes, what stays, Undo inside the day,
 * and everything read through the exports once their files are gone.
 */

const stand = vi.hoisted(() => ({ db: null as unknown, deleted: [] as string[], refuses: new Set<string>() }))

vi.mock("@/server/db", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  get db() {
    return stand.db
  },
}))
vi.mock("@/server/media/storage", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  deleteFromR2: async (path: string) => {
    if (stand.refuses.has(path)) throw new Error("storage said no")
    stand.deleted.push(path)
  },
  getPublicMediaUrl: async (path: string) => `https://media.test/${path}`,
}))
vi.mock("@/server/notifications/events", () => ({ publishNotificationCreated: async () => undefined }))
// The intro's length is read by ffprobe in real life.
vi.mock("@/server/video/intro-outro", () => ({
  introOutroParts: async () => ({ intro: { mediaId: "intro-file", durationMs: 5_000 }, outro: null }),
}))

const { archivePlans, archiveSizes, archiveTick, saveArchiveAddresses, startArchive, undoArchive } = await import("@/server/video/archived-videos")
const { archivedFilesOf } = await import("@/server/video/space-press")
const { readVideoDraftDetails } = await import("@/server/content-app/draft-details")
const { getOwnedVideo, listProjectVideos, openProjectVideo, writeVideoTimeline } = await import("@/server/video/project-videos")
const { createOwnedExportShare, listLiveSharedExportIds } = await import("@/server/video/export-shares")
const { listOwnedExports } = await import("@/server/video/exports")
const { startPromoSends } = await import("@/server/video/promo-sends")
const { landNewestExports } = await import("@/server/content-app/export-archive")
const { keepFrameForBoard } = await import("@/server/video/thumbnails")
const { subtitleExportFor } = await import("@/server/video/subtitle-exports")

const MB = 1024 ** 2
const SUBTITLE = { id: "line", startMs: 1_000, endMs: 2_000, text: "Rain on the old bridge" }

let client: PGlite
let db: CustomShellDb
let userId: string
let workspaceId: string
let projectId: string

beforeEach(async () => {
  const testDb = await createTestDatabase()
  client = testDb.client
  db = testDb.db
  stand.db = db
  stand.deleted = []
  stand.refuses.clear()
  userId = (await insertUser(db)).id
  workspaceId = (await insertWorkspace(db, { userId })).id
  projectId = uuid()
  const at = new Date()
  await db.insert(promoProjects).values({ id: projectId, userId, name: "Walks" })
  await db.insert(videoProjects).values({ id: projectId, userId, name: "Walks", createdAt: at, updatedAt: at })
})

afterEach(async () => {
  await client.close()
})

/** A library file with every kind of preview made from it. */
async function footage(name: string) {
  const id = uuid()
  const at = new Date()
  const paths = {
    original: `${userId}/${id}_${name}`,
    proxy: `video/proxies/${id}.mp4`,
    rough: `video/rough/${id}.mp4`,
    strip: `video/filmstrips/${id}.jpg`,
    secondStrip: `video/filmstrips/${id}-1.jpg`,
    sound: `video/clean-sounds/${id}.m4a`,
    steady: `video/steady/${id}.mp4`,
  }
  await db.insert(customShellMedia).values({
    id, workspaceId, userId, filename: `${id}_${name}`, originalName: name, fileSize: 400 * MB,
    mimeType: "video/mp4", fileType: "video", storagePath: paths.original, createdAt: at, updatedAt: at,
  })
  await db.insert(videoMediaProxies).values({
    mediaId: id, status: "ready", profile: "h264-720p", storagePath: paths.proxy, fileSize: 40 * MB, roughPath: paths.rough, roughSize: 10 * MB, createdAt: at, updatedAt: at,
  })
  await db.insert(videoMediaFilmstrips).values({
    mediaId: id, status: "ready", profile: "jpeg-160h-v1", storagePath: paths.strip, frameCount: 200, frameWidth: 160, frameHeight: 90, columns: 10, sheetCount: 2, rowsPerSheet: 12, durationMs: 400_000, createdAt: at, updatedAt: at,
  })
  await db.insert(videoMediaCleanSounds).values({ id: `${id}:light`, mediaId: id, strength: "light", status: "ready", storagePath: paths.sound, createdAt: at, updatedAt: at })
  await db.insert(videoMediaSteadyCopies).values({ id: `${id}:steady`, mediaId: id, status: "ready", storagePath: paths.steady, fileSize: 5 * MB, createdAt: at, updatedAt: at })
  await db.insert(videoProjectMedia).values({ projectId, mediaId: id, createdAt: at })
  return { id, paths: Object.values(paths), original: paths.original }
}

function timelineOf(mediaIds: string[]): ProjectTimeline {
  return {
    aspect: "16:9",
    tracks: [
      {
        id: "t1",
        muted: false,
        clips: mediaIds.map((mediaId, index) => ({
          id: `c${index}`, kind: "video" as const, name: "walk.mov", mediaId, startMs: index * 3_000, trimStartMs: 0, durationMs: 3_000, sourceDurationMs: 3_000,
        })),
      },
    ],
    subtitles: [SUBTITLE],
  } as ProjectTimeline
}

/** A video of these files with a finished export, its posting copy on the export's own file and an older one with its own. */
async function finishedVideo(mediaIds: string[], { name = "Rain walk", exported = true } = {}) {
  const id = uuid()
  const at = new Date()
  await db.insert(videoProjectVideos).values({
    id, projectId, userId, name, aspect: "16:9", timeline: timelineOf(mediaIds), description: "A walk in the rain.", createdAt: at, updatedAt: at,
  })
  if (!exported) return { id, exportId: "", exportPath: "", copyId: "", ownCopyPath: "" }
  const exportId = uuid()
  const exportPath = `video/exports/${exportId}.mp4`
  await db.insert(videoRenderJobs).values({
    id: exportId, userId, projectId, videoId: id, kind: "video", status: "ready", quality: "high", aspect: "16:9", withIntroOutro: true,
    markers: [{ id: "intro", atMs: 0, label: "Intro" }] as never,
    storagePath: exportPath, fileSize: 300 * MB, width: 1920, height: 1080, durationMs: 8_000, createdAt: at, updatedAt: at, finishedAt: at,
  })
  const copyId = uuid()
  const ownCopyId = uuid()
  const ownCopyPath = `promo/archive/${userId}/${ownCopyId}/main.mp4`
  await db.insert(promoArchiveItems).values([
    { id: copyId, userId, projectId, kind: "video", source: "video", status: "ready", storagePath: exportPath, fileSize: 300 * MB, videoExportId: exportId },
    { id: ownCopyId, userId, projectId, kind: "video", source: "video", status: "ready", storagePath: ownCopyPath, fileSize: 300 * MB, videoExportId: exportId },
  ])
  return { id, exportId, exportPath, copyId, ownCopyPath }
}

const archivePlan = async (owner: string, videoId: string, database: CustomShellDb) => (await archivePlans(owner, [videoId], database))[0]

async function dayIsUp(videoId: string) {
  await db.update(videoSpaceFrees).set({ deleteAfter: new Date(Date.now() - 1000) }).where(eq(videoSpaceFrees.videoId, videoId))
}

/** Archived, its day up, and the worker's pass done. */
async function archiveNow(videoId: string) {
  await startArchive(userId, [videoId], "UTC", db)
  await dayIsUp(videoId)
  await archiveTick(db)
}

const statusOf = async (videoId: string) => (await videoStatuses([videoId], db)).get(videoId)
const libraryRows = (mediaId: string) => db.select({ id: customShellMedia.id }).from(customShellMedia).where(eq(customShellMedia.id, mediaId))
const pressesOf = (videoId: string) =>
  db.select().from(videoSpaceFrees).where(and(eq(videoSpaceFrees.videoId, videoId), eq(videoSpaceFrees.kind, "archive"))).orderBy(sql`created_at desc`)

describe("archiving a finished video", () => {
  it("is Archived at once, and a day later its footage, every preview and its exports are gone", async () => {
    const media = await footage("walk.mov")
    const video = await finishedVideo([media.id])
    const plan = await archivePlan(userId, video.id, db)
    expect(plan).toMatchObject({ refused: null, exports: 1, exportBytes: 600 * MB, files: [{ mediaId: media.id, sizeBytes: 455 * MB, skipped: null, ai: false }] })

    await startArchive(userId, [video.id], "UTC", db)
    expect(await statusOf(video.id)).toBe("archived")
    expect((await archivedFilesOf([video.id], db)).get(video.id)?.goAt).toBeTruthy()

    // Nothing goes before the day is up.
    await archiveTick(db)
    expect(stand.deleted).toEqual([])

    await dayIsUp(video.id)
    await archiveTick(db)
    // The posting copy on the export's own file did not keep it alive.
    // The shell also clears a file's smaller copies, which only a picture has.
    expect(stand.deleted.filter((path) => !path.includes("/sizes/")).sort()).toEqual([...media.paths, video.exportPath, video.ownCopyPath].sort())
    expect(await libraryRows(media.id)).toHaveLength(0)
    const [press] = await pressesOf(video.id)
    expect(press).toMatchObject({ status: "done", problems: [], freedBytes: 1_055 * MB })
    expect((await archivedFilesOf([video.id], db)).get(video.id)).toEqual({ goAt: null, unfinished: false })
    const told = await db.select().from(customShellNotifications).where(eq(customShellNotifications.recipientUserId, userId))
    expect(told.some((note) => note.detail?.includes("1 video file (walk.mov) and 1 export went."))).toBe(true)
  })

  it("keeps its status, words, posts, YouTube numbers and subtitle file once the files are gone", async () => {
    const media = await footage("walk.mov")
    const video = await finishedVideo([media.id])
    const at = new Date()
    await db.insert(promoLinkedinPosts).values({ id: uuid(), userId, archiveItemId: video.copyId, postedAt: at, createdAt: at, updatedAt: at })
    await db.insert(videoExportYoutube).values({
      exportId: video.exportId, youtubeVideoId: "abcdefghijk", channelId: "UC1", videoTitle: "Rain walk", publishedAt: at, lengthSeconds: 8, createdAt: at, updatedAt: at,
    })
    const before = await subtitleExportFor(userId, video.id, null, db)
    expect(before.window.introMs).toBe(5_000)

    await archiveNow(video.id)
    expect(await statusOf(video.id)).toBe("archived")
    const details = await readVideoDraftDetails({ userId, guest: false, admin: true }, video.id, { withSaved: false }, db)
    expect(details.exports).toMatchObject({ newest: [], total: 0, sharedIds: [] })
    expect(details.wentOut.flatMap((copy) => copy.posts)).toHaveLength(1)
    expect(details.youtubeExportId).toBe(video.exportId)
    expect(details.description).toBe("A walk in the rain.")
    expect(details.archived).toEqual({ goAt: null, unfinished: false, youtubeUrl: null, cloudDriveUrl: null })
    expect(await subtitleExportFor(userId, video.id, null, db)).toEqual(before)
  })

  it("keeps footage another video uses, and takes it once that one is archived too", async () => {
    const shared = await footage("shared.mov")
    const own = await footage("own.mov")
    const first = await finishedVideo([shared.id, own.id])
    const second = await finishedVideo([shared.id], { name: "Sun walk" })
    const plan = await archivePlan(userId, first.id, db)
    expect(plan.files.find((file) => file.mediaId === shared.id)?.skipped).toBe(ARCHIVE_KEEP_REASONS.elsewhere)

    await archiveNow(first.id)
    expect(stand.deleted).toEqual(expect.arrayContaining(own.paths))
    expect(stand.deleted).not.toContain(shared.original)
    expect(await libraryRows(shared.id)).toHaveLength(1)
    const [press] = await pressesOf(first.id)
    expect(press.kept).toEqual([{ name: "shared.mov", reason: ARCHIVE_KEEP_REASONS.elsewhere }])

    await archiveNow(second.id)
    expect(stand.deleted).toEqual(expect.arrayContaining(shared.paths))
  })

  it("leaves a file whose other video is Archived but can still be undone, for that one to take", async () => {
    const shared = await footage("shared.mov")
    const first = await finishedVideo([shared.id])
    const second = await finishedVideo([shared.id], { name: "Sun walk" })
    await startArchive(userId, [second.id], "UTC", db)
    await archiveNow(first.id)
    expect(stand.deleted).not.toContain(shared.original)
    await dayIsUp(second.id)
    await archiveTick(db)
    expect(stand.deleted).toContain(shared.original)
  })

  it("deletes a clip made with AI, says so first, and keeps one another video uses", async () => {
    const mine = await footage("shot.mp4")
    const used = await footage("used-shot.mp4")
    const video = await finishedVideo([mine.id, used.id])
    await finishedVideo([used.id], { name: "Sun walk" })
    const at = new Date()
    for (const media of [mine, used]) {
      await db.insert(videoAiGenerations).values({
        id: uuid(), userId, projectId, videoId: video.id, prompt: "rain", model: "veo", aspectRatio: "16:9", durationSeconds: 8, shotId: uuid(), shotIndex: 1, shotPieces: 1,
        status: "ready", outputMediaId: media.id, clipId: "c0", clipStartMs: 0, clipDurationMs: 3_000, createdAt: at, updatedAt: at,
      })
    }
    const plan = await archivePlan(userId, video.id, db)
    expect(plan.files.find((file) => file.mediaId === mine.id)).toMatchObject({ ai: true, skipped: null })
    await archiveNow(video.id)
    expect(await libraryRows(mine.id)).toHaveLength(0)
    expect(await libraryRows(used.id)).toHaveLength(1)
    expect(await db.select().from(videoAiGenerations)).toHaveLength(1)
  })

  it("names what storage refused, keeps its row, and a second press finishes at once", async () => {
    const media = await footage("stuck.mov")
    const video = await finishedVideo([media.id])
    stand.refuses.add(media.original)
    stand.refuses.add(video.exportPath)
    await archiveNow(video.id)
    const [press] = await pressesOf(video.id)
    expect(press.problems).toEqual(["stuck.mov would not come out of storage.", "1 export would not come out of storage."])
    expect(await libraryRows(media.id)).toHaveLength(1)
    const [row] = await db.select().from(videoRenderJobs).where(eq(videoRenderJobs.id, video.exportId))
    expect(row.storagePath).toBe(video.exportPath)
    expect((await archivedFilesOf([video.id], db)).get(video.id)).toEqual({ goAt: null, unfinished: true })

    stand.refuses.clear()
    expect(await archivePlan(userId, video.id, db)).toMatchObject({ refused: null, finishing: true })
    await startArchive(userId, [video.id], "UTC", db)
    await archiveTick(db)
    expect(stand.deleted).toEqual(expect.arrayContaining([media.original, video.exportPath]))
    expect(await libraryRows(media.id)).toHaveLength(0)
    await expect(startArchive(userId, [video.id], "UTC", db)).rejects.toThrow(ARCHIVED_ALREADY_MESSAGE)
  })
})

describe("archiving several videos in one press", () => {
  it("takes footage only they share, tells the bell once, and lets one be undone on its own", async () => {
    const shared = await footage("walk.mov")
    const walk = await finishedVideo([shared.id], { name: "Walk" })
    const short = await finishedVideo([shared.id], { name: "Short" })
    const ids = [walk.id, short.id]
    expect((await archivePlan(userId, walk.id, db)).files[0].skipped).toBe(ARCHIVE_KEEP_REASONS.elsewhere)
    expect((await archivePlans(userId, ids, db)).map((plan) => plan.files[0].skipped)).toEqual([null, null])
    expect(await archiveSizes(userId, ids, db)).toEqual({ [walk.id]: 600 * MB, [short.id]: 600 * MB })

    await startArchive(userId, ids, "UTC", db)
    expect([await statusOf(walk.id), await statusOf(short.id)]).toEqual(["archived", "archived"])
    const told = await db.select().from(customShellNotifications).where(eq(customShellNotifications.recipientUserId, userId))
    expect(told.map((note) => note.message)).toEqual(["2 videos are Archived"])

    // Undone, the Short plays from the file, so the walk leaves it.
    await undoArchive(userId, short.id, db)
    await dayIsUp(walk.id)
    await archiveTick(db)
    expect(stand.deleted).not.toContain(shared.original)
    await archiveNow(short.id)
    expect(stand.deleted).toContain(shared.original)
  })

  it("lets the first take the shared file once the day is up for all, with no Undo left on the others", async () => {
    const shared = await footage("walk.mov")
    const walk = await finishedVideo([shared.id], { name: "Walk" })
    const short = await finishedVideo([shared.id], { name: "Short" })
    await startArchive(userId, [walk.id, short.id], "UTC", db)
    await dayIsUp(walk.id)
    await dayIsUp(short.id)
    await archiveTick(db)
    expect(stand.deleted).toContain(shared.original)
    await expect(undoArchive(userId, short.id, db)).rejects.toThrow(ARCHIVE_UNDO_TOO_LATE_MESSAGE)
    await archiveTick(db)
    const presses = [...(await pressesOf(walk.id)), ...(await pressesOf(short.id))]
    expect(presses.map((press) => [press.status, press.kept, press.problems])).toEqual([["done", [], []], ["done", [], []]])
  })

  it("leaves a file a Draft ticked with them uses, and archives none when one can't be", async () => {
    const shared = await footage("walk.mov")
    const walk = await finishedVideo([shared.id], { name: "Walk" })
    const draft = await finishedVideo([shared.id], { name: "Half cut", exported: false })
    const plans = await archivePlans(userId, [walk.id, draft.id], db)
    expect(plans.map((plan) => plan.refused)).toEqual([null, ARCHIVE_DRAFT_MESSAGE])
    expect(plans[0].files[0].skipped).toBe(ARCHIVE_KEEP_REASONS.elsewhere)
    await expect(startArchive(userId, [walk.id, draft.id], "UTC", db)).rejects.toThrow(ARCHIVE_CHANGED_MESSAGE)
    expect(await statusOf(walk.id)).toBe("exported")
    const stranger = (await insertUser(db)).id
    await expect(archivePlans(stranger, [walk.id], db)).rejects.toThrow(VIDEO_NOT_FOUND_MESSAGE)
  })

  it("is not stopped by a Free up space press that was still waiting when that was removed", async () => {
    const video = await finishedVideo([(await footage("walk.mov")).id])
    const at = new Date()
    const id = uuid()
    await db.insert(videoSpaceFrees).values({ id, userId, videoId: video.id, kind: "free", status: "waiting", plan: { videoId: video.id, name: "Rain walk", originals: [] }, deleteAfter: at, nextCheckAt: at, createdAt: at, updatedAt: at })
    await archiveTick(db)
    expect(stand.deleted).toEqual([])
    await client.exec(await readFile("drizzle/0316_content_remove_free_up_space.sql", "utf8"))
    const [old] = await db.select().from(videoSpaceFrees).where(eq(videoSpaceFrees.id, id))
    expect(old.status).toBe("undone")
    await archiveNow(video.id)
    expect((await pressesOf(video.id))[0].status).toBe("done")
  })
})

describe("Undo inside the day", () => {
  it("puts the status and the share link back and deletes nothing", async () => {
    const media = await footage("walk.mov")
    const video = await finishedVideo([media.id])
    await createOwnedExportShare({ userId, exportId: video.exportId, expiresInDays: null, database: db })
    expect((await archivePlan(userId, video.id, db)).links).toBe(1)

    await startArchive(userId, [video.id], "UTC", db)
    expect(await listLiveSharedExportIds(userId, [video.exportId], db)).toEqual([])
    await expect(createOwnedExportShare({ userId, exportId: video.exportId, expiresInDays: null, database: db })).rejects.toThrow(VIDEO_ARCHIVED_MESSAGE)

    await undoArchive(userId, video.id, db)
    expect(await statusOf(video.id)).toBe("exported")
    expect(await listLiveSharedExportIds(userId, [video.exportId], db)).toEqual([video.exportId])
    await dayIsUp(video.id)
    await archiveTick(db)
    expect(stand.deleted).toEqual([])
    await expect(undoArchive(userId, video.id, db)).rejects.toThrow(NOT_ARCHIVED_MESSAGE)
  })

  it("is too late once the files are gone", async () => {
    const video = await finishedVideo([(await footage("walk.mov")).id])
    await archiveNow(video.id)
    await expect(undoArchive(userId, video.id, db)).rejects.toThrow(ARCHIVE_UNDO_TOO_LATE_MESSAGE)
  })
})

describe("what is refused", () => {
  it("is a Draft, and one with an export being made", async () => {
    const media = await footage("walk.mov")
    const draft = await finishedVideo([media.id], { exported: false })
    await expect(startArchive(userId, [draft.id], "UTC", db)).rejects.toThrow(ARCHIVE_DRAFT_MESSAGE)

    const video = await finishedVideo([media.id])
    const at = new Date()
    const running = uuid()
    await db.insert(videoRenderJobs).values({ id: running, userId, projectId, videoId: video.id, kind: "video", status: "queued", quality: "high", aspect: "16:9", createdAt: at, updatedAt: at })
    await expect(startArchive(userId, [video.id], "UTC", db)).rejects.toThrow(ARCHIVE_EXPORT_RUNNING_MESSAGE)
    await db.delete(videoRenderJobs).where(eq(videoRenderJobs.id, running))
    expect(await statusOf(video.id)).toBe("exported")
  })

  it("is one with a post waiting to go out, until that has gone or its job is lost", async () => {
    const media = await footage("walk.mov")
    const video = await finishedVideo([media.id])
    const other = await finishedVideo([media.id], { name: "Sun walk" })
    const at = new Date()
    const jobId = uuid()
    // Scheduled for next week, long after the files would be gone.
    await db.insert(promoJobs).values({ id: jobId, userId, kind: "linkedin_publish", status: "queued", runAfter: new Date(at.getTime() + 7 * 24 * 60 * 60_000) })
    await db.insert(promoLinkedinPosts).values({ id: uuid(), userId, archiveItemId: video.copyId, status: "waiting", jobId, createdAt: at, updatedAt: at })
    await expect(startArchive(userId, [video.id], "UTC", db)).rejects.toThrow(ARCHIVE_POST_WAITING_MESSAGE)
    expect((await archivePlan(userId, other.id, db)).refused).toBeNull()

    await db.update(promoJobs).set({ status: "failed" }).where(eq(promoJobs.id, jobId))
    await startArchive(userId, [video.id], "UTC", db)
    expect(await statusOf(video.id)).toBe("archived")
  })

  it("is another person, and a guest never sees one", async () => {
    const video = await finishedVideo([(await footage("walk.mov")).id])
    const stranger = (await insertUser(db)).id
    await expect(archivePlan(stranger, video.id, db)).rejects.toThrow(VIDEO_NOT_FOUND_MESSAGE)
    await expect(startArchive(stranger, [video.id], "UTC", db)).rejects.toThrow(VIDEO_NOT_FOUND_MESSAGE)
    await startArchive(userId, [video.id], "UTC", db)
    await expect(undoArchive(stranger, video.id, db)).rejects.toThrow(VIDEO_NOT_FOUND_MESSAGE)
    await expect(saveArchiveAddresses(stranger, video.id, { drive: "https://drive.test/a" }, db)).rejects.toThrow(VIDEO_NOT_FOUND_MESSAGE)
    const [mine, guests] = await Promise.all([
      listProjectVideos({ userId, projectId, database: db }),
      listProjectVideos({ userId, projectId, forGuest: true, database: db }),
    ])
    expect(mine.videos.map((row) => row.id)).toEqual([video.id])
    expect(guests.videos).toEqual([])
    await expect(openProjectVideo({ userId, projectId, videoId: video.id, person: "guest", forGuest: true, database: db })).rejects.toThrow()
  })

  it("is listing or sending its exports, and a frame for a thumbnail, from the press until Undo", async () => {
    const video = await finishedVideo([(await footage("walk.mov")).id])
    const send = () => startPromoSends({ userId, exportIds: [video.exportId], promoProjects: [{ id: projectId, name: "Walks" }] }, { db, connection: {} as never })
    expect((await listOwnedExports({ userId, videoId: video.id, database: db })).total).toBe(1)
    await startArchive(userId, [video.id], "UTC", db)
    expect(await listOwnedExports({ userId, videoId: video.id, database: db })).toMatchObject({ exports: [], total: 0 })
    await expect(send()).rejects.toThrow("isn't ready or isn't there any more")
    expect(await landNewestExports(userId, { kind: "video", id: video.id }, db)).toBe(0)
    await expect(keepFrameForBoard(userId, await getOwnedVideo(userId, video.id, db), 0, db)).rejects.toThrow(VIDEO_ARCHIVED_MESSAGE)
    await undoArchive(userId, video.id, db)
    expect((await listOwnedExports({ userId, videoId: video.id, database: db })).total).toBe(1)
  })

  it("is an edit", async () => {
    const media = await footage("walk.mov")
    const video = await finishedVideo([media.id])
    await startArchive(userId, [video.id], "UTC", db)
    const [row] = await db.select().from(videoProjectVideos).where(eq(videoProjectVideos.id, video.id))
    await expect(writeVideoTimeline(userId, video.id, timelineOf([]), row.version, db)).rejects.toThrow(VIDEO_ARCHIVED_MESSAGE)
  })
})

describe("the YouTube and cloud drive card", () => {
  it("keeps each address on its own, empties one, and refuses what isn't an address", async () => {
    const video = await finishedVideo([(await footage("walk.mov")).id])
    await expect(saveArchiveAddresses(userId, video.id, { youtube: "https://youtu.be/abcdefghijk" }, db)).rejects.toThrow(NOT_ARCHIVED_MESSAGE)
    await startArchive(userId, [video.id], "UTC", db)
    await saveArchiveAddresses(userId, video.id, { youtube: "https://youtu.be/abcdefghijk" }, db)
    expect(await saveArchiveAddresses(userId, video.id, { drive: "drive.google.com/file/d/1" }, db)).toEqual({
      youtubeUrl: "https://youtu.be/abcdefghijk",
      cloudDriveUrl: "https://drive.google.com/file/d/1",
    })
    await expect(saveArchiveAddresses(userId, video.id, { youtube: "https://vimeo.com/1" }, db)).rejects.toThrow(YOUTUBE_ADDRESS_MESSAGE)
    await expect(saveArchiveAddresses(userId, video.id, { drive: "javascript:alert(1)" }, db)).rejects.toThrow(DRIVE_ADDRESS_MESSAGE)
    expect(await saveArchiveAddresses(userId, video.id, { youtube: " " }, db)).toEqual({ youtubeUrl: null, cloudDriveUrl: "https://drive.google.com/file/d/1" })
  })
})
