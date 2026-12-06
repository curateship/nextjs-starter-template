import { spawnSync } from "node:child_process"
import { createServer, type Server } from "node:http"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import type { CustomShellDb } from "@/server/db"
import { uuid } from "@/server/auth/security"
import { customShellMedia } from "@/server/schema"
import { createTestDatabase, insertUser, insertWorkspace } from "@/server/test-support"
import { videoMediaProxies } from "@/server/video/schema"

/**
 * The worker reading each original's frame size for the Export window's 4K
 * row (4k-export.md), run for real: ffprobe reads each file over the web from
 * a stand-in bucket on this machine, as it reads live's from R2.
 */

const stand = vi.hoisted(() => ({
  db: null as unknown,
  files: new Map<string, string>(),
  baseUrl: "",
  // Every path the stand-in bucket was asked for.
  asked: [] as string[],
  // Paths it answers with this code instead of the file.
  refuse: new Map<string, number>(),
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

describe.skipIf(!hasFfmpeg)("reading the size an original was filmed at", () => {
  let dir = ""
  let database: CustomShellDb
  let close: () => Promise<void>
  let server: Server
  let userId = ""
  let workspaceId = ""
  let bucketUrl = ""
  let readMissingSourceSizes: () => Promise<void>
  let lastPath = ""

  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "source-sizes-"))
    // The stand-in bucket: serves what is in `stand.files` and answers 404 for the rest, with ranges, as R2 does.
    server = createServer(async (request, response) => {
      const key = decodeURIComponent(request.url!.slice(1))
      stand.asked.push(key)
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
    ;({ readMissingSourceSizes } = await import("@/server/video/media-workers"))
  })

  afterAll(async () => {
    await close?.()
    server?.closeAllConnections()
    await new Promise((resolve) => server?.close(resolve))
    if (dir) await rm(dir, { recursive: true, force: true })
  })

  /** A video whose smooth copy is ready and whose size was never read, as live's were before. */
  async function insertVideo(name: string, file: string | null) {
    const id = uuid()
    const storagePath = `${userId}/${id}_${name}`
    if (file) stand.files.set(storagePath, file)
    lastPath = storagePath
    await database.insert(customShellMedia).values({
      id,
      workspaceId,
      userId,
      filename: `${id}_${name}`,
      originalName: name,
      fileSize: 1000,
      mimeType: "video/mp4",
      fileType: "video",
      storagePath,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    await database.insert(videoMediaProxies).values({ mediaId: id, status: "ready", profile: "h264-720p", storagePath: `${storagePath}.copy.mp4`, createdAt: new Date(), updatedAt: new Date() })
    return id
  }

  function video(name: string, size: string) {
    const file = path.join(dir, name)
    const run = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `testsrc=d=1:s=${size}`, "-c:v", "libx264", "-preset", "ultrafast", file])
    if (run.status !== 0) throw new Error(run.stderr.toString())
    return file
  }

  async function sizeOf(mediaId: string) {
    const [row] = await database
      .select({ width: videoMediaProxies.sourceWidth, height: videoMediaProxies.sourceHeight })
      .from(videoMediaProxies)
      .where(eq(videoMediaProxies.mediaId, mediaId))
    return row
  }

  it("reads a wide and a tall video's frame size", async () => {
    const wide = await insertVideo("wide.mp4", video("wide.mp4", "320x180"))
    const tall = await insertVideo("tall #1.mp4", video("tall.mp4", "180x320"))
    await readMissingSourceSizes()
    expect(await sizeOf(wide)).toEqual({ width: 320, height: 180 })
    expect(await sizeOf(tall)).toEqual({ width: 180, height: 320 })
  })

  it("keeps a file that is not a video as 0 by 0, and does not ask again", async () => {
    const broken = path.join(dir, "broken.mp4")
    await writeFile(broken, "not a video")
    const id = await insertVideo("broken.mp4", broken)
    await readMissingSourceSizes()
    expect(await sizeOf(id)).toEqual({ width: 0, height: 0 })
    stand.asked = []
    await readMissingSourceSizes()
    expect(stand.asked).not.toContain(lastPath)
  })

  it("leaves a file for the next tick when the bucket refuses or cannot be reached", async () => {
    const id = await insertVideo("later.mp4", video("later.mp4", "320x180"))
    stand.refuse.set(lastPath, 403)
    await expect(readMissingSourceSizes()).rejects.toThrow()
    expect(await sizeOf(id)).toEqual({ width: null, height: null })
    stand.refuse.clear()
    // Nothing listens on port 9 of this machine, so the connection is refused.
    stand.baseUrl = "http://127.0.0.1:9"
    await expect(readMissingSourceSizes()).rejects.toThrow()
    expect(await sizeOf(id)).toEqual({ width: null, height: null })
    stand.baseUrl = bucketUrl
    await readMissingSourceSizes()
    expect(await sizeOf(id)).toEqual({ width: 320, height: 180 })
  })
})
