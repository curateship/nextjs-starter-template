import { spawnSync } from "node:child_process"
import { copyFile, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { NO_SCENES_MESSAGE, sceneSplitPoints } from "@/lib/video/scene-splits"
import { uuid } from "@/server/auth/security"
import type { CustomShellDb } from "@/server/db"
import { customShellMedia } from "@/server/schema"
import { createTestDatabase, insertUser, insertWorkspace } from "@/server/test-support"

/**
 * Split at scene changes, read for real with ffmpeg (`workspace/docs/scene-splits.md`):
 * a file of five shots of two seconds each has its four cuts found, from
 * wherever the clip starts reading. Storage is a folder.
 */

const stand = vi.hoisted(() => ({ db: null as unknown, files: new Map<string, string>() }))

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
vi.mock("@/server/video/disk-space", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/video/disk-space")>()
  return { ...real, requireFreeDisk: async (dir: string, bytes: number) => real.requireFreeDisk(dir, bytes, async () => 1024 ** 4) }
})

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0

describe.skipIf(!hasFfmpeg)("finding a clip's scene changes", () => {
  let dir = ""
  let database: CustomShellDb
  let close: () => Promise<void>
  let userId = ""
  let workspaceId = ""
  let findSceneChanges: typeof import("@/server/video/scene-splits").findSceneChanges

  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "scenes-"))
    process.env.VIDEO_FILE_CACHE_DIR = path.join(dir, "cache")
    globalThis.__videoFileCache = undefined
    const testDb = await createTestDatabase()
    database = testDb.db
    stand.db = database
    close = () => testDb.client.close()
    userId = (await insertUser(database)).id
    workspaceId = (await insertWorkspace(database, { userId })).id
    ;({ findSceneChanges } = await import("@/server/video/scene-splits"))
  })

  afterAll(async () => {
    await close?.()
    delete process.env.VIDEO_FILE_CACHE_DIR
    globalThis.__videoFileCache = undefined
    await rm(dir, { recursive: true, force: true })
  })

  async function insertMedia(pictures: string[]) {
    const file = path.join(dir, `${uuid()}.mp4`)
    const inputs = pictures.flatMap((picture) => ["-f", "lavfi", "-i", picture])
    const joined = pictures.map((_, index) => `[${index}:v]`).join("") + `concat=n=${pictures.length}:v=1:a=0[v]`
    const made = spawnSync("ffmpeg", ["-v", "error", ...inputs, "-filter_complex", joined, "-map", "[v]", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", file])
    if (made.status !== 0) throw new Error(made.stderr.toString())
    const id = uuid()
    const storagePath = `${userId}/${id}_shots.mp4`
    stand.files.set(storagePath, file)
    const at = new Date()
    await database.insert(customShellMedia).values({
      id, workspaceId, userId, filename: `${id}_shots.mp4`, originalName: "shots.mp4", fileSize: 1024 ** 2,
      mimeType: "video/mp4", fileType: "video", storagePath, createdAt: at, updatedAt: at,
    })
    return id
  }

  const shot = (colour: string) => `color=c=${colour}:s=320x240:r=30:d=2`

  it("finds each cut between shots, from wherever the clip starts reading", async () => {
    const mediaId = await insertMedia([shot("red"), shot("blue"), shot("green"), shot("white"), shot("black")])
    const whole = await findSceneChanges({ userId, mediaId, fromMs: 0, lengthMs: 10_000, database })
    expect(whole.map((ms) => Math.round(ms / 100) * 100)).toEqual([2_000, 4_000, 6_000, 8_000])

    // A clip trimmed to start 3 s in reads its cuts from there.
    const part = await findSceneChanges({ userId, mediaId, fromMs: 3_000, lengthMs: 6_000, database })
    expect(part.map((ms) => Math.round(ms / 100) * 100)).toEqual([1_000, 3_000, 5_000])
    // On a clip placed 10 s along the timeline and played at double speed.
    expect(sceneSplitPoints({ startMs: 10_000, durationMs: 3_000, speed: 2 }, part)).toEqual([
      10_000 + Math.round(part[1] / 2),
    ])
  }, 60_000)

  it("says so when there is no cut", async () => {
    const mediaId = await insertMedia([shot("red"), shot("red")])
    await expect(findSceneChanges({ userId, mediaId, fromMs: 0, lengthMs: 4_000, database })).rejects.toThrow(NO_SCENES_MESSAGE)
  }, 60_000)

  it("reads only the person's own files", async () => {
    const mediaId = await insertMedia([shot("red"), shot("blue")])
    const stranger = (await insertUser(database)).id
    await expect(findSceneChanges({ userId: stranger, mediaId, fromMs: 0, lengthMs: 4_000, database })).rejects.toThrow("Media not found")
  })
})
