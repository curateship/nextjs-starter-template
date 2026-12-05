import { spawnSync } from "node:child_process"
import { copyFile, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { eq, sql } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { uuid } from "@/server/auth/security"
import type { CustomShellDb } from "@/server/db"
import { customShellMedia, customShellNotifications } from "@/server/schema"
import { createTestDatabase, insertUser, insertWorkspace } from "@/server/test-support"
import { videoMediaTrims, videoProjectMedia, videoProjects, videoProjectVideos } from "@/server/video/schema"

/**
 * Trim to what's used, run for real with ffmpeg (`workspace/docs/trim-to-used.md`):
 * the plan, the file used elsewhere left whole, and the cut that moves the
 * video's clips onto a shorter file and deletes the original. The database
 * is a test copy and storage is a folder.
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
    const kept = path.join(stand.dir, `${uuid()}.stored.mp4`)
    await copyFile(filePath, kept)
    stand.files.set(storagePath, kept)
  },
  deleteFromR2: async (storagePath: string) => {
    stand.deleted.push(storagePath)
  },
  // The real one reads the storage settings through the shared connection, which the delete's transaction holds here.
  getPublicMediaUrl: async (storagePath: string) => `https://media.test/${storagePath}`,
}))
vi.mock("@/server/notifications/events", () => ({ publishNotificationCreated: async () => undefined }))
// The files say they are 400 MB; this machine's own free space is not the test's business.
vi.mock("@/server/video/disk-space", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/video/disk-space")>()
  return { ...real, requireFreeDisk: async (dir: string, bytes: number) => real.requireFreeDisk(dir, bytes, async () => 1024 ** 4) }
})

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0
const SECONDS = 40

describe.skipIf(!hasFfmpeg)("trimming a video's files to what it uses", () => {
  let database: CustomShellDb
  let close: () => Promise<void>
  let userId = ""
  let workspaceId = ""
  let trim: typeof import("@/server/video/trim-to-used")

  beforeAll(async () => {
    stand.dir = await mkdtemp(path.join(tmpdir(), "trim-used-"))
    process.env.VIDEO_FILE_CACHE_DIR = path.join(stand.dir, "cache")
    globalThis.__videoFileCache = undefined
    const testDb = await createTestDatabase()
    database = testDb.db
    stand.db = database
    close = () => testDb.client.close()
    userId = (await insertUser(database)).id
    workspaceId = (await insertWorkspace(database, { userId })).id
    trim = await import("@/server/video/trim-to-used")
  })

  afterAll(async () => {
    await close?.()
    delete process.env.VIDEO_FILE_CACHE_DIR
    globalThis.__videoFileCache = undefined
    await rm(stand.dir, { recursive: true, force: true })
  })

  /** A 40 second file with a keyframe every second, recorded as 400 MB. */
  async function insertMedia(name: string) {
    const file = path.join(stand.dir, `${uuid()}.mp4`)
    const made = spawnSync("ffmpeg", [
      "-v", "error", "-f", "lavfi", "-i", `testsrc=size=160x120:rate=30:duration=${SECONDS}`,
      "-f", "lavfi", "-i", `sine=frequency=440:duration=${SECONDS}`,
      "-c:v", "libx264", "-preset", "ultrafast", "-g", "30", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", file,
    ])
    if (made.status !== 0) throw new Error(made.stderr.toString())
    const id = uuid()
    const storagePath = `${userId}/${id}_${name}`
    stand.files.set(storagePath, file)
    const at = new Date()
    await database.insert(customShellMedia).values({
      id, workspaceId, userId, filename: `${id}_${name}`, originalName: name, fileSize: 400 * 1024 ** 2,
      mimeType: "video/mp4", fileType: "video", storagePath, createdAt: at, updatedAt: at,
    })
    return id
  }

  async function insertVideo(mediaId: string, clips: { id: string; startMs: number; trimStartMs: number; durationMs: number }[]) {
    const projectId = uuid()
    const id = uuid()
    const at = new Date()
    await database.insert(videoProjects).values({ id: projectId, userId, name: "Talk", createdAt: at, updatedAt: at })
    await database.insert(videoProjectMedia).values({ projectId, mediaId, createdAt: at })
    await database.insert(videoProjectVideos).values({
      id, projectId, userId, name: "Talk", aspect: "16:9",
      timeline: {
        aspect: "16:9",
        tracks: [{ id: "t1", muted: false, clips: clips.map((clip) => ({ ...clip, kind: "video", name: "talk.mp4", mediaId, sourceDurationMs: SECONDS * 1000 })) }],
      },
      createdAt: at, updatedAt: at,
    })
    return { id, projectId }
  }

  it("cuts the file down to the used parts and moves the clips onto it", async () => {
    const mediaId = await insertMedia("talk.mp4")
    const video = await insertVideo(mediaId, [
      { id: "a", startMs: 0, trimStartMs: 5_000, durationMs: 2_000 },
      { id: "b", startMs: 2_000, trimStartMs: 30_000, durationMs: 3_000 },
    ])

    const plan = await trim.trimPlan(userId, video.id, database)
    expect(plan.files).toHaveLength(1)
    expect(plan.files[0]).toMatchObject({ mediaId, skipped: null, ranges: [{ fromMs: 2_000, toMs: 10_000 }, { fromMs: 27_000, toMs: 36_000 }] })
    // 17 of 40 seconds kept: 23/40 of 400 MB freed.
    expect(plan.files[0].freedBytes).toBe(Math.round(400 * 1024 ** 2 * (23 / 40)))

    await trim.startTrim(userId, video.id, database)
    await expect(trim.startTrim(userId, video.id, database)).rejects.toThrow("being trimmed already")
    await trim.trimTick(database)

    const [job] = await database.select().from(videoMediaTrims).where(eq(videoMediaTrims.videoId, video.id))
    expect(job).toMatchObject({ status: "done", error: null })
    expect(job.freedBytes).toBeGreaterThan(0)

    const [row] = await database.select().from(videoProjectVideos).where(eq(videoProjectVideos.id, video.id))
    const clips = (row.timeline as { tracks: { clips: { id: string; mediaId: string; trimStartMs: number; sourceDurationMs: number }[] }[] }).tracks[0].clips
    const nextId = clips[0].mediaId
    expect(nextId).not.toBe(mediaId)
    expect(clips[1].mediaId).toBe(nextId)
    // Parts start on whole seconds, the keyframes: 2 to 10 s, then 27 to 36 s at 8 s in.
    expect(clips[0].trimStartMs).toBe(3_000)
    expect(clips[1].trimStartMs).toBe(11_000)
    expect(clips[0].sourceDurationMs).toBeGreaterThan(16_000)
    expect(clips[0].sourceDurationMs).toBeLessThan(18_000)

    // The kept file is in the library and the project's Media; the original is gone.
    expect(await database.select().from(customShellMedia).where(eq(customShellMedia.id, mediaId))).toHaveLength(0)
    const [kept] = await database.select().from(customShellMedia).where(eq(customShellMedia.id, nextId))
    expect(kept).toMatchObject({ originalName: "talk.mp4", fileType: "video" })
    expect(await database.select().from(videoProjectMedia).where(eq(videoProjectMedia.mediaId, nextId))).toHaveLength(1)

    // The picture 5 s into the original is the one 3 s into the kept file.
    const frameAt = (file: string, seconds: number) =>
      spawnSync("ffmpeg", ["-v", "error", "-ss", String(seconds), "-i", file, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "gray", "-"]).stdout
    const original = [...stand.files.entries()].find(([key]) => key.includes(mediaId))![1]
    const cut = stand.files.get(kept.storagePath)!
    const before = frameAt(original, 5)
    const after = frameAt(cut, 3)
    const differing = before.reduce((sum, value, index) => sum + (Math.abs(value - after[index]) > 8 ? 1 : 0), 0)
    expect(differing / before.length).toBeLessThan(0.02)

    const [notice] = await database.select().from(customShellNotifications).where(eq(customShellNotifications.recipientUserId, userId))
    expect(notice.message).toMatch(/^Trimmed to what's used: about \d+ MB freed$/)
  }, 60_000)

  it("leaves a file whole when another video uses it too", async () => {
    const mediaId = await insertMedia("shared.mp4")
    const first = await insertVideo(mediaId, [{ id: "a", startMs: 0, trimStartMs: 0, durationMs: 2_000 }])
    await insertVideo(mediaId, [{ id: "b", startMs: 0, trimStartMs: 20_000, durationMs: 2_000 }])

    const plan = await trim.trimPlan(userId, first.id, database)
    expect(plan.files[0]).toMatchObject({ mediaId, skipped: "It is used somewhere else too, so it stays whole.", freedBytes: 0 })
    await expect(trim.startTrim(userId, first.id, database)).rejects.toThrow("Nothing to trim")
  })

  it("leaves a file whole that a project uses as its look", async () => {
    const mediaId = await insertMedia("saved.mp4")
    const video = await insertVideo(mediaId, [{ id: "a", startMs: 0, trimStartMs: 0, durationMs: 2_000 }])
    await database.execute(sql`update video_projects set style_media_id = ${mediaId} where id = ${video.projectId}`)
    const plan = await trim.trimPlan(userId, video.id, database)
    expect(plan.files[0].skipped).toBe("It is used somewhere else too, so it stays whole.")
  })

  it("cuts nothing and says so when the video stopped using the file after the press", async () => {
    const mediaId = await insertMedia("dropped.mp4")
    const video = await insertVideo(mediaId, [{ id: "a", startMs: 0, trimStartMs: 0, durationMs: 2_000 }])
    await trim.startTrim(userId, video.id, database)
    await database.execute(sql`update video_project_videos set timeline = jsonb_set(timeline, '{tracks,0,clips}', '[]'::jsonb) where id = ${video.id}`)
    await trim.trimTick(database)
    const [job] = await database.select().from(videoMediaTrims).where(eq(videoMediaTrims.videoId, video.id))
    expect(job).toMatchObject({ status: "done", error: null, freedBytes: 0 })
    expect(await database.select().from(customShellMedia).where(eq(customShellMedia.id, mediaId))).toHaveLength(1)
    const notices = await database.select().from(customShellNotifications).where(eq(customShellNotifications.recipientUserId, userId))
    expect(notices.some((each) => each.message === "Nothing was trimmed")).toBe(true)
  })

  it("leaves a file whole when nearly all of it is used", async () => {
    const mediaId = await insertMedia("full.mp4")
    const video = await insertVideo(mediaId, [{ id: "a", startMs: 0, trimStartMs: 1_000, durationMs: 37_000 }])
    const plan = await trim.trimPlan(userId, video.id, database)
    expect(plan.files[0].skipped).toBe("Nearly all of it is used.")
  })

  it("is the owner's alone", async () => {
    const mediaId = await insertMedia("mine.mp4")
    const video = await insertVideo(mediaId, [{ id: "a", startMs: 0, trimStartMs: 0, durationMs: 2_000 }])
    const stranger = (await insertUser(database)).id
    await expect(trim.trimPlan(stranger, video.id, database)).rejects.toThrow("Video not found")
  })
})
