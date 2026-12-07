import { spawnSync } from "node:child_process"
import { copyFile, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

/**
 * A real export made in parts against the same film made in one pass
 * (export-in-parts.md). Only the media lookup and where each file is read
 * from are stood in for; the rest is the export's own graph run by this
 * machine's ffmpeg.
 */

const sources = vi.hoisted(() => ({ files: new Map<string, string>() }))
const ffmpegRuns = vi.hoisted(() => ({ args: [] as string[][] }))

vi.mock("@/server/db", () => ({
  db: {
    select: () => ({
      from: () => ({
        where: async () =>
          [...sources.files.keys()].map((id) => ({
            id,
            userId: "owner",
            fileType: id.endsWith("-sound") ? "audio" : "video",
            storagePath: id,
          })),
      }),
    }),
  },
}))

vi.mock("@/server/video/render-sources", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/video/render-sources")>()
  return {
    ...real,
    openRenderSource: async (media: { storagePath: string }) => ({
      input: sources.files.get(media.storagePath)!,
      release: async () => undefined,
    }),
  }
})

vi.mock("@/server/video/ffmpeg", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/video/ffmpeg")>()
  return {
    ...real,
    runFfmpeg: (args: string[], ...rest: Parameters<typeof real.runFfmpeg> extends [unknown, ...infer R] ? R : never) => {
      ffmpegRuns.args.push(args)
      return real.runFfmpeg(args, ...rest)
    },
  }
})

const { renderTimeline } = await import("@/server/video/render")

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0

const RATE = 8_000

function ffmpeg(args: string[]) {
  const result = spawnSync("ffmpeg", ["-v", "error", ...args], { maxBuffer: 64 * 1024 * 1024 })
  if (result.status !== 0) throw new Error(result.stderr.toString())
  return result.stdout
}

/** Every frame's mean brightness, 0 black to 255 white. */
function frames(file: string) {
  const raw = ffmpeg(["-i", file, "-vf", "scale=16:16", "-pix_fmt", "gray", "-f", "rawvideo", "-"])
  const means: number[] = []
  for (let at = 0; at + 256 <= raw.length; at += 256) {
    let total = 0
    for (let pixel = at; pixel < at + 256; pixel++) total += raw[pixel]
    means.push(total / 256)
  }
  return means
}

/** How loud each 50 ms of the sound is. */
function loudness(file: string) {
  const raw = ffmpeg(["-i", file, "-ac", "1", "-ar", String(RATE), "-f", "f32le", "-"])
  const sound = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4)
  const window = RATE / 20
  const levels: number[] = []
  for (let at = 0; at + window <= sound.length; at += window) {
    let total = 0
    for (let one = at; one < at + window; one++) total += sound[one] ** 2
    levels.push(Math.sqrt(total / window))
  }
  return levels
}

const shot = (id: string, startMs: number, durationMs: number, trimStartMs: number, extra = {}) => ({
  id,
  kind: "video" as const,
  name: id,
  mediaId: "take",
  startMs,
  durationMs,
  trimStartMs,
  sourceDurationMs: 8_000,
  ...extra,
})

const words = {
  id: "words",
  muted: false,
  clips: [
    { id: "title", kind: "text" as const, name: "Title", text: "Across the joins", x: 0.5, y: 0.8, color: "#ffffff", fontId: "inter", startMs: 500, durationMs: 5_000, trimStartMs: 0, fontSize: 60 },
  ],
}

const music = {
  id: "music",
  muted: false,
  clips: [
    { id: "tone", kind: "audio" as const, name: "Tone", mediaId: "tone-sound", startMs: 700, durationMs: 4_600, trimStartMs: 0, sourceDurationMs: 7_000 },
  ],
}

/**
 * Six one-second shots at 30 frames a second: a crossfade, a fade in, words
 * across the joins and music under them.
 */
const PLAIN = {
  fps: 30,
  timeline: {
    aspect: "9:16" as const,
    tracks: [
      words,
      {
        id: "footage",
        muted: false,
        clips: [
          shot("a", 0, 1_000, 0),
          shot("b", 1_000, 1_000, 4_000),
          shot("c", 2_000, 1_000, 1_500, { transition: { kind: "crossfade", durationMs: 300 } }),
          shot("d", 3_000, 1_000, 6_000),
          shot("e", 4_000, 1_000, 2_200),
          shot("f", 5_000, 1_000, 500, { fadeInMs: 400, pictureFadeInMs: 400 }),
        ],
      },
      music,
    ],
  },
}

/**
 * At 60 frames a second, with clip edges between frames: a dip and a slide
 * on cuts, a looped clip and a sped up one that parts start inside, and a
 * progress bar that has to carry on across every join.
 */
const HARD = {
  fps: 60,
  timeline: {
    aspect: "9:16" as const,
    progressBar: { edge: "bottom", color: "#ffffff", thickness: 40, inset: 0 },
    tracks: [
      words,
      {
        id: "footage",
        muted: false,
        clips: [
          shot("a", 0, 1_010, 0),
          shot("b", 1_010, 1_020, 4_000, { transition: { kind: "dip", durationMs: 400 } }),
          shot("c", 2_030, 1_020, 1_500, { transition: { kind: "slide", durationMs: 300 } }),
          shot("d", 3_050, 1_020, 300, { loop: true, sourceDurationMs: 400 }),
          shot("e", 4_070, 1_020, 2_000, { speed: 2 }),
          shot("f", 5_090, 910, 500, { transition: { kind: "crossfade", durationMs: 250 } }),
        ],
      },
      music,
    ],
  },
}

describe.skipIf(!hasFfmpeg).each([
  ["six plain shots at 30", PLAIN],
  ["dips, slides, loops, speed and a progress bar at 60", HARD],
])("a picture made in parts: %s", (_name, film) => {
  let dir = ""
  let onePass = ""
  let inParts = ""
  let runsInParts: string[][] = []

  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "render-parts-"))
    // Eight seconds whose every frame is a shade of its own, with a tone
    // that rises with time, so a frame or a sound out of place shows.
    const take = path.join(dir, "take.mp4")
    ffmpeg([
      "-f", "lavfi", "-i", `nullsrc=s=320x180:r=${film.fps}:d=8,geq=lum='16+mod(N*3\\,220)':cb=128:cr=128`,
      "-f", "lavfi", "-i", "aevalsrc='0.3*sin(2*PI*(200+60*t)*t)':s=48000:d=8",
      "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", take,
    ])
    sources.files.set("take", take)
    const tone = path.join(dir, "tone.mp3")
    ffmpeg(["-f", "lavfi", "-i", "sine=frequency=660:sample_rate=44100:duration=7", "-c:a", "libmp3lame", "-b:a", "128k", tone])
    sources.files.set("tone-sound", tone)

    const exportIt = async (videosPerPart: number, name: string) => {
      const result = await renderTimeline({
        userId: "owner",
        aspect: "9:16",
        quality: "medium",
        frameRate: film.fps as 30 | 60,
        normalizeLoudness: false,
        timeline: film.timeline,
        videosPerPart,
      })
      const file = path.join(dir, name)
      await copyFile(result.filePath, file)
      await result.dispose()
      return file
    }
    onePass = await exportIt(Infinity, "one-pass.mp4")
    ffmpegRuns.args.length = 0
    inParts = await exportIt(2, "in-parts.mp4")
    runsInParts = [...ffmpegRuns.args]
  }, 300_000)

  afterAll(async () => {
    sources.files.clear()
    if (dir) await rm(dir, { recursive: true, force: true })
  })

  it("was really made in parts, each opening at most two videos", () => {
    const partRuns = runsInParts.filter((args) => /part-\d+\.mp4$/.test(args.at(-1)!))
    expect(partRuns.length).toBeGreaterThan(1)
    for (const args of partRuns) {
      expect(args.filter((arg) => arg === sources.files.get("take")).length).toBeLessThanOrEqual(2)
    }
  })

  it("has every frame, no more and no fewer", () => {
    expect(frames(inParts).length).toBe(6 * film.fps)
    expect(frames(inParts).length).toBe(frames(onePass).length)
  })

  it("shows the same picture on every frame, the joins included", () => {
    const one = frames(onePass)
    const parts = frames(inParts)
    const worst = Math.max(...one.map((mean, index) => Math.abs(mean - parts[index])))
    expect(worst).toBeLessThan(4)
  })

  it("plays the same sound", () => {
    const one = loudness(onePass)
    const parts = loudness(inParts)
    expect(Math.abs(parts.length - one.length)).toBeLessThanOrEqual(1)
    const worst = Math.max(...one.slice(0, parts.length).map((level, index) => Math.abs(level - parts[index])))
    expect(worst).toBeLessThan(0.01)
  })
})
