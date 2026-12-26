import { spawnSync } from "node:child_process"
import { copyFile, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { BACKDROP_DARKNESS, BACKDROP_OUTLINES, BACKDROP_FRAME } from "@/lib/video/end-screen-backdrop"
import { withIntroOutro } from "@/lib/video/intro-outro"
import type { AspectRatio, ProjectTimeline } from "@/lib/video/timeline-schema"

/**
 * Real exports with the end screen backdrop (youtube/end-screen.md), measured
 * in the finished files. Only the media lookup and where each file is read
 * from are stood in for, as in render-fades.test.ts.
 */

const sources = vi.hoisted(() => ({ files: new Map<string, string>() }))
vi.mock("@/server/db", () => ({
  db: {
    select: () => ({
      from: () => ({
        where: async () => [...sources.files.keys()].map((id) => ({ id, userId: "owner", fileType: "video", storagePath: id })),
      }),
    }),
  },
}))
vi.mock("@/server/video/render-sources", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/video/render-sources")>()),
  openRenderSource: async (media: { storagePath: string }) => ({
    input: sources.files.get(media.storagePath)!,
    release: async () => undefined,
  }),
}))

const { renderTimeline } = await import("@/server/video/render")
const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0

type Clip = ProjectTimeline["tracks"][number]["clips"][number]
const GREY = 200
const DARK = GREY * (1 - BACKDROP_DARKNESS)

function ffmpeg(args: string[]) {
  const result = spawnSync("ffmpeg", ["-v", "error", ...args], { maxBuffer: 256 * 1024 * 1024 })
  if (result.status !== 0) throw new Error(result.stderr.toString())
  return result.stdout
}

let dir = ""
beforeAll(async () => {
  if (!hasFfmpeg) return
  dir = await mkdtemp(path.join(tmpdir(), "render-end-screen-"))
  // One file for the walk and the outro: the stand-in library answers with every file it holds.
  const file = path.join(dir, "walk.mp4")
  ffmpeg(["-f", "lavfi", "-i", `color=c=0x${GREY.toString(16).repeat(3)}:s=320x180:r=30:d=30`, "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-color_range", "tv", file])
  sources.files.set("walk", file)
})
afterAll(async () => {
  if (dir) await rm(dir, { recursive: true, force: true })
})

const walk = (durationMs: number, extra: Partial<Clip> = {}): Clip => ({
  id: "walk", kind: "video", name: "Walk", mediaId: "walk", startMs: 0, durationMs, trimStartMs: 0, sourceDurationMs: 30_000, ...extra,
})
const film = (durationMs: number, more: Partial<ProjectTimeline> = {}): ProjectTimeline => ({
  aspect: "16:9",
  tracks: [{ id: "walk", muted: false, clips: [walk(durationMs)] }],
  endScreenBackdrop: { video: "", subscribe: "" },
  ...more,
})
let made = 0
async function exported(timeline: ProjectTimeline, { quality = "low", aspect = "16:9", ...more }: { quality?: "low" | "high" | "4k"; aspect?: AspectRatio; videosPerPart?: number } = {}) {
  const result = await renderTimeline({ userId: "owner", timeline, aspect, quality, frameRate: 30, normalizeLoudness: false, ...more })
  const file = path.join(dir, `out-${(made += 1)}.mp4`)
  await copyFile(result.filePath, file)
  await result.dispose()
  return { file, width: result.width, height: result.height }
}
type Box = { left: number; top: number; right: number; bottom: number }
/** The brightness of a box of one frame: its mean, and its brightest dot. */
function look({ file, width, height }: { file: string; width: number; height: number }, seconds: number, box: Box = CORNER) {
  const frame = ffmpeg(["-ss", String(seconds), "-i", file, "-frames:v", "1", "-pix_fmt", "gray", "-f", "rawvideo", "-"])
  let total = 0
  let count = 0
  let brightest = 0
  for (let y = Math.round(box.top * height); y < Math.round(box.bottom * height); y++) {
    for (let x = Math.round(box.left * width); x < Math.round(box.right * width); x++) {
      total += frame[y * width + x]
      brightest = Math.max(brightest, frame[y * width + x])
      count += 1
    }
  }
  return { mean: total / count, brightest }
}
// Away from both spots and their words.
const CORNER: Box = { left: 0.4, top: 0.05, right: 0.6, bottom: 0.15 }
const share = (value: number, whole: number) => value / whole
/** Where the words over a spot are. */
const overSpot = (id: "video" | "subscribe"): Box => {
  const one = BACKDROP_OUTLINES.find((outline) => outline.id === id)!
  const bottom = share(one.y, BACKDROP_FRAME.height)
  return { left: share(one.x, BACKDROP_FRAME.width), right: Math.min(1, share(one.x + one.width, BACKDROP_FRAME.width)), top: bottom - 0.07, bottom: bottom - 0.012 }
}

describe.skipIf(!hasFfmpeg).concurrent("an export with the end screen backdrop", () => {
  it("darkens the last 20 seconds and nothing before, coming in over half a second", async () => {
    const out = await exported(film(24_000))
    expect(look(out, 3.9).mean).toBeCloseTo(GREY, -1)
    const between = look(out, 4.25).mean
    expect(between).toBeGreaterThan(DARK + 20)
    expect(between).toBeLessThan(GREY - 20)
    for (const at of [4.6, 12, 23.9]) expect(Math.abs(look(out, at).mean - DARK)).toBeLessThan(5)
  }, 60_000)

  it("draws the outline round both spots, in Small, 1080p and 4K", async () => {
    for (const quality of ["low", "high", "4k"] as const) {
      const out = await exported(film(1_500), { quality })
      for (const { x, y, width, height } of BACKDROP_OUTLINES) {
        const middle = share(y + height / 2, BACKDROP_FRAME.height)
        const edge = { top: middle - 0.02, bottom: middle + 0.02, left: share(x - 8, BACKDROP_FRAME.width), right: share(x + 8, BACKDROP_FRAME.width) }
        expect(look(out, 1.2, edge).brightest).toBeGreaterThan(DARK + 60)
        // Inside the spot there is only the darker walk.
        const inside = { top: middle - 0.02, bottom: middle + 0.02, left: share(x + width / 2 - 40, BACKDROP_FRAME.width), right: share(x + width / 2 + 40, BACKDROP_FRAME.width) }
        expect(look(out, 1.2, inside).brightest).toBeLessThan(DARK + 12)
      }
    }
  }, 90_000)

  it("puts each spot's words over it, and none from an empty box", async () => {
    const out = await exported(film(1_500, { endScreenBackdrop: { video: "Watch next", subscribe: "" } }))
    expect(look(out, 1.2, overSpot("video")).brightest).toBeGreaterThan(220)
    expect(look(out, 1.2, overSpot("subscribe")).brightest).toBeLessThan(DARK + 12)
  }, 60_000)

  it("leaves words on a track above the footage and the progress bar bright, and darkens a track below", async () => {
    const block = (id: string, x: number): Clip => ({
      id, kind: "text", name: id, text: "████", fontId: "inter", color: "#ffffff", fontSize: 120, x, y: 0.2, startMs: 0, durationMs: 1_500, trimStartMs: 0,
    })
    const half = walk(1_500, { kind: "image", id: "small", scale: 0.3, x: 0.8, y: 0.2 })
    const tracks = [
      { id: "above", muted: false, clips: [block("above", 0.25)] },
      { id: "small", muted: false, clips: [{ ...half, kind: "video" as const }] },
      { id: "walk", muted: false, clips: [walk(1_500)] },
    ]
    const out = await exported(film(1_500, { tracks, progressBar: { edge: "top", color: "#ffffff", thickness: 40, inset: 0 } }))
    expect(look(out, 1.2, { left: 0.2, right: 0.3, top: 0.15, bottom: 0.25 }).brightest).toBeGreaterThan(240)
    expect(look(out, 1.2, { left: 0.75, right: 0.85, top: 0.17, bottom: 0.23 }).mean).toBeCloseTo(GREY, -1)
    expect(look(out, 1.2, { left: 0.1, right: 0.4, top: 0.005, bottom: 0.02 }).mean).toBeGreaterThan(240)
    // The same words under a see-through gap in the footage go darker with it.
    const under = await exported(film(1_500, { tracks: [{ id: "walk", muted: false, clips: [walk(1_500, { fit: "contain" })] }, { id: "below", muted: false, clips: [block("below", 0.25)] }] }))
    expect(look(under, 1.2, { left: 0.2, right: 0.3, top: 0.15, bottom: 0.25 }).brightest).toBeLessThan(DARK + 12)
  }, 90_000)

  it("counts the outro it really adds, and carries on over it", async () => {
    const wrapped = withIntroOutro(film(20_000), { outro: { mediaId: "walk", durationMs: 5_000 } })
    const out = await exported(wrapped)
    expect(look(out, 4.9).mean).toBeCloseTo(GREY, -1)
    for (const at of [5.7, 19, 24]) expect(Math.abs(look(out, at).mean - DARK)).toBeLessThan(5)
    // The Export window can leave the outro out; then the 20 seconds are the timeline's own.
    const without = await exported(film(20_000))
    expect(Math.abs(look(without, 0.7).mean - DARK)).toBeLessThan(5)
  }, 60_000)

  it("is the same in an export made in parts", async () => {
    const shots = Array.from({ length: 6 }, (_, index) => walk(4_000, { id: `shot-${index}`, startMs: index * 4_000, trimStartMs: index * 4_000 }))
    const timeline = film(24_000, { tracks: [{ id: "walk", muted: false, clips: shots }], endScreenBackdrop: { video: "Watch next", subscribe: "Subscribe" } })
    const [whole, parts] = await Promise.all([exported(timeline, { videosPerPart: Infinity }), exported(timeline, { videosPerPart: 1 })])
    for (const at of [3.9, 4.1, 4.3, 4.6, 7.97, 8.03, 15, 23.9]) {
      expect(Math.abs(look(whole, at).mean - look(parts, at).mean)).toBeLessThan(3)
      expect(Math.abs(look(whole, at, overSpot("video")).mean - look(parts, at, overSpot("video")).mean)).toBeLessThan(3)
    }
  }, 90_000)

  it("draws nothing on a tall export, or on a video with no backdrop", async () => {
    const tall = await exported(film(1_500), { aspect: "9:16" })
    expect(look(tall, 1.2, { left: 0.4, right: 0.6, top: 0.48, bottom: 0.52 }).mean).toBeCloseTo(GREY, -1)
    const plain = await exported(film(1_500, { endScreenBackdrop: undefined }))
    expect(look(plain, 1.2).mean).toBeCloseTo(GREY, -1)
  }, 60_000)
})
