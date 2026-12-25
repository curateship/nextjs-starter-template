import { spawnSync } from "node:child_process"
import { copyFile, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { uuid } from "@/server/auth/security"
import type { CustomShellDb } from "@/server/db"
import { customShellMedia } from "@/server/schema"
import { createTestDatabase, insertUser, insertWorkspace } from "@/server/test-support"
import { requestOwnedSteadyCopy } from "@/server/video/steady-copies"
import { videoMediaSteadyCopies } from "@/server/video/schema"
import { STEADY_ONLY, steadyCopyKey } from "@/lib/video/steady-span"

/**
 * The media worker making the preview's copies with their grain cleaned up
 * (`workspace/docs/clean-up-grain.md`), run for real: the database is a test
 * copy, ffmpeg is the one installed here, and storage is a folder.
 */

const stand = vi.hoisted(() => ({ db: null as unknown, dir: "", files: new Map<string, string>() }))

vi.mock("@/server/db", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  get db() {
    return stand.db
  },
}))
vi.mock("@/server/media/storage", () => ({
  getPublicMediaUrl: async (storagePath: string) => stand.files.get(storagePath)!,
  uploadFileToR2: async (storagePath: string, file: string) => {
    const kept = path.join(stand.dir, `${path.basename(storagePath)}`)
    await copyFile(file, kept)
    stand.files.set(storagePath, kept)
  },
  deleteFromR2: async () => undefined,
}))
vi.mock("@/server/video/project-thumbnails", () => ({ projectThumbnailTick: async () => undefined }))

const { videoMediaTick } = await import("@/server/video/media-workers")

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0
const hasVidstab = ["ffmpeg", "/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg"].some((command) =>
  /\bvidstabdetect\b/.test(spawnSync(command, ["-hide_banner", "-filters"]).stdout?.toString() ?? "")
)
const PART = { fromMs: 0, toMs: 2_000 }
const [WIDTH, HEIGHT] = [320, 180]

function ffmpeg(args: string[]) {
  const result = spawnSync("ffmpeg", ["-v", "error", ...args], { maxBuffer: 256 * 1024 * 1024 })
  if (result.status !== 0) throw new Error(result.stderr.toString())
  return result.stdout
}

function speckle(file: string) {
  const raw = ffmpeg(["-i", file, "-an", "-pix_fmt", "gray", "-f", "rawvideo", "-"])
  const size = WIDTH * HEIGHT
  let total = 0
  for (let at = size; at < raw.length; at++) total += Math.abs(raw[at] - raw[at - size])
  return total / (raw.length - size)
}

describe.skipIf(!hasFfmpeg)("the worker's copies with their grain cleaned up", () => {
  let database: CustomShellDb
  let close: () => Promise<void>
  let userId = ""
  let mediaId = ""
  let shot = ""

  beforeAll(async () => {
    process.env.CUSTOM_SHELL_R2_PUBLIC_URL ??= "https://video-media.example.test"
    stand.dir = await mkdtemp(path.join(tmpdir(), "worker-grain-"))
    const testDb = await createTestDatabase()
    database = testDb.db
    close = () => testDb.client.close()
    stand.db = database
    userId = (await insertUser(database)).id
    const workspaceId = (await insertWorkspace(database, { userId })).id
    shot = path.join(stand.dir, "night.mp4")
    ffmpeg([
      "-f", "lavfi", "-i", `color=c=0x303030:s=${WIDTH}x${HEIGHT}:r=30:d=3`, "-f", "lavfi", "-i", "sine=d=3",
      "-vf", "noise=c0s=16:c0f=t", "-c:v", "libx264", "-crf", "10", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", shot,
    ])
    mediaId = uuid()
    const at = new Date()
    stand.files.set(`${userId}/${mediaId}.mp4`, shot)
    await database.insert(customShellMedia).values({
      id: mediaId,
      workspaceId,
      userId,
      filename: `${mediaId}.mp4`,
      originalName: "night.mp4",
      fileSize: 1000,
      mimeType: "video/mp4",
      fileType: "video",
      storagePath: `${userId}/${mediaId}.mp4`,
      createdAt: at,
      updatedAt: at,
    })
  })

  afterAll(async () => {
    await close?.()
    if (stand.dir) await rm(stand.dir, { recursive: true, force: true })
  })

  async function made(kind: Parameters<typeof steadyCopyKey>[2]) {
    const id = steadyCopyKey(mediaId, PART, kind)
    for (let tries = 0; tries < 300; tries++) {
      const [row] = await database.select().from(videoMediaSteadyCopies).where(eq(videoMediaSteadyCopies.id, id))
      if (row.status === "ready") return stand.files.get(row.storagePath!)!
      if (row.status === "error") throw new Error(row.error ?? "failed")
      await videoMediaTick()
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    throw new Error("The worker did not finish in time")
  }

  it("cleans the part more at each strength, keeps its sound, and never needs the steadying tool", async () => {
    for (const grain of ["light", "medium", "strong"] as const) {
      const kind = { steady: false, grain }
      expect(await requestOwnedSteadyCopy(userId, mediaId, PART, { kind }, database)).toEqual({ status: "preparing" })
    }
    const left = [speckle(shot)]
    for (const grain of ["light", "medium", "strong"] as const) {
      const file = await made({ steady: false, grain })
      left.push(speckle(file))
      expect(ffmpeg(["-i", file, "-vn", "-f", "s16le", "-"]).length).toBeGreaterThan(100_000)
    }
    expect(left[1]).toBeLessThan(left[0] * 0.8)
    expect(left[2]).toBeLessThan(left[1] * 0.8)
    expect(left[3]).toBeLessThan(left[2])
  }, 60_000)

  it.skipIf(!hasVidstab)("makes the steadied copy an export waits for first, then one that is steadied and cleaned", async () => {
    const both = { steady: true, grain: "medium" } as const
    // Asked for the other way round, so the order is the worker's own.
    await requestOwnedSteadyCopy(userId, mediaId, PART, { kind: both }, database)
    await requestOwnedSteadyCopy(userId, mediaId, PART, {}, database)
    const [cleaned, steadied] = [await made(both), await made(STEADY_ONLY)]
    // Steadying sharpens too, which brings speckle up, so less of it goes than on a clip as shot.
    expect(speckle(cleaned)).toBeLessThan(speckle(steadied) * 0.8)
    const rows = await database.select().from(videoMediaSteadyCopies)
    const finished = (kind: Parameters<typeof steadyCopyKey>[2]) => rows.find((row) => row.id === steadyCopyKey(mediaId, PART, kind))!.generatedAt!
    expect(finished(STEADY_ONLY).getTime()).toBeLessThanOrEqual(finished(both).getTime())
  }, 60_000)
})
