import { spawnSync } from "node:child_process"
import { copyFile, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { eq, sql } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { NOT_FINISHED_MESSAGE, NOTHING_TO_FREE_MESSAGE } from "@/lib/video/free-up-space"
import { promoArchiveItems } from "@/server/archive/schema"
import { uuid } from "@/server/auth/security"
import { videoStatuses } from "@/server/content-app/draft-status"
import type { CustomShellDb } from "@/server/db"
import { customShellMedia, customShellNotifications } from "@/server/schema"
import { promoProjects } from "@/server/social/schema"
import { createTestDatabase, insertUser, insertWorkspace } from "@/server/test-support"
import {
  videoExportYoutube,
  videoMediaProxies,
  videoProjectMedia,
  videoProjects,
  videoProjectVideos,
  videoRenderJobs,
  videoSpaceFrees,
} from "@/server/video/schema"

/**
 * Free up space, run for real with ffmpeg (`workspace/docs/free-up-space.md`):
 * the plan, the 720p copy of the Best export, the day's wait, the delete with
 * every link moved onto the copy, Undo, and putting an original back. The
 * database is a test copy and storage is a folder.
 */

const stand = vi.hoisted(() => ({ db: null as unknown, dir: "", files: new Map<string, string>(), deleted: [] as string[] }))

vi.mock("@/server/db", async (importOriginal) => {
  const real = await importOriginal<Record<string, unknown>>()
  return {
    ...real,
    get db() {
      return stand.db
    },
  }
})
vi.mock("@/server/video/storage-files", () => ({
  downloadToFile: async (storagePath: string, file: string) => {
    await copyFile(stand.files.get(storagePath)!, file)
  },
}))
vi.mock("@/server/media/storage", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  uploadFileToR2: async (storagePath: string, filePath: string) => {
    const kept = path.join(stand.dir, `${uuid()}.stored`)
    await copyFile(filePath, kept)
    stand.files.set(storagePath, kept)
  },
  deleteFromR2: async (storagePath: string) => {
    stand.deleted.push(storagePath)
    stand.files.delete(storagePath)
  },
  getPublicMediaUrl: async (storagePath: string) => `https://media.test/${storagePath}`,
}))
vi.mock("@/server/notifications/events", () => ({ publishNotificationCreated: async () => undefined }))
vi.mock("@/server/video/disk-space", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/video/disk-space")>()
  return { ...real, requireFreeDisk: async (dir: string, bytes: number) => real.requireFreeDisk(dir, bytes, async () => 1024 ** 4) }
})

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0
const MB = 1024 ** 2

describe.skipIf(!hasFfmpeg)("freeing up a finished video's space", () => {
  let database: CustomShellDb
  let close: () => Promise<void>
  let userId = ""
  let workspaceId = ""
  let free: typeof import("@/server/video/free-up-space")

  beforeAll(async () => {
    stand.dir = await mkdtemp(path.join(tmpdir(), "free-up-"))
    process.env.VIDEO_FILE_CACHE_DIR = path.join(stand.dir, "cache")
    globalThis.__videoFileCache = undefined
    const testDb = await createTestDatabase()
    database = testDb.db
    stand.db = database
    close = () => testDb.client.close()
    userId = (await insertUser(database)).id
    workspaceId = (await insertWorkspace(database, { userId })).id
    free = await import("@/server/video/free-up-space")
  })

  afterAll(async () => {
    await close?.()
    delete process.env.VIDEO_FILE_CACHE_DIR
    globalThis.__videoFileCache = undefined
    await rm(stand.dir, { recursive: true, force: true })
  })

  /** A 3 second clip, kept in the storage folder under `storagePath`. */
  function makeFile(storagePath: string) {
    const file = path.join(stand.dir, `${uuid()}.mp4`)
    const made = spawnSync("ffmpeg", [
      "-v", "error", "-f", "lavfi", "-i", "testsrc=size=320x180:rate=30:duration=3",
      "-f", "lavfi", "-i", "sine=frequency=440:duration=3",
      "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", file,
    ])
    if (made.status !== 0) throw new Error(made.stderr.toString())
    stand.files.set(storagePath, file)
  }

  /** A library file of 400 MB, as its row says, with a ready 720p copy. */
  async function insertMedia(name: string, size = 400 * MB) {
    const id = uuid()
    const storagePath = `${userId}/${id}_${name}`
    makeFile(storagePath)
    makeFile(`video/proxies/${id}.mp4`)
    const at = new Date()
    await database.insert(customShellMedia).values({
      id, workspaceId, userId, filename: `${id}_${name}`, originalName: name, fileSize: size,
      mimeType: "video/mp4", fileType: "video", storagePath, createdAt: at, updatedAt: at,
    })
    await database.insert(videoMediaProxies).values({
      mediaId: id, status: "ready", profile: "h264-720p", storagePath: `video/proxies/${id}.mp4`, fileSize: 40 * MB, createdAt: at, updatedAt: at,
    })
    return { id, storagePath }
  }

  /** A video in a project of its own, its clip on `mediaId`, optionally with a ready Best export sent to the Archive. */
  async function insertVideo(mediaId: string, { exported = true } = {}) {
    const projectId = uuid()
    const id = uuid()
    const at = new Date()
    await database.insert(promoProjects).values({ id: projectId, userId, name: "Walks" })
    await database.insert(videoProjects).values({ id: projectId, userId, name: "Walks", createdAt: at, updatedAt: at })
    await database.insert(videoProjectMedia).values({ projectId, mediaId, createdAt: at })
    await database.insert(videoProjectVideos).values({
      id, projectId, userId, name: "Rain walk", aspect: "16:9",
      timeline: {
        aspect: "16:9",
        tracks: [{ id: "t1", muted: false, clips: [{ id: "a", kind: "video", name: "walk.mov", mediaId, startMs: 0, trimStartMs: 0, durationMs: 3_000, sourceDurationMs: 3_000 }] }],
      },
      createdAt: at, updatedAt: at,
    })
    if (!exported) return { id, projectId, exportId: "", archiveId: "", sharedArchiveId: "" }
    const exportId = uuid()
    makeFile(`video/exports/${exportId}.mp4`)
    await database.insert(videoRenderJobs).values({
      id: exportId, userId, projectId, videoId: id, kind: "video", status: "ready", quality: "high", aspect: "16:9",
      storagePath: `video/exports/${exportId}.mp4`, fileSize: 300 * MB, width: 1920, height: 1080, durationMs: 3_000,
      createdAt: at, updatedAt: at, finishedAt: at,
    })
    // One item with a copy of its own, as every item had before 16 Dec 2026,
    // and one that points at the export's file, as they do now.
    const archiveId = uuid()
    makeFile(`promo/archive/${userId}/${archiveId}/main.mp4`)
    await database.insert(promoArchiveItems).values({
      id: archiveId, userId, projectId, kind: "video", source: "video", status: "ready",
      storagePath: `promo/archive/${userId}/${archiveId}/main.mp4`, fileSize: 300 * MB, videoExportId: exportId,
    })
    const sharedArchiveId = uuid()
    await database.insert(promoArchiveItems).values({
      id: sharedArchiveId, userId, projectId, kind: "video", source: "video", status: "ready",
      storagePath: `video/exports/${exportId}.mp4`, fileSize: 300 * MB, videoExportId: exportId,
    })
    await database.insert(videoExportYoutube).values({
      exportId, youtubeVideoId: id.slice(0, 11), channelId: "UC1", videoTitle: "Rain walk", publishedAt: at, lengthSeconds: 3, createdAt: at, updatedAt: at,
    })
    return { id, projectId, exportId, archiveId, sharedArchiveId }
  }

  async function freeRow(videoId: string) {
    const [row] = await database.select().from(videoSpaceFrees).where(eq(videoSpaceFrees.videoId, videoId)).orderBy(sql`created_at desc`).limit(1)
    return row
  }

  async function dayIsUp(videoId: string) {
    await database.update(videoSpaceFrees).set({ deleteAfter: new Date(Date.now() - 1000) }).where(eq(videoSpaceFrees.videoId, videoId))
  }

  it("makes the 720p copy, waits its day, then deletes the original and the Best export with every link moved", async () => {
    const media = await insertMedia("walk.mov")
    const video = await insertVideo(media.id)

    const [plan] = await free.freeUpPlans(userId, { videoIds: [video.id] }, database)
    expect(plan).toMatchObject({ refused: null, originals: [{ mediaId: media.id, skipped: null, needsCopy: false }], exports: [{ exportId: video.exportId, quality: "high", archiveCopies: 1 }] })

    await free.startFreeUp(userId, { videoIds: [video.id] }, { includeShared: false, timeZone: "UTC" }, database)
    await expect(free.startFreeUp(userId, { videoIds: [video.id] }, { includeShared: false, timeZone: "UTC" }, database)).rejects.toThrow("being freed already")

    // Step 1: the copy is made and the press waits.
    await free.freeUpTick(database)
    const waiting = await freeRow(video.id)
    expect(waiting.status).toBe("waiting")
    expect(waiting.made).toHaveLength(1)
    const copyId = waiting.made[0].copyId
    const [copy] = await database.select().from(videoRenderJobs).where(eq(videoRenderJobs.id, copyId))
    expect(copy).toMatchObject({ status: "ready", quality: "medium", width: 1280, height: 720, videoId: video.id })
    expect(stand.deleted).not.toContain(media.storagePath)
    const notices = await database.select().from(customShellNotifications).where(eq(customShellNotifications.recipientUserId, userId))
    expect(notices.some((each) => /^Rain walk frees about .+ tomorrow at /.test(each.message ?? ""))).toBe(true)

    // Nothing happens before the day is up.
    await free.freeUpTick(database)
    expect((await freeRow(video.id)).status).toBe("waiting")

    // Step 3: the day is up.
    await dayIsUp(video.id)
    await free.freeUpTick(database)
    const done = await freeRow(video.id)
    expect(done).toMatchObject({ status: "done", problems: [] })
    expect(done.freedBytes).toBeGreaterThan(400 * MB)

    // The original is gone from storage, its row and its 720p copy stay.
    expect(stand.deleted).toContain(media.storagePath)
    const [proxy] = await database.select().from(videoMediaProxies).where(eq(videoMediaProxies.mediaId, media.id))
    expect(proxy.originalRemovedAt).not.toBeNull()
    expect(await database.select().from(customShellMedia).where(eq(customShellMedia.id, media.id))).toHaveLength(1)

    // The Best export is gone; the 720p copy holds its YouTube link and both Archive items,
    // which now point at the 720p export's own file. The old Archive copy is deleted.
    expect(await database.select().from(videoRenderJobs).where(eq(videoRenderJobs.id, video.exportId))).toHaveLength(0)
    expect(stand.deleted).toContain(`video/exports/${video.exportId}.mp4`)
    const [youtube] = await database.select().from(videoExportYoutube).where(eq(videoExportYoutube.youtubeVideoId, video.id.slice(0, 11)))
    expect(youtube.exportId).toBe(copyId)
    const [smallCopy] = await database.select().from(videoRenderJobs).where(eq(videoRenderJobs.id, copyId))
    for (const itemId of [video.archiveId, video.sharedArchiveId]) {
      const [archive] = await database.select().from(promoArchiveItems).where(eq(promoArchiveItems.id, itemId))
      expect(archive.videoExportId).toBe(copyId)
      expect(archive.storagePath).toBe(smallCopy.storagePath)
    }
    expect(stand.deleted).toContain(`promo/archive/${userId}/${video.archiveId}/main.mp4`)
    expect(stand.deleted).not.toContain(smallCopy.storagePath)

    // Still Exported, and nothing left to free.
    expect((await videoStatuses([video.id], database)).get(video.id)).toBe("exported")
    await expect(free.startFreeUp(userId, { videoIds: [video.id] }, { includeShared: false, timeZone: "UTC" }, database)).rejects.toThrow(
      NOTHING_TO_FREE_MESSAGE
    )
    const receipt = (await database.select().from(customShellNotifications).where(eq(customShellNotifications.recipientUserId, userId))).find((each) =>
      each.message?.startsWith("Rain walk: ")
    )
    expect(receipt?.detail).toContain("1 original (walk.mov) and 1 export went")

    // Best and 4K are refused from now on.
    const { timelineOriginalsDeleted } = await import("@/server/video/freed-originals")
    const [row] = await database.select().from(videoProjectVideos).where(eq(videoProjectVideos.id, video.id))
    expect(await timelineOriginalsDeleted(row.timeline, database)).toBe(true)

    // Putting the same file back makes it whole again.
    const upload = await insertMedia("walk.mov")
    expect(await free.putOriginalBack(userId, video.projectId, upload.id, database)).toBe(media.id)
    const [restored] = await database.select().from(customShellMedia).where(eq(customShellMedia.id, media.id))
    expect(restored.storagePath).toBe(upload.storagePath)
    const [restoredProxy] = await database.select().from(videoMediaProxies).where(eq(videoMediaProxies.mediaId, media.id))
    expect(restoredProxy.originalRemovedAt).toBeNull()
    expect(await database.select().from(customShellMedia).where(eq(customShellMedia.id, upload.id))).toHaveLength(0)
  }, 60_000)

  it("Undo before the day is up keeps everything and deletes the copy made for it", async () => {
    const media = await insertMedia("undo.mov")
    const video = await insertVideo(media.id)
    await free.startFreeUp(userId, { videoIds: [video.id] }, { includeShared: false, timeZone: "UTC" }, database)
    await free.freeUpTick(database)
    const { made } = await freeRow(video.id)
    await free.undoFreeUp(userId, video.id, database)
    expect((await freeRow(video.id)).status).toBe("undone")
    expect(await database.select().from(videoRenderJobs).where(eq(videoRenderJobs.id, made[0].copyId))).toHaveLength(0)
    expect(await database.select().from(videoRenderJobs).where(eq(videoRenderJobs.id, video.exportId))).toHaveLength(1)
    expect(stand.deleted).not.toContain(media.storagePath)
    await expect(free.undoFreeUp(userId, video.id, database)).rejects.toThrow("isn't waiting to be freed")
  }, 60_000)

  it("refuses a draft and keeps a file another video uses, saying so in the receipt", async () => {
    const media = await insertMedia("shared.mov")
    const draft = await insertVideo(media.id, { exported: false })
    const [draftPlan] = await free.freeUpPlans(userId, { videoIds: [draft.id] }, database)
    expect(draftPlan.refused).toBe(NOT_FINISHED_MESSAGE)

    const finished = await insertVideo(media.id)
    const [plan] = await free.freeUpPlans(userId, { videoIds: [finished.id] }, database)
    expect(plan.originals[0].skipped).toBe("It is used somewhere else too, so it stays.")

    // The receipt names it as kept, with why.
    await free.startFreeUp(userId, { videoIds: [finished.id] }, { includeShared: false, timeZone: "UTC" }, database)
    await free.freeUpTick(database)
    await dayIsUp(finished.id)
    await free.freeUpTick(database)
    const receipt = (await database.select().from(customShellNotifications).where(eq(customShellNotifications.recipientUserId, userId))).find(
      (each) => each.message?.startsWith("Rain walk: ") && each.detail?.includes("shared.mov")
    )
    expect(receipt?.detail).toContain("shared.mov: It is used somewhere else too, so it stays.")
  }, 60_000)

  it("is the owner's alone", async () => {
    const media = await insertMedia("mine.mov")
    const video = await insertVideo(media.id)
    const stranger = (await insertUser(database)).id
    await expect(free.freeUpPlans(stranger, { videoIds: [video.id] }, database)).rejects.toThrow("Video not found")
    await expect(free.startFreeUp(stranger, { projectId: video.projectId }, { includeShared: false, timeZone: "UTC" }, database)).rejects.toThrow()
  })
})
