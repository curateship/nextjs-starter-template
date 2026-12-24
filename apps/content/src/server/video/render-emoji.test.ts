import { spawnSync } from "node:child_process"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { requireTextFont } from "@/lib/video/text-fonts"
import type { ProjectTimeline } from "@/lib/video/timeline-schema"

/**
 * A real export of words with emoji in them, measured in the finished file:
 * the emoji is there in its colours, the letters after it start where the
 * measure says, and an emoji sticker from before stickers became pictures (a
 * text clip of one emoji) is drawn too.
 */

vi.mock("@/server/db", () => ({ db: {} }))

const { renderTimeline } = await import("@/server/video/render")
const { measureAdvance } = await import("@/server/video/text-measure")

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0

// The low quality frame of a wide project, and the size text comes out at in it.
const WIDTH = 854
const HEIGHT = 480
const FONT_SIZE = (200 * HEIGHT) / 1080

const words = (id: string, text: string, startMs: number) => ({
  id,
  kind: "text" as const,
  name: "Text",
  text,
  fontId: "inter" as const,
  fontSize: 200,
  color: "#ffffff",
  animation: "none" as const,
  x: 0.5,
  y: 0.5,
  startMs,
  durationMs: 1_000,
  trimStartMs: 0,
})

let result: Awaited<ReturnType<typeof renderTimeline>>

beforeAll(async () => {
  if (!hasFfmpeg) return
  const timeline: ProjectTimeline = {
    aspect: "16:9",
    tracks: [
      {
        id: "t1",
        muted: false,
        clips: [words("words", "I 🔥 I", 0), words("flag", "🇨🇦", 1_000), words("sticker", "🔥", 2_000)],
      },
    ],
  }
  result = await renderTimeline({ userId: "owner", timeline, aspect: "16:9", quality: "low", frameRate: 30, normalizeLoudness: false })
}, 120_000)

afterAll(() => result?.dispose())

type Colour = { r: number; g: number; b: number }
const white = ({ r, g, b }: Colour) => Math.min(r, g, b) > 200
const orange = ({ r, b }: Colour) => r > 200 && b < 90
const red = ({ r, g, b }: Colour) => r > 170 && g < 70 && b < 70

/** Every column of the frame at `seconds` with a pixel of that colour in it. */
function columns(seconds: number, matches: (colour: Colour) => boolean) {
  const args = ["-v", "error", "-ss", String(seconds), "-i", result.filePath, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"]
  const { status, stdout: frame, stderr } = spawnSync("ffmpeg", args, { maxBuffer: 16 * 1024 * 1024 })
  if (status !== 0) throw new Error(stderr.toString())
  return Array.from({ length: WIDTH }, (_, x) => x).filter((x) =>
    Array.from({ length: HEIGHT }, (_, y) => (y * WIDTH + x) * 3).some((at) => matches({ r: frame[at], g: frame[at + 1], b: frame[at + 2] }))
  )
}

describe.skipIf(!hasFfmpeg)("emoji in an exported video", () => {
  it("draws the emoji in the middle of its words", () => {
    const seen = columns(0.5, orange)
    expect(seen.length).toBeGreaterThan(40)
    expect((seen[0] + seen[seen.length - 1]) / 2).toBeCloseTo(WIDTH / 2, -1)
  })

  it("starts the letters after it where the measure says, with one space and no more", () => {
    const measure = (text: string) => measureAdvance(text, requireTextFont("inter"), FONT_SIZE, 0)
    const last = WIDTH / 2 + measure("I 🔥 I") / 2 - measure("I") / 2
    const letters = columns(0.5, white).filter((x) => x > last - measure("I"))
    expect(Math.abs((letters[0] + letters[letters.length - 1]) / 2 - last)).toBeLessThan(2)
  })

  it("draws a country's flag as the flag", () => {
    expect(columns(1.5, red).length).toBeGreaterThan(20)
    expect(columns(1.5, white).length).toBeGreaterThan(10)
  })

  it("draws an old emoji sticker with no white box", () => {
    expect(columns(2.5, orange).length).toBeGreaterThan(40)
    // The flame has a pale spot a column or two wide. The box is 30 wide.
    expect(columns(2.5, white).length).toBeLessThan(5)
  })
})
