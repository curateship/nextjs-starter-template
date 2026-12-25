import { spawnSync } from "node:child_process"
import { copyFile, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { GRAIN_STRENGTHS } from "@/lib/video/grain-clean"
import type { ProjectTimeline } from "@/lib/video/timeline-schema"

/**
 * Real exports with Clean up grain on (`workspace/docs/clean-up-grain.md`),
 * measured in the finished files. The footage is dark, speckled anew on every
 * frame, with a white square crossing it and a tone that starts halfway, so
 * the picture and the sound both say what moment they came from.
 *
 * As in render-frame-shape.test.ts, only the media lookup and where each file
 * is read from are stood in for, and here the steadied copy too.
 */

const sources = vi.hoisted(() => ({ files: new Map<string, string>(), asked: [] as string[] }))

vi.mock("@/server/db", () => ({
  db: {
    select: () => ({
      from: () => ({
        where: async () => [{ id: "night", userId: "owner", fileType: "video", storagePath: "night" }],
      }),
    }),
  },
}))
vi.mock("@/server/video/render-sources", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/video/render-sources")>()
  return {
    ...real,
    openRenderSource: async (media: { storagePath: string }) => {
      sources.asked.push(media.storagePath)
      return { input: sources.files.get(media.storagePath)!, release: async () => undefined }
    },
  }
})
vi.mock("@/server/video/steady-copies", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/video/steady-copies")>()
  return {
    ...real,
    steadyCopiesForRender: async (clips: { id: string }[]) =>
      new Map(clips.map((clip) => [clip.id, { key: "night", mediaId: "night", storagePath: "steadied", fileSize: 1, fromMs: null, toMs: null }])),
  }
})

const { renderTimeline } = await import("@/server/video/render")

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0
const FPS = 30
const WIDTH = 720
const HEIGHT = 1280
// The still part of the picture, above the square.
const STILL = WIDTH * 600
const RATE = 8_000

type Clip = ProjectTimeline["tracks"][number]["clips"][number]

function ffmpeg(args: string[]) {
  const result = spawnSync("ffmpeg", ["-v", "error", ...args], { maxBuffer: 512 * 1024 * 1024 })
  if (result.status !== 0) throw new Error(result.stderr.toString())
  return result.stdout
}

/** Every frame of a film, in grey. */
function framesOf(file: string) {
  const raw = ffmpeg(["-i", file, "-an", "-pix_fmt", "gray", "-f", "rawvideo", "-"])
  const size = WIDTH * HEIGHT
  return Array.from({ length: raw.length / size }, (_, frame) => raw.subarray(frame * size, (frame + 1) * size))
}

/** How much the still top of the picture changes from one frame to the next, which is its speckle. */
function speckle(frames: Buffer[], from = 1, to = frames.length) {
  let total = 0
  for (let frame = from; frame < to; frame++)
    for (let at = 0; at < STILL; at++) total += Math.abs(frames[frame][at] - frames[frame - 1][at])
  return total / ((to - from) * STILL)
}

/** The left edge of the white square, in pixels. */
function squareAt(frame: Buffer) {
  const row = 940 * WIDTH
  return frame.subarray(row, row + WIDTH).findIndex((light) => light > 140)
}

function toneStartS(file: string) {
  const raw = ffmpeg(["-i", file, "-vn", "-ac", "1", "-ar", String(RATE), "-f", "f32le", "-"])
  const sound = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4)
  return sound.findIndex((level) => Math.abs(level) > 0.05) / RATE
}

function shot(extra: Partial<Clip> = {}): Clip {
  return {
    id: "shot",
    kind: "video",
    name: "Night",
    mediaId: "night",
    startMs: 0,
    durationMs: 2_000,
    trimStartMs: 1_000,
    sourceDurationMs: 4_000,
    ...extra,
  } as Clip
}

let dir = ""

async function render(name: string, clips: Clip[], over: Clip[] = []) {
  const timeline: ProjectTimeline = {
    aspect: "9:16",
    tracks: [
      ...(over.length ? [{ id: "over", muted: true, clips: over }] : []),
      { id: "base", muted: false, clips },
    ],
  }
  const result = await renderTimeline({ userId: "owner", aspect: "9:16", quality: "medium", frameRate: FPS, normalizeLoudness: false, timeline })
  const out = path.join(dir, `${name}.mp4`)
  await copyFile(result.filePath, out)
  await result.dispose()
  return out
}

beforeAll(async () => {
  if (!hasFfmpeg) return
  dir = await mkdtemp(path.join(tmpdir(), "render-grain-"))
  for (const [id, light] of [["night", "0x282828"], ["steadied", "0x585858"]] as const) {
    const file = path.join(dir, `${id}.mp4`)
    ffmpeg([
      "-f", "lavfi", "-i", `color=c=${light}:s=${WIDTH}x${HEIGHT}:r=${FPS}:d=4`,
      "-f", "lavfi", "-i", `color=c=white:s=80x80:r=${FPS}:d=4`,
      "-f", "lavfi", "-i", "aevalsrc='0.5*sin(2*PI*440*t)*gte(t,2)':d=4:s=48000",
      "-filter_complex", "[0][1]overlay=x='100*t':y=900,noise=c0s=18:c0f=t[v]",
      "-map", "[v]", "-map", "2:a", "-c:v", "libx264", "-crf", "10", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-c:a", "aac", file,
    ])
    sources.files.set(id, file)
  }
}, 60_000)

afterAll(async () => {
  if (dir) await rm(dir, { recursive: true, force: true })
})

describe.skipIf(!hasFfmpeg)("an export with Clean up grain on", () => {
  it("takes more speckle out at each strength, from the first frame, and moves neither picture nor sound", async () => {
    const [plain, light, medium, strong] = await Promise.all([
      render("plain", [shot()]),
      ...GRAIN_STRENGTHS.map((grain) => render(grain, [shot({ grain })])),
    ])
    const films = [plain, light, medium, strong].map(framesOf)
    const left = films.map((frames) => speckle(frames))
    expect(left[1]).toBeLessThan(left[0] * 0.8)
    expect(left[2]).toBeLessThan(left[1] * 0.8)
    expect(left[3]).toBeLessThan(left[2])
    expect(left[2]).toBeLessThan(left[0] * 0.5)
    // Half a second of the file before the clip was read first, so nothing settles on screen.
    expect(speckle(films[2], 1, 4)).toBeLessThan(speckle(films[2], 30, 60) * 1.1)
    for (const frame of [0, 1, 20, 59]) expect(Math.abs(squareAt(films[2][frame]) - squareAt(films[0][frame]))).toBeLessThanOrEqual(1)
    expect(films[2].length).toBe(films[0].length)
    expect(toneStartS(medium)).toBeCloseTo(1, 1)
    expect(Math.abs(toneStartS(medium) - toneStartS(plain))).toBeLessThan(0.005)
  }, 60_000)

  it("stays clean and in time across the parts of a longer export, with grain on some clips only", async () => {
    // Four small videos over one long shot: more than three at once is made in parts that start inside the shot.
    const over = [0, 1, 2, 3].map((index) =>
      shot({ id: `over-${index}`, startMs: index * 500, durationMs: 500, trimStartMs: 0, scale: 0.2, x: 0.8, y: 0.9 })
    )
    const [plain, clean] = await Promise.all([render("parts-plain", [shot()], over), render("parts-clean", [shot({ grain: "medium" })], over)])
    const [before, after] = [framesOf(plain), framesOf(clean)]
    expect(after.length).toBe(before.length)
    const whole = speckle(after)
    expect(whole).toBeLessThan(speckle(before) * 0.5)
    for (let frame = 1; frame < after.length; frame++) expect(speckle(after, frame, frame + 1)).toBeLessThan(whole * 1.6)
    for (let frame = 0; frame < after.length; frame += 7) expect(Math.abs(squareAt(after[frame]) - squareAt(before[frame]))).toBeLessThanOrEqual(1)
  }, 60_000)

  it("reads the steadied copy of a clip with Steady on too, and cleans it once", async () => {
    sources.asked = []
    const [once, both] = await Promise.all([render("once", [shot({ grain: "medium" })]), render("both", [shot({ grain: "medium", steady: true })])])
    const [a, b] = [framesOf(once), framesOf(both)]
    expect(b[30][0]).toBeGreaterThan(a[30][0] + 30)
    expect(speckle(b)).toBeGreaterThan(speckle(a) * 0.8)
    expect(new Set(sources.asked)).toEqual(new Set(["night", "steadied"]))
  }, 60_000)
})
