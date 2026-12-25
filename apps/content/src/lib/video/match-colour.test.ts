import { describe, expect, it } from "vitest"

import { colourMatrix, UNTOUCHED_COLOUR, type ClipColour } from "@/lib/video/clip-colour"
import { applyLook } from "@/lib/video/film-looks"
import { matchedColour, matchPlan, sampleMoments } from "@/lib/video/match-colour"
import type { ProjectTimeline } from "@/lib/video/timeline-schema"

type Clip = ProjectTimeline["tracks"][number]["clips"][number]
const clip = (id: string, mediaId: string | undefined, startMs: number, extra: Partial<Clip> = {}): Clip => ({
  id, kind: "video", name: id, mediaId, startMs, durationMs: 1_000, trimStartMs: 0, ...extra,
})

/** A made-up street: greys and soft colours, from dark to light, none near the ends. */
const STREET = Float32Array.from(
  Array.from({ length: 600 }, (_, index) => {
    const light = 0.25 + 0.5 * ((index * 37) % 100) / 100
    const lean = 0.08 * Math.sin(index)
    return [light + lean, light, light - lean * 0.8]
  }).flat()
)

function through(pixels: Float32Array, colour: ClipColour) {
  const m = colourMatrix(colour)
  const out = new Float32Array(pixels.length)
  for (let at = 0; at < pixels.length; at += 3) {
    for (let row = 0; row < 3; row++) {
      const value = m[row * 5] * pixels[at] + m[row * 5 + 1] * pixels[at + 1] + m[row * 5 + 2] * pixels[at + 2] + m[row * 5 + 4]
      out[at + row] = Math.min(1, Math.max(0, value))
    }
  }
  return out
}
/** As a camera set for another light sees it: each of red, green and blue so much stronger or weaker. */
const tinted = (pixels: Float32Array, by: number[]) => pixels.map((value, at) => Math.min(1, value * by[at % 3]))
const mean = (pixels: Float32Array) => [0, 1, 2].map((channel) => {
  let sum = 0
  for (let at = channel; at < pixels.length; at += 3) sum += pixels[at]
  return (sum / (pixels.length / 3)) * 255
})
const apart = (a: Float32Array, b: Float32Array) => Math.max(...mean(a).map((value, index) => Math.abs(value - mean(b)[index])))

describe("the four numbers", () => {
  const good = { pixels: STREET, colour: UNTOUCHED_COLOUR, look: null }

  it("bring a bluer, darker copy back within a few levels", () => {
    const blue = tinted(STREET, [0.86, 0.9, 0.98])
    expect(apart(blue, STREET)).toBeGreaterThan(15)
    const found = matchedColour(good, blue)
    expect(found.warmth).toBeGreaterThan(0.1)
    expect(found.brightness).toBeGreaterThan(0)
    expect(apart(through(blue, found), STREET)).toBeLessThan(5)
  })

  it("leave the same picture alone, and give it the good clip's own numbers", () => {
    expect(matchedColour(good, STREET)).toEqual(UNTOUCHED_COLOUR)
    const lifted = { brightness: 0.05, contrast: 1.1, saturation: 1.1, warmth: 0.1 }
    expect(matchedColour({ ...good, colour: lifted }, STREET)).toEqual(lifted)
  })

  it("aim at the good clip as it looks with its film look on", () => {
    const blue = tinted(STREET, [0.88, 0.95, 1.05])
    const dressed = (pixels: Float32Array) => {
      const out = new Float32Array(pixels.length)
      for (let at = 0; at < pixels.length; at += 3) out.set(applyLook("vintage", [pixels[at], pixels[at + 1], pixels[at + 2]]), at)
      return out
    }
    const found = matchedColour({ ...good, look: "vintage" }, blue)
    expect(apart(through(dressed(blue), found), dressed(STREET))).toBeLessThan(apart(dressed(blue), dressed(STREET)) / 2)
  })

  it("move no slider more than a quarter of the way to its end, a night file and a day one", () => {
    const night = through(STREET, { brightness: -0.35, contrast: 0.6, saturation: 0.4, warmth: 0.8 })
    const found = matchedColour(good, night)
    expect(found.brightness).toBe(0.13)
    expect(found.contrast).toBeLessThanOrEqual(1.25)
    expect(found.saturation).toBeLessThanOrEqual(1.25)
    expect(found.warmth).toBe(-0.25)
    const day = matchedColour({ ...good, pixels: night }, STREET)
    expect(day.brightness).toBe(-0.12)
    expect(day.contrast).toBeGreaterThanOrEqual(0.87)
    expect(day.saturation).toBeGreaterThanOrEqual(0.75)
  })

  it("do not make up colour for a grey picture, or contrast for a flat one", () => {
    const grey = new Float32Array(300).fill(0.5)
    const found = matchedColour(good, grey)
    expect(found.saturation).toBe(1)
    expect(found.contrast).toBe(1)
  })
})

describe("which clips change", () => {
  const tracks: ProjectTimeline["tracks"] = [
    { id: "over", muted: false, clips: [clip("cutaway", "c", 0), clip("words", undefined, 2_000, { kind: "text", text: "Hi" })] },
    {
      id: "walk",
      muted: false,
      clips: [
        clip("good", "a", 0, { trimStartMs: 5_000 }),
        clip("same", "a", 1_000, { trimStartMs: 60_000, speed: 2 }),
        clip("blue", "b", 2_000),
        clip("still", "d", 3_000, { kind: "image" }),
        clip("ad", "e", 4_000, { ad: { mode: "pause" } }),
      ],
    },
    { id: "sound", muted: false, clips: [clip("song", "s", 0, { kind: "audio" })] },
  ]

  it("is every other video and picture on the track when no other is picked", () => {
    const plan = matchPlan(tracks, "good", ["good"])!
    expect(plan.clips.map((one) => one.id)).toEqual(["same", "blue", "still"])
    expect(plan.files.map((file) => file.mediaId)).toEqual(["b", "d"])
    expect(plan.goodFile.stretches).toEqual([
      { fromMs: 5_000, toMs: 6_000 },
      { fromMs: 60_000, toMs: 62_000 },
    ])
  })

  it("is only the picked ones, on any track, never text, sound or an ad", () => {
    const plan = matchPlan(tracks, "good", ["good", "cutaway", "words", "song", "ad"])!
    expect(plan.clips.map((one) => one.id)).toEqual(["cutaway"])
    // Right-clicked without being picked, the pick is somebody else's and the track counts.
    expect(matchPlan(tracks, "good", ["cutaway"])!.clips.map((one) => one.id)).toEqual(["same", "blue", "still"])
  })

  it("is nothing on a track of its own, on an ad and on a sound", () => {
    expect(matchPlan(tracks, "cutaway", [])).toBeNull()
    expect(matchPlan(tracks, "ad", [])).toBeNull()
    expect(matchPlan(tracks, "song", [])).toBeNull()
  })

  it("reads moments spread over every stretch, longer ones more", () => {
    expect(sampleMoments([{ fromMs: 0, toMs: 1_000 }, { fromMs: 10_000, toMs: 13_000 }], 4)).toEqual([500, 10_500, 11_500, 12_500])
  })
})
