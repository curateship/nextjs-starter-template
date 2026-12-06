import { spawnSync } from "node:child_process"
import { createServer, type Server } from "node:http"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { eq } from "drizzle-orm"
import sharp from "sharp"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import type { CustomShellDb } from "@/server/db"
import { uuid } from "@/server/auth/security"
import { customShellMedia } from "@/server/schema"
import { createTestDatabase, insertUser, insertWorkspace } from "@/server/test-support"
import { videoMediaRecordedDates } from "@/server/video/schema"

/**
 * The worker reading the day each file was filmed (media-panel.md, "List or
 * grid"), run for real: ffprobe reads each file over the web from a stand-in
 * bucket on this machine, as it reads live's from R2.
 */

const stand = vi.hoisted(() => ({
  db: null as unknown,
  files: new Map<string, string>(),
  baseUrl: "",
  // Every path the stand-in bucket was asked for.
  asked: [] as string[],
  // Paths it answers with this code instead of the file.
  refuse: new Map<string, number>(),
  // Paths it takes and never answers.
  hang: new Set<string>(),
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
vi.mock("@/server/media/storage", () => ({
  getPublicMediaUrl: async (storagePath: string) => `${stand.baseUrl}/${storagePath}`,
}))
vi.mock("@/server/video/project-thumbnails", () => ({
  projectThumbnailTick: async () => undefined,
}))
vi.mock("@/server/notifications/events", () => ({
  publishNotificationCreated: async () => undefined,
}))

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0

/** A moment, in the form `dayOf` gives it back. */
const utc = (iso: string) => new Date(iso).toISOString()

describe.skipIf(!hasFfmpeg)("reading the day a file was filmed", () => {
  let dir = ""
  let database: CustomShellDb
  let close: () => Promise<void>
  let server: Server
  let userId = ""
  let workspaceId = ""
  let bucketUrl = ""
  let readMissingRecordedDates: () => Promise<void>
  let order = 0
  // The storage path of the file inserted last.
  let lastPath = ""

  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "recorded-dates-"))
    // The stand-in bucket: serves what is in `stand.files` and answers 404 for the rest, with ranges, as R2 does.
    server = createServer(async (request, response) => {
      const key = decodeURIComponent(request.url!.slice(1))
      stand.asked.push(key)
      if (stand.hang.has(key)) return
      const refused = stand.refuse.get(key)
      if (refused) {
        response.writeHead(refused).end()
        return
      }
      const file = stand.files.get(key)
      if (!file) {
        response.writeHead(404).end()
        return
      }
      const bytes = await readFile(file)
      const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? "")
      if (range) {
        const from = Number(range[1])
        const to = range[2] ? Number(range[2]) : bytes.length - 1
        response.writeHead(206, {
          "Content-Range": `bytes ${from}-${to}/${bytes.length}`,
          "Content-Length": to - from + 1,
          "Accept-Ranges": "bytes",
        })
        response.end(bytes.subarray(from, to + 1))
        return
      }
      response.writeHead(200, { "Content-Length": bytes.length, "Accept-Ranges": "bytes" }).end(bytes)
    })
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
    const address = server.address()
    bucketUrl = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`
    stand.baseUrl = bucketUrl
    const testDb = await createTestDatabase()
    database = testDb.db
    close = () => testDb.client.close()
    stand.db = database
    userId = (await insertUser(database)).id
    workspaceId = (await insertWorkspace(database, { userId })).id
    ;({ readMissingRecordedDates } = await import("@/server/video/media-workers"))
  })

  afterAll(async () => {
    await close?.()
    server?.closeAllConnections()
    await new Promise((resolve) => server?.close(resolve))
    if (dir) await rm(dir, { recursive: true, force: true })
  })

  async function insertFile(name: string, mimeType: string, fileType: "video" | "image" | "audio", file: string | null) {
    const id = uuid()
    const storagePath = `${userId}/${id}_${name}`
    if (file) stand.files.set(storagePath, file)
    lastPath = storagePath
    // Each one a second newer than the last, so the newest-first order is known.
    const timestamp = new Date(Date.UTC(2026, 11, 5, 12, 0, order++))
    await database.insert(customShellMedia).values({
      id,
      workspaceId,
      userId,
      filename: `${id}_${name}`,
      originalName: name,
      fileSize: 1000,
      mimeType,
      fileType,
      storagePath,
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    return id
  }

  function makeWith(args: string[], name: string) {
    const file = path.join(dir, name)
    const run = spawnSync("ffmpeg", ["-v", "error", "-y", ...args, file])
    if (run.status !== 0) throw new Error(run.stderr.toString())
    return file
  }

  /** What the worker kept for a file; the moment in UTC, whatever zone the database answers in. */
  async function dayOf(mediaId: string) {
    const [row] = await database
      .select({ on: videoMediaRecordedDates.recordedOn, at: videoMediaRecordedDates.recordedAt })
      .from(videoMediaRecordedDates)
      .where(eq(videoMediaRecordedDates.mediaId, mediaId))
    return row && { on: row.on, at: row.at ? new Date(row.at).toISOString() : null }
  }

  it("reads a video's, a photo's and a sound's day, and keeps the rest as read with none", async () => {
    const video = makeWith(
      ["-f", "lavfi", "-i", "testsrc=d=1:s=160x120", "-metadata", "creation_time=2026-03-03T10:20:30Z", "-c:v", "libx264", "-preset", "ultrafast"],
      "filmed.mov"
    )
    const photo = path.join(dir, "taken.jpg")
    await sharp({ create: { width: 64, height: 48, channels: 3, background: "#808080" } })
      .jpeg()
      .withExif({ IFD2: { DateTimeOriginal: "2025:07:14 18:30:00" } })
      .toFile(photo)
    const sound = makeWith(["-f", "lavfi", "-i", "sine=d=1", "-metadata", "creation_time=2024-01-02T08:00:00Z", "-c:a", "aac"], "memo.m4a")
    const screenshot = makeWith(["-f", "lavfi", "-i", "testsrc=d=1:s=64x48", "-frames:v", "1"], "screenshot.png")

    const ids = {
      video: await insertFile("filmed.mov", "video/quicktime", "video", video),
      photo: await insertFile("taken.jpg", "image/jpeg", "image", photo),
      sound: await insertFile("memo.m4a", "audio/mp4", "audio", sound),
      screenshot: await insertFile("screenshot.png", "image/png", "image", screenshot),
      drawing: await insertFile("logo.svg", "image/svg+xml", "image", null),
      // Gone from the bucket: answered 404, which is the file's, not the network's.
      missing: await insertFile("gone.mp4", "video/mp4", "video", null),
    }

    await readMissingRecordedDates()

    // A camera's UTC time is kept as the moment; a photo's local day as the day.
    expect(await dayOf(ids.video)).toEqual({ on: null, at: utc("2026-03-03T10:20:30Z") })
    expect(await dayOf(ids.photo)).toEqual({ on: "2025-07-14", at: null })
    expect(await dayOf(ids.sound)).toEqual({ on: null, at: utc("2024-01-02T08:00:00Z") })
    expect(await dayOf(ids.screenshot)).toEqual({ on: null, at: null })
    expect(await dayOf(ids.drawing)).toEqual({ on: null, at: null })
    expect(await dayOf(ids.missing)).toEqual({ on: null, at: null })
  })

  it("leaves a file for the next tick when the bucket cannot be reached", async () => {
    const video = makeWith(["-f", "lavfi", "-i", "testsrc=d=1:s=160x120", "-c:v", "libx264", "-preset", "ultrafast"], "later.mp4")
    const id = await insertFile("later.mp4", "video/mp4", "video", video)
    // Nothing listens on port 9 of this machine, so the connection is refused.
    stand.baseUrl = "http://127.0.0.1:9"
    await expect(readMissingRecordedDates()).rejects.toThrow()
    expect(await dayOf(id)).toBeUndefined()

    stand.baseUrl = bucketUrl
    await readMissingRecordedDates()
    expect(await dayOf(id)).toEqual({ on: null, at: null })
  })

  it("reads a file whose name holds a space and a #", async () => {
    const video = makeWith(
      ["-f", "lavfi", "-i", "testsrc=d=1:s=160x120", "-metadata", "creation_time=2026-02-01T10:00:00Z", "-c:v", "libx264", "-preset", "ultrafast"],
      "odd-name.mp4"
    )
    const id = await insertFile("Day 1 #2.mp4", "video/mp4", "video", video)
    await readMissingRecordedDates()
    expect(await dayOf(id)).toEqual({ on: null, at: utc("2026-02-01T10:00:00Z") })
  })

  it("never follows the addresses in a playlist sent in as a video", async () => {
    const secret = `${userId}/inside-the-network.ts`
    const playlist = path.join(dir, "playlist.m3u8")
    await writeFile(playlist, `#EXTM3U\n#EXT-X-TARGETDURATION:1\n#EXTINF:1,\n${bucketUrl}/${secret}\n#EXT-X-ENDLIST\n`)
    const id = await insertFile("trick.m3u8", "video/mp4", "video", playlist)
    stand.asked = []
    await readMissingRecordedDates()
    expect(stand.asked).not.toContain(secret)
    expect(await dayOf(id)).toEqual({ on: null, at: null })
  })

  it("stops the round, keeping the file, when the bucket refuses ffprobe with a 403", async () => {
    const video = makeWith(["-f", "lavfi", "-i", "testsrc=d=1:s=160x120", "-c:v", "libx264", "-preset", "ultrafast"], "refused.mp4")
    const id = await insertFile("refused.mp4", "video/mp4", "video", video)
    stand.refuse.set(lastPath, 403)
    await expect(readMissingRecordedDates()).rejects.toThrow()
    expect(await dayOf(id)).toBeUndefined()
    stand.refuse.clear()
    await readMissingRecordedDates()
    expect(await dayOf(id)).toEqual({ on: null, at: null })
  })

  // ffprobe gives up on a silent connection after 30 seconds.
  it("keeps a file that never answers as read with no day, so the older files behind it are still read", { timeout: 120_000 }, async () => {
    const older = makeWith(
      ["-f", "lavfi", "-i", "testsrc=d=1:s=160x120", "-metadata", "creation_time=2025-05-05T10:00:00Z", "-c:v", "libx264", "-preset", "ultrafast"],
      "older.mp4"
    )
    const olderId = await insertFile("older.mp4", "video/mp4", "video", older)
    const silentId = await insertFile("silent.mp4", "video/mp4", "video", older)
    stand.hang.add(lastPath)
    await readMissingRecordedDates()
    expect(await dayOf(silentId)).toEqual({ on: null, at: null })
    expect(await dayOf(olderId)).toEqual({ on: null, at: utc("2025-05-05T10:00:00Z") })
  })
})
