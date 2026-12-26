import { describe, expect, it } from "vitest"

import { END_SCREEN_BOXES } from "./end-screen"
import { BACKDROP_FRAME, BACKDROP_OUTLINES, backdropLevelAt, backdropPlace, backdropWords, readEndScreenWords } from "./end-screen-backdrop"
import { withIntroOutro } from "./intro-outro"
import { shortTimeline } from "./short-from-stretch"
import { createTimelineSnapshot, timelineSchema, type ProjectTimeline } from "./timeline-schema"

type Clip = ProjectTimeline["tracks"][number]["clips"][number]
const clip = (id: string, extra: Partial<Clip> = {}): Clip => ({
  id, kind: "video", name: id, mediaId: "walk", startMs: 0, durationMs: 60_000, trimStartMs: 0, ...extra,
})
const lane = (id: string, ...clips: Clip[]) => ({ id, muted: false, clips })
const words = clip("words", { kind: "text", text: "Hello", fontId: "inter" })
const backdrop = { video: "Watch next", subscribe: "Subscribe" }

describe("the end screen backdrop", () => {
  it("covers the last 20 seconds, straight above the highest footage or full picture", () => {
    const small = clip("small", { kind: "image", scale: 0.3 })
    const tracks = [lane("words", words), lane("small", small), lane("walk", clip("walk")), lane("under", words)]
    expect(backdropPlace(tracks, "16:9", 60_000)).toEqual({ fromMs: 40_000, trackIndex: 2 })
    // A picture filling the frame counts, but not one that is over before the end screen.
    expect(backdropPlace([lane("photo", clip("p", { kind: "image" })), ...tracks], "16:9", 60_000)?.trackIndex).toBe(0)
    expect(backdropPlace([lane("photo", clip("p", { kind: "image", durationMs: 40_000 })), ...tracks], "16:9", 60_000)?.trackIndex).toBe(3)
    // With nothing filling the frame it goes under everything.
    expect(backdropPlace([lane("words", words)], "16:9", 60_000)?.trackIndex).toBe(1)
  })

  it("counts the outro into the 20 seconds, and isn't drawn under one that long or on another shape", () => {
    const tracks = [lane("walk", clip("walk"))]
    expect(backdropPlace(tracks, "16:9", 60_000, 5_000)?.fromMs).toBe(45_000)
    expect(backdropPlace(tracks, "16:9", 60_000, 20_000)).toBeNull()
    expect(backdropPlace(tracks, "9:16", 60_000)).toBeNull()
    expect(backdropPlace(tracks, "4:3", 60_000)).toBeNull()
    // A video under 20 seconds has it all the way through.
    expect(backdropPlace(tracks, "16:9", 12_000)?.fromMs).toBe(0)
  })

  it("comes in over half a second", () => {
    expect([39_000, 40_000, 40_250, 40_500, 60_000].map((ms) => backdropLevelAt(ms, 40_000))).toEqual([0, 0, 0.5, 1, 1])
  })

  it("keeps the outlines and the words off YouTube's own boxes, and inside the frame", () => {
    const long = { video: "The next walk goes to the lake", subscribe: "M".repeat(30) }
    for (const box of END_SCREEN_BOXES) {
      const outline = BACKDROP_OUTLINES.find((one) => one.id === box.id)!
      expect(outline.x).toBeLessThan(box.left * BACKDROP_FRAME.width)
      expect(outline.x + outline.width).toBeGreaterThan((box.left + box.width) * BACKDROP_FRAME.width)
      const over = backdropWords(long).find((one) => one.id === box.id)!
      expect(over.bottom).toBeLessThan(outline.y / BACKDROP_FRAME.height)
      expect(over.x - over.wrapWidth / 2).toBeGreaterThan(0)
      expect(over.x + over.wrapWidth / 2).toBeLessThan(1)
    }
    // One 30 letter word is made small enough to fit; ordinary words are not.
    const [video, subscribe] = backdropWords(long)
    expect(video.fontSize).toBe(44)
    expect(subscribe.fontSize).toBeLessThan(20)
  })

  it("draws no words from an empty box", () => {
    expect(backdropWords({ video: "  ", subscribe: "Join" }).map((one) => one.text)).toEqual(["Join"])
    expect(backdropWords({ video: "", subscribe: "" })).toEqual([])
  })

  it("reads the words kept, or the starting ones", () => {
    expect(readEndScreenWords({ video: "", subscribe: "Join" })).toEqual({ video: "", subscribe: "Join" })
    for (const bad of [null, undefined, { video: "x" }, { video: "x".repeat(31), subscribe: "" }]) expect(readEndScreenWords(bad)).toEqual(backdrop)
  })
})

describe("what a saved video holds", () => {
  const timeline: ProjectTimeline = { aspect: "16:9", tracks: [lane("walk", clip("walk"))], endScreenBackdrop: backdrop, adBreakMinutes: 12 }

  it("saves the backdrop and the ad break minutes, and a video from before either opens as it was", () => {
    expect(createTimelineSnapshot(timeline)).toEqual(timeline)
    expect(createTimelineSnapshot({ aspect: "16:9", tracks: [] })).toEqual({ aspect: "16:9", tracks: [] })
    for (const minutes of [2, 61, 8.5]) expect(timelineSchema.safeParse({ ...timeline, adBreakMinutes: minutes }).success).toBe(false)
    expect(timelineSchema.safeParse({ ...timeline, endScreenBackdrop: { video: "x".repeat(31), subscribe: "" } }).success).toBe(false)
  })

  it("keeps the backdrop with a short outro and drops it with one of 20 seconds", () => {
    const outro = (durationMs: number) => withIntroOutro(timeline, { outro: { mediaId: "outro", durationMs } }).endScreenBackdrop
    expect(outro(19_999)).toEqual(backdrop)
    expect(outro(20_000)).toBeUndefined()
    expect(withIntroOutro(timeline, { intro: { mediaId: "intro", durationMs: 30_000 } }).endScreenBackdrop).toEqual(backdrop)
  })

  it("stays out of a Short, whose words and shape are its own", () => {
    const short = shortTimeline(timeline, ["walk"])
    expect(short).not.toHaveProperty("endScreenBackdrop")
    expect(short).not.toHaveProperty("adBreakMinutes")
  })
})
