import { describe, expect, it } from "vitest"

import {
  exportFrameCount,
  partDrawnFromFrame,
  planPictureParts,
  type VideoSpan,
} from "@/server/video/render-parts"

const FPS = 30

/** Clips one after another, each `seconds` long. */
function inARow(...seconds: number[]): VideoSpan[] {
  let at = 0
  return seconds.map((length) => {
    const span = { fromMs: at, toMs: at + length * 1000 }
    at += length * 1000
    return span
  })
}

function covers(parts: { fromFrame: number; toFrame: number }[], total: number) {
  expect(parts[0].fromFrame).toBe(0)
  expect(parts.at(-1)!.toFrame).toBe(total)
  for (let i = 1; i < parts.length; i++) expect(parts[i].fromFrame).toBe(parts[i - 1].toFrame)
}

describe("the export's frame count", () => {
  it("counts every frame that starts before the end", () => {
    expect(exportFrameCount(10_000, 30)).toBe(300)
    expect(exportFrameCount(10_010, 30)).toBe(301)
    expect(exportFrameCount(1_857_044.589, 60)).toBe(111_423)
  })
})

describe("cutting the picture into parts", () => {
  it("keeps a film with few videos in one part", () => {
    expect(planPictureParts(inARow(4, 4, 4), 360, FPS)).toEqual([{ fromFrame: 0, toFrame: 360 }])
  })

  it("cuts where clips meet, at most three videos a part, the one ending on its first frame counted", () => {
    const parts = planPictureParts(inARow(2, 2, 2, 2, 2, 2, 2), 420, FPS)
    covers(parts, 420)
    expect(parts).toEqual([
      { fromFrame: 0, toFrame: 180 },
      { fromFrame: 180, toFrame: 300 },
      { fromFrame: 300, toFrame: 420 },
    ])
  })

  it("counts a clip blending in from where it starts being drawn", () => {
    // The second clip is drawn from 1.7s, over the first one's tail.
    const spans = [
      { fromMs: 0, toMs: 2000 },
      { fromMs: 1700, toMs: 4000 },
      { fromMs: 3700, toMs: 6000 },
      { fromMs: 5700, toMs: 8000 },
    ]
    const parts = planPictureParts(spans, 240, FPS, 2)
    covers(parts, 240)
    for (const part of parts) {
      const fromMs = (partDrawnFromFrame(part.fromFrame) * 1000) / FPS
      const toMs = (part.toFrame * 1000) / FPS
      expect(spans.filter((s) => s.fromMs < toMs && s.toMs > fromMs).length).toBeLessThanOrEqual(2)
    }
  })

  it("gives a moment with more videos at once than a part takes a part of its own", () => {
    const grid = [0, 1, 2, 3, 4].map(() => ({ fromMs: 2000, toMs: 3000 }))
    const parts = planPictureParts([...inARow(2), ...grid, { fromMs: 3000, toMs: 5000 }], 150, FPS)
    covers(parts, 150)
    // Frame 60 still holds the first clip's last picture and frame 90 the
    // grid's, as one pass does, so the five alone run from 61 to 89.
    expect(parts).toContainEqual({ fromFrame: 61, toFrame: 90 })
  })

  it("ends on the last frame even when a clip runs past it", () => {
    const parts = planPictureParts(inARow(1, 1, 1, 1, 10), 150, FPS)
    covers(parts, 150)
  })

  it("has nothing to cut in a film with no frames", () => {
    expect(planPictureParts(inARow(1), 0, FPS)).toEqual([])
  })
})
