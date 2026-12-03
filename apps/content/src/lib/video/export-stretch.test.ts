import { describe, expect, it } from "vitest"

import { timelineStretch } from "@/lib/video/export-stretch"

const MINUTE = 60_000

type TestClip = {
  id: string
  startMs: number
  durationMs: number
  trimStartMs: number
  speed?: number
  fadeInMs?: number
  fadeOutMs?: number
  transition?: unknown
  wordTimes?: { startMs: number; endMs: number }[]
}

describe("cutting a part out of the timeline", () => {
  const timeline: { aspect: string; tracks: { id: string; clips: TestClip[] }[] } = {
    aspect: "16:9",
    tracks: [
      {
        id: "footage",
        clips: [
          // Wholly before the part.
          { id: "a", startMs: 0, durationMs: 9 * MINUTE, trimStartMs: 0 },
          // Runs across the start, at twice the speed, with fades both ends.
          {
            id: "b",
            startMs: 9 * MINUTE,
            durationMs: 2 * MINUTE,
            trimStartMs: 1_000,
            speed: 2,
            fadeInMs: 500,
            fadeOutMs: 500,
            transition: { kind: "crossfade", durationMs: 500 },
          },
          // Runs across the end.
          { id: "c", startMs: 11 * MINUTE, durationMs: 3 * MINUTE, trimStartMs: 0, fadeOutMs: 800 },
          // Wholly after.
          { id: "d", startMs: 14 * MINUTE, durationMs: MINUTE, trimStartMs: 0 },
        ],
      },
      {
        id: "words",
        clips: [
          {
            id: "caption",
            startMs: 9 * MINUTE + 50_000,
            durationMs: 20_000,
            trimStartMs: 0,
            wordTimes: [
              { startMs: 0, endMs: 5_000 },
              { startMs: 12_000, endMs: 15_000 },
            ],
          },
        ],
      },
    ],
  }

  const part = timelineStretch(timeline, 10 * MINUTE, 12 * MINUTE)

  it("leaves out what is wholly outside, and starts the file at the part's start", () => {
    expect(part.tracks[0].clips.map((clip) => clip.id)).toEqual(["b", "c"])
    expect(part.tracks[0].clips[0].startMs).toBe(0)
    expect(part.tracks[0].clips[1].startMs).toBe(MINUTE)
  })

  it("cuts a clip under the start like a split: later in the file, no fade or blend in", () => {
    const b = part.tracks[0].clips[0]
    expect(b.durationMs).toBe(MINUTE)
    // A minute of clip at twice the speed is two minutes of file.
    expect(b.trimStartMs).toBe(1_000 + 2 * MINUTE)
    expect(b.fadeInMs).toBeUndefined()
    expect(b.transition).toBeUndefined()
    expect(b.fadeOutMs).toBe(500)
  })

  it("cuts a clip under the end short, without its fade out", () => {
    const c = part.tracks[0].clips[1]
    expect(c.durationMs).toBe(MINUTE)
    expect(c.trimStartMs).toBe(0)
    expect(c.fadeOutMs).toBeUndefined()
  })

  it("keeps a cut caption's words lit at the same moments", () => {
    const caption = part.tracks[1].clips[0]
    expect(caption.startMs).toBe(0)
    expect(caption.durationMs).toBe(10_000)
    expect(caption.wordTimes).toEqual([
      { startMs: -10_000, endMs: -5_000 },
      { startMs: 2_000, endMs: 5_000 },
    ])
  })

  it("is two minutes long, starting at ten minutes in", () => {
    const end = Math.max(
      ...part.tracks.flatMap((track) => track.clips.map((clip) => clip.startMs + clip.durationMs))
    )
    expect(end).toBe(2 * MINUTE)
  })
})
