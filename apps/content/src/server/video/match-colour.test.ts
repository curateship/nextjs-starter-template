import { spawnSync } from "node:child_process"
import { copyFile, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { colourEqFilter, UNTOUCHED_COLOUR, warmthFilter, type ClipColour } from "@/lib/video/clip-colour"
import { uuid } from "@/server/auth/security"
import type { CustomShellDb } from "@/server/db"
import { customShellMedia } from "@/server/schema"
import { createTestDatabase, insertUser, insertWorkspace } from "@/server/test-support"
import { videoMediaProxies } from "@/server/video/schema"

/**
 * Match others to this, read for real with ffmpeg (`workspace/docs/match-colour.md`):
 * a blue copy of a file comes back within a few levels of the good one once
 * its numbers go through the export's own filters. Storage is a folder.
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
// ffmpeg reads a file on disk as it does an address.
vi.mock("@/server/media/storage", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getPublicMediaUrl: async (storagePath: string) => stand.files.get(storagePath)!,
}))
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
const run = (args: string[]) => {
  const made = spawnSync("ffmpeg", ["-v", "error", "-y", ...args])
  if (made.status !== 0) throw new Error(made.stderr.toString())
  return made.stdout
}
const filtersOf = (colour: ClipColour) => [warmthFilter(colour), colourEqFilter(colour)].filter(Boolean).join(",") || "null"

describe.skipIf(!hasFfmpeg)("matching a file's colours", () => {
  let dir = ""
  let database: CustomShellDb
  let close: () => Promise<void>
  let userId = ""
  let workspaceId = ""
  let matchColours: typeof import("@/server/video/match-colour").matchColours
  const whole = [{ fromMs: 0, toMs: 3_000 }]

  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "match-"))
    process.env.VIDEO_FILE_CACHE_DIR = path.join(dir, "cache")
    globalThis.__videoFileCache = undefined
    const testDb = await createTestDatabase()
    database = testDb.db
    stand.db = database
    close = () => testDb.client.close()
    userId = (await insertUser(database)).id
    workspaceId = (await insertWorkspace(database, { userId })).id
    ;({ matchColours } = await import("@/server/video/match-colour"))
  })

  afterAll(async () => {
    await close?.()
    delete process.env.VIDEO_FILE_CACHE_DIR
    globalThis.__videoFileCache = undefined
    await rm(dir, { recursive: true, force: true })
  })

  // Clouds of soft colour, like a street out of focus: no black, white or full colour to cut off.
  const STREET = "gradients=s=320x180:r=10:d=3:c0=0x705848:c1=0xa8a090:c2=0x607080:c3=0x907868:nb_colors=4:seed=7:speed=0.02"

  async function insertMedia(name: string, filters: string, { copy = "ready", still = false, owner = userId } = {}) {
    const id = uuid()
    const storagePath = `${id}${still ? ".jpg" : ".mp4"}`
    const file = path.join(dir, storagePath)
    run(["-f", "lavfi", "-i", STREET, "-vf", `format=yuv420p,${filters}`, ...(still ? ["-frames:v", "1", "-q:v", "2"] : ["-c:v", "libx264", "-crf", "12", "-preset", "ultrafast"]), file])
    stand.files.set(storagePath, file)
    const at = new Date()
    await database.insert(customShellMedia).values({
      id, workspaceId, userId: owner, filename: storagePath, originalName: name, fileSize: 1024,
      mimeType: still ? "image/jpeg" : "video/mp4", fileType: still ? "image" : "video", storagePath: still ? storagePath : `original-${id}`, createdAt: at, updatedAt: at,
    })
    if (!still) {
      await database.insert(videoMediaProxies).values({
        mediaId: id, status: copy, profile: "h264-720p", storagePath: copy === "ready" ? storagePath : null, fileSize: 1024, createdAt: at, updatedAt: at,
      })
    }
    return { id, file }
  }

  /** A file's average red, green and blue once these numbers have gone through the export's filters. */
  const average = (file: string, colour: ClipColour) => [...run(["-i", file, "-frames:v", "1", "-vf", `format=yuv420p,${filtersOf(colour)},scale=1:1:flags=area,format=rgb24`, "-f", "rawvideo", "pipe:1"])]

  it("brings a blue, dark copy to within a few levels of the good file, a video and a picture", async () => {
    const good = await insertMedia("good.mp4", "null")
    // As a camera set for another light sees it.
    const cast = "colorchannelmixer=rr=0.86:gg=0.9:bb=0.98,format=yuv420p"
    const blue = await insertMedia("blue.mp4", cast)
    const still = await insertMedia("blue.jpg", cast, { still: true })
    const colours = await matchColours({
      userId,
      good: { mediaId: good.id, stretches: whole, colour: UNTOUCHED_COLOUR, look: null },
      files: [{ mediaId: blue.id, stretches: whole }, { mediaId: still.id, stretches: whole }],
      database,
    })
    const want = average(good.file, UNTOUCHED_COLOUR)
    for (const other of [blue, still]) {
      const before = average(other.file, UNTOUCHED_COLOUR)
      const after = average(other.file, colours[other.id])
      const apart = (from: number[]) => Math.max(...from.map((value, index) => Math.abs(value - want[index])))
      expect(apart(before)).toBeGreaterThan(14)
      // The sliders move blue to orange, not green to pink, and eq's saturation is a level green of itself.
      expect(apart(after)).toBeLessThanOrEqual(7)
      expect(apart(after)).toBeLessThan(apart(before) / 2)
    }
  }, 60_000)

  it("names a file that is still getting ready, or can't be read, and answers no numbers", async () => {
    const good = await insertMedia("good.mp4", "null")
    const waiting = await insertMedia("DJI_0007.MP4", "null", { copy: "queued" })
    const ask = (mediaId: string) =>
      matchColours({
        userId,
        good: { mediaId: good.id, stretches: whole, colour: UNTOUCHED_COLOUR, look: null },
        files: [{ mediaId, stretches: whole }],
        database,
      })
    await expect(ask(waiting.id)).rejects.toThrow('"DJI_0007.MP4" is still getting ready.')
    const broken = await insertMedia("broken.mp4", "null")
    stand.files.set(`${broken.id}.mp4`, path.join(dir, "missing.mp4"))
    await expect(ask(broken.id)).rejects.toThrow('"broken.mp4" could not be read.')
    // One failure lets go, so the next click is not told a match is running.
    await expect(ask(broken.id)).rejects.toThrow("could not be read")
  }, 60_000)

  it("never reads another person's file", async () => {
    const stranger = (await insertUser(database)).id
    const good = await insertMedia("good.mp4", "null")
    const theirs = await insertMedia("theirs.mp4", "null", { owner: stranger })
    await expect(
      matchColours({
        userId,
        good: { mediaId: good.id, stretches: whole, colour: UNTOUCHED_COLOUR, look: null },
        files: [{ mediaId: theirs.id, stretches: whole }],
        database,
      })
    ).rejects.toThrow("One of the files is not in Media any more.")
  }, 60_000)
})
