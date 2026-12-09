import { describe, expect, it } from "vitest"

import {
  shortName,
  shortRefusal,
  shortTimeline,
  SHORT_ALREADY_TALL_MESSAGE,
  SHORT_NO_VIDEO_MESSAGE,
} from "@/lib/video/short-from-stretch"
import type { ProjectTimeline } from "@/lib/video/timeline-schema"

type Clip = ProjectTimeline["tracks"][number]["clips"][number]

const video = (id: string, startMs: number, durationMs: number, patch: Partial<Clip> = {}): Clip =>
  ({ id, kind: "video", name: id, mediaId: "m", startMs, durationMs, trimStartMs: startMs, ...patch }) as Clip

const walk = (): ProjectTimeline => ({
  aspect: "16:9",
  tracks: [
    { id: "t1", muted: false, clips: [video("a", 0, 10_000), video("b", 10_000, 10_000), video("c", 20_000, 10_000, { fillFocus: 0.2 })] },
    { id: "t2", muted: false, clips: [{ id: "words", kind: "text", name: "Bloor", text: "Bloor", startMs: 12_000, durationMs: 4_000, trimStartMs: 0 } as Clip] },
    { id: "t3", muted: false, clips: [{ id: "far", kind: "text", name: "Later", text: "Later", startMs: 40_000, durationMs: 2_000, trimStartMs: 0 } as Clip] },
  ],
  subtitles: [
    { id: "s1", startMs: 5_000, endMs: 12_000, text: "📍 Young St" },
    { id: "s2", startMs: 15_000, endMs: 18_000, text: "A bakery" },
    { id: "s3", startMs: 31_000, endMs: 33_000, text: "After" },
  ],
})

describe("Make a Short", () => {
  it("is the stretch from the first picked clip to the last, tall, from 0:00", () => {
    const short = shortTimeline(walk(), ["b", "c"])
    expect(short.aspect).toBe("9:16")
    const clips = short.tracks.flatMap((track) => track.clips)
    expect(clips.map((one) => [one.id, one.startMs, one.durationMs])).toEqual([
      ["b", 0, 10_000],
      ["c", 10_000, 10_000],
      ["words", 2_000, 4_000],
    ])
  })

  it("fills the tall frame from the middle, whatever slide the wide video had", () => {
    const clips = shortTimeline(walk(), ["b", "c"]).tracks[0].clips
    expect(clips.every((one) => one.fit === "cover" && one.fillFocus === undefined)).toBe(true)
  })

  it("keeps a small picture's own size and place", () => {
    const timeline = walk()
    timeline.tracks.push({ id: "t4", muted: false, clips: [video("pip", 10_000, 5_000, { scale: 0.4, x: 0.8, y: 0.2 })] })
    const pip = shortTimeline(timeline, ["b"]).tracks.flatMap((track) => track.clips).find((one) => one.id === "pip")!
    expect(pip.fit).toBeUndefined()
    expect(pip.scale).toBe(0.4)
  })

  it("brings the subtitles inside the stretch, cut to it, and drops the empty tracks", () => {
    const short = shortTimeline(walk(), ["b"])
    expect(short.subtitles).toEqual([
      { id: "s1", startMs: 0, endMs: 2_000, text: "📍 Young St" },
      { id: "s2", startMs: 5_000, endMs: 8_000, text: "A bakery" },
    ])
    expect(short.tracks.map((track) => track.id)).toEqual(["t1", "t2"])
  })

  it("refuses with no video clip picked, on a tall video, and past 3 minutes", () => {
    expect(shortRefusal(walk(), ["words"])).toBe(SHORT_NO_VIDEO_MESSAGE)
    expect(shortRefusal({ ...walk(), aspect: "9:16" }, ["b"])).toBe(SHORT_ALREADY_TALL_MESSAGE)
    const long = { ...walk(), tracks: [{ id: "t1", muted: false, clips: [video("a", 0, 100_000), video("b", 100_000, 100_000)] }] }
    expect(shortRefusal(long, ["a", "b"])).toBe("A Short is at most 3 minutes. These clips run 3:20.")
    expect(() => shortTimeline(long, ["a", "b"])).toThrow("at most 3 minutes")
  })

  it("is named after the long video, numbered", () => {
    expect(shortName("Young street walk", 1)).toBe("Young street walk Short 2")
  })
})
