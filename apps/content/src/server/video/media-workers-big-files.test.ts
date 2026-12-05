import { spawnSync } from "node:child_process"
import { copyFile, mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import type { CustomShellDb } from "@/server/db"
import { uuid } from "@/server/auth/security"
import { customShellMedia, customShellNotifications } from "@/server/schema"
import { createTestDatabase, insertUser, insertWorkspace } from "@/server/test-support"
import { videoMediaFilmstrips, videoMediaProxies } from "@/server/video/schema"

/**
 * The media worker on a big video, run for real with ffmpeg: the frames wait
 * for the smooth copy and never download the original, the original is
 * downloaded once and kept, a finished copy sends a notice, and a full disk
 * makes the job wait instead of failing. The database is a test copy and
 * storage is a folder.
 */

const stand = vi.hoisted(() => ({
  db: null as unknown,
  // Where the stand-in bucket keeps what is uploaded to it.
  dir: "",
  files: new Map<string, string>(),
  downloads: [] as string[],
  uploads: [] as string[],
  deleted: [] as string[],
  diskFull: false,
}))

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
    stand.downloads.push(storagePath)
    await copyFile(stand.files.get(storagePath)!, file)
  },
}))
vi.mock("@/server/media/storage", () => ({
  uploadToR2: async (storagePath: string) => {
    stand.uploads.push(storagePath)
  },
  uploadFileToR2: async (storagePath: string, filePath: string) => {
    // Kept so a later download of the stored file finds it, outside the
    // worker's own folder, which it deletes once the job is done.
    const kept = path.join(stand.dir, `${path.basename(path.dirname(filePath))}-${path.basename(filePath)}.stored`)
    await copyFile(filePath, kept)
    stand.files.set(storagePath, kept)
  },
  deleteFromR2: async (storagePath: string) => {
    stand.deleted.push(storagePath)
  },
  // A range read, for the frame rate of a smooth copy made before it was kept.
  getFromR2: async (storagePath: string, range: string) => {
    const [, from, to] = /^bytes=(\d+)-(\d+)$/.exec(range)!
    const bytes = (await readFile(stand.files.get(storagePath)!)).subarray(Number(from), Number(to) + 1)
    return { Body: { transformToByteArray: async () => new Uint8Array(bytes) } }
  },
}))
vi.mock("@/server/video/project-thumbnails", () => ({
  projectThumbnailTick: async () => undefined,
}))
vi.mock("@/server/notifications/events", () => ({
  publishNotificationCreated: async () => undefined,
}))
vi.mock("@/server/video/disk-space", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/video/disk-space")>()
  return {
    ...real,
    requireFreeDisk: async (dir: string, bytes: number) => {
      if (stand.diskFull) throw new real.DiskFullError(bytes, 0)
      await real.requireFreeDisk(dir, bytes, async () => 1024 ** 4)
    },
  }
})

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0
const GB = 1024 * 1024 * 1024

async function until<T>(read: () => Promise<T | undefined>, timeoutMs = 60_000) {
  const end = Date.now() + timeoutMs
  for (;;) {
    const value = await read()
    if (value !== undefined) return value
    if (Date.now() > end) throw new Error("The worker did not finish in time")
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
}

describe("the smooth copy's time limit", () => {
  it("is four times the video's length, and never under thirty minutes", async () => {
    const { proxyTimeoutMs } = await import("@/server/video/media-workers")
    expect(proxyTimeoutMs(0)).toBe(30 * 60_000)
    expect(proxyTimeoutMs(5 * 60)).toBe(30 * 60_000)
    expect(proxyTimeoutMs(60 * 60)).toBe(240 * 60_000)
  })
})

describe.skipIf(!hasFfmpeg)("the media worker on a big video", () => {
  let dir = ""
  let database: CustomShellDb
  let close: () => Promise<void>
  let userId = ""
  let workspaceId = ""
  let videoMediaTick: () => Promise<void>

  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "worker-big-"))
    stand.dir = dir
    // This test's own kept-copies folder, made fresh, so nothing a previous
    // run kept is found.
    process.env.VIDEO_FILE_CACHE_DIR = path.join(dir, "cache")
    globalThis.__videoFileCache = undefined
    globalThis.__videoMediaWorkerState = undefined
    const testDb = await createTestDatabase()
    database = testDb.db
    close = () => testDb.client.close()
    stand.db = database
    userId = (await insertUser(database)).id
    workspaceId = (await insertWorkspace(database, { userId })).id
    ;({ videoMediaTick } = await import("@/server/video/media-workers"))
  })

  afterAll(async () => {
    // Jobs the tests don't wait for, such as a waveform and its loudness,
    // may still be writing into the kept-copies folder. Deleting it under
    // them fails with ENOTEMPTY, so the worker is let finish first.
    await until(async () => ((globalThis.__videoMediaWorkerState?.active ?? 0) === 0 ? true : undefined))
    await close?.()
    delete process.env.VIDEO_FILE_CACHE_DIR
    globalThis.__videoFileCache = undefined
    if (dir) await rm(dir, { recursive: true, force: true })
  })

  async function insertVideo(name: string, recordedSize: number, seconds = 3) {
    const file = path.join(dir, `${uuid()}.mp4`)
    // Long ones are drawn tiny and slow, so they are quick to make.
    const picture =
      seconds > 60
        ? `testsrc=size=64x36:rate=1:duration=${seconds}`
        : `testsrc=size=320x240:rate=30:duration=${seconds}`
    const run = spawnSync("ffmpeg", [
      "-v", "error", "-f", "lavfi", "-i", picture,
      "-f", "lavfi", "-i", `sine=frequency=440:duration=${seconds}`,
      "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", file,
    ])
    if (run.status !== 0) throw new Error(run.stderr.toString())
    const id = uuid()
    const storagePath = `${userId}/${id}_${name}`
    stand.files.set(storagePath, file)
    const timestamp = new Date()
    await database.insert(customShellMedia).values({
      id,
      workspaceId,
      userId,
      filename: `${id}_${name}`,
      originalName: name,
      // The row says how big the upload is; the file on disk stays small.
      fileSize: recordedSize,
      mimeType: "video/mp4",
      fileType: "video",
      storagePath,
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    return { id, storagePath }
  }

  async function statusOf(table: typeof videoMediaProxies | typeof videoMediaFilmstrips, mediaId: string) {
    const [row] = await database
      .select({ status: table.status, error: table.error })
      .from(table)
      .where(eq(table.mediaId, mediaId))
    return row
  }

  // The website calls the kick too, but has no ffmpeg and never runs the
  // ticker. A job it claimed would download the whole original, fail, and
  // spend one of the job's three tries.
  it("leaves a queued job to the worker when kicked from a process that never ticked", async () => {
    const { id, storagePath } = await insertVideo("queued.mov", 1024 * 1024)
    const now = new Date()
    await database.insert(videoMediaProxies).values({
      mediaId: id,
      status: "queued",
      profile: "h264-720p",
      createdAt: now,
      updatedAt: now,
    })
    const { kickVideoMediaWorker } = await import("@/server/video/media-workers")

    kickVideoMediaWorker()
    await new Promise((resolve) => setTimeout(resolve, 500))

    expect((await statusOf(videoMediaProxies, id))?.status).toBe("queued")
    expect(stand.downloads).not.toContain(storagePath)

    // The worker's own tick takes it.
    await videoMediaTick()
    await until(async () =>
      (await statusOf(videoMediaProxies, id))?.status === "ready" ? true : undefined
    )
  }, 120_000)

  it("makes frames only from the smooth copy, and downloads the original once", async () => {
    const { id, storagePath } = await insertVideo("beach.mov", 20 * GB)

    await videoMediaTick()
    await until(async () =>
      (await statusOf(videoMediaFilmstrips, id))?.status === "ready" ? true : undefined
    )

    expect((await statusOf(videoMediaProxies, id))?.status).toBe("ready")
    // The proxy job fetched the original once. The frames read the smooth
    // copy the proxy job kept, and fetched nothing.
    expect(stand.downloads.filter((path) => path === storagePath)).toHaveLength(1)
    expect(stand.downloads.filter((path) => path.startsWith("video/proxies/"))).toEqual([])
  }, 120_000)

  it("makes a rough 360p copy first on a video over 1GB, and deletes it once the smooth copy is ready", async () => {
    const { id } = await insertVideo("long-take.mov", 2 * GB)
    await videoMediaTick()
    await until(async () => ((await statusOf(videoMediaProxies, id))?.status === "ready" ? true : undefined))

    const rough = [...stand.files.keys()].find((key) => key.startsWith(`video/proxies/${userId}/${id}/rough-`))
    expect(rough).toBeDefined()
    // The 240-line test picture is never blown up to 360.
    const probe = spawnSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=height", "-of", "csv=p=0", stand.files.get(rough!)!])
    expect(probe.stdout.toString().trim()).toBe("240")
    const [row] = await database.select().from(videoMediaProxies).where(eq(videoMediaProxies.mediaId, id))
    expect(row.roughPath).toBeNull()
    expect(stand.deleted).toContain(rough)
  }, 120_000)

  it("makes no rough copy of a video of 1GB or less", async () => {
    const { id } = await insertVideo("small.mov", 50 * 1024 * 1024)
    await videoMediaTick()
    await until(async () => ((await statusOf(videoMediaProxies, id))?.status === "ready" ? true : undefined))
    expect([...stand.files.keys()].some((key) => key.startsWith(`video/proxies/${userId}/${id}/rough-`))).toBe(false)
  }, 120_000)

  it("spreads a long video's frames over sheets, one frame every five seconds", async () => {
    stand.uploads = []
    const { id } = await insertVideo("talk.mov", 50 * 1024 * 1024, 11 * 60)
    await videoMediaTick()
    await until(async () =>
      (await statusOf(videoMediaFilmstrips, id))?.status === "ready" ? true : undefined
    , 180_000)
    const [strip] = await database
      .select()
      .from(videoMediaFilmstrips)
      .where(eq(videoMediaFilmstrips.mediaId, id))
    // 11 minutes is 132 frames: a full sheet of 120 and one of 12. The file
    // ffmpeg makes runs a few milliseconds over, which can be one more.
    expect(strip).toMatchObject({ columns: 10, rowsPerSheet: 12, sheetCount: 2 })
    expect(Math.abs(strip.frameCount! - 132)).toBeLessThanOrEqual(1)
    const sheets = stand.uploads.filter((path) => path.startsWith(`video/filmstrips/`) && path.includes(id))
    expect(sheets).toHaveLength(2)
    expect(sheets[0]).toBe(strip.storagePath)
  }, 240_000)

  it("tells the owner the video is ready to edit", async () => {
    const notices = await database
      .select({ message: customShellNotifications.message })
      .from(customShellNotifications)
      .where(eq(customShellNotifications.recipientUserId, userId))
    expect(notices.map((notice) => notice.message)).toContain("beach.mov is ready to edit")
  })

  it("waits for room on a full disk, keeps its tries, and says why", async () => {
    stand.diskFull = true
    globalThis.__videoMediaWorkerState = undefined
    const { id } = await insertVideo("hour.mov", 30 * GB)

    await videoMediaTick()
    const waiting = await until(async () => {
      const row = await statusOf(videoMediaProxies, id)
      return row?.status === "queued" && row.error ? row : undefined
    })
    expect(waiting.error).toContain("Waiting for room on the server's disk")
    const [{ attempts }] = await database
      .select({ attempts: videoMediaProxies.attempts })
      .from(videoMediaProxies)
      .where(eq(videoMediaProxies.mediaId, id))
    expect(attempts).toBe(0)

    // Within the minute's wait, nothing new is claimed.
    await videoMediaTick()
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect((await statusOf(videoMediaProxies, id))?.status).toBe("queued")

    // Once there is room and the minute is up, it carries on.
    stand.diskFull = false
    globalThis.__videoMediaWorkerState!.diskWaitUntil = 0
    await videoMediaTick()
    await until(async () =>
      (await statusOf(videoMediaProxies, id))?.status === "ready" ? true : undefined
    )
  }, 120_000)

  // Frame-rate.md: the smooth copy keeps the original's frame rate and
  // length, and a copy made before they were kept is read once for them.
  it("keeps the frame rate and length, and reads them again for an older copy", async () => {
    const { id } = await insertVideo("rate.mov", 1024 * 1024)
    await videoMediaTick()
    const read = () =>
      database
        .select({ status: videoMediaProxies.status, frameRate: videoMediaProxies.frameRate, durationMs: videoMediaProxies.durationMs })
        .from(videoMediaProxies)
        .where(eq(videoMediaProxies.mediaId, id))
        .then(([row]) => row)
    const made = await until(async () => {
      const row = await read()
      return row?.status === "ready" ? row : undefined
    })
    expect(made.frameRate).toBe(30)
    expect(made.durationMs).toBeGreaterThan(2900)
    expect(made.durationMs).toBeLessThan(3100)

    await database
      .update(videoMediaProxies)
      .set({ frameRate: null, durationMs: null })
      .where(eq(videoMediaProxies.mediaId, id))
    await videoMediaTick()
    const again = await until(async () => {
      const row = await read()
      return row?.frameRate != null ? row : undefined
    })
    expect(again.frameRate).toBe(30)
    // Read from the copy rather than the original, whose sound can run a
    // few milliseconds longer.
    expect(Math.abs(again.durationMs! - made.durationMs!)).toBeLessThan(50)
  }, 120_000)
})
