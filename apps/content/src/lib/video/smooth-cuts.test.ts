import { describe, expect, it } from "vitest"

import { pictureFades } from "@/lib/video/clip-fades"
import { SMOOTH_PICTURE_MS, SMOOTH_SOUND_MS, withSmoothCuts } from "@/lib/video/smooth-cuts"
import type { ProjectTimeline } from "@/lib/video/timeline-schema"
import { readWalkEditSettings, DEFAULT_WALK_EDIT_SETTINGS } from "@/lib/video/walk-edit-settings"

type Clip = ProjectTimeline["tracks"][number]["clips"][number]

const video = (id: string, startMs: number, durationMs: number, extra: Partial<Clip> = {}): Clip => ({
  id,
  kind: "video",
  name: id,
  mediaId: "walk",
  startMs,
  durationMs,
  trimStartMs: 60_000,
  sourceDurationMs: 600_000,
  ...extra,
})
const lane = (clips: Clip[], extra = {}) => [{ id: "footage", muted: false, clips, ...extra }]

describe("smoothing every cut", () => {
  it("fades the sound out and in and crossfades the picture where two pieces of footage meet", () => {
    const [track] = withSmoothCuts(lane([video("a", 0, 10_000), video("b", 10_000, 10_000)]))
    expect(track.clips[0]).toMatchObject({ fadeOutMs: SMOOTH_SOUND_MS })
    expect(track.clips[0].fadeInMs).toBeUndefined()
    expect(track.clips[1]).toMatchObject({
      fadeInMs: SMOOTH_SOUND_MS,
      transition: { kind: "crossfade", durationMs: SMOOTH_PICTURE_MS },
    })
  })

  it("keeps a fade or blend set by hand, and shortens the crossfade to the footage before the clip", () => {
    const [track] = withSmoothCuts(
      lane([
        video("a", 0, 10_000, { fadeOutMs: 1_000 }),
        video("b", 10_000, 10_000, { transition: { kind: "dip", durationMs: 500 } }),
        video("c", 20_000, 10_000, { trimStartMs: 150 }),
        video("d", 30_000, 10_000, { trimStartMs: 50 }),
      ])
    )
    expect(track.clips[0].fadeOutMs).toBe(1_000)
    expect(track.clips[1].transition).toEqual({ kind: "dip", durationMs: 500 })
    expect(track.clips[2].transition).toEqual({ kind: "crossfade", durationMs: 150 })
    // 50ms of footage before it is under the shortest blend allowed.
    expect(track.clips[3].transition).toBeUndefined()
    expect(track.clips[3].fadeInMs).toBe(SMOOTH_SOUND_MS)
  })

  it("puts no crossfade over a picture fade set at the cut, so the fade shows", () => {
    const [track] = withSmoothCuts(
      lane([
        video("preview", 0, 3_000),
        video("walk", 3_000, 10_000, { pictureFadeInMs: 1_500, fadeInMs: 1_500 }),
        video("leaving", 13_000, 10_000, { pictureFadeOutMs: 1_000 }),
        video("after", 23_000, 10_000),
      ])
    )
    expect(track.clips[1].transition).toBeUndefined()
    expect(track.clips[1]).toMatchObject({ pictureFadeInMs: 1_500, fadeInMs: 1_500 })
    expect(track.clips[3].transition).toBeUndefined()
    // The cut between them, with no picture fade on either side, still crossfades.
    expect(track.clips[2].transition).toEqual({ kind: "crossfade", durationMs: SMOOTH_PICTURE_MS })
    expect(pictureFades(track.clips[1], track.clips[0], track.clips[2]).inMs).toBe(1_500)
  })

  it("leaves gaps, words, the music and a timeline with no cuts alone", () => {
    const apart = lane([video("a", 0, 10_000), video("b", 12_000, 10_000)])
    expect(withSmoothCuts(apart)).toBe(apart)
    const music = lane([video("a", 0, 10_000, { kind: "audio" }), video("b", 10_000, 10_000, { kind: "audio" })], { duck: true })
    expect(withSmoothCuts(music)).toBe(music)
  })
})

describe("reading the walk editing settings", () => {
  it("keeps every readable part and starts the rest afresh", () => {
    expect(readWalkEditSettings(null)).toEqual(DEFAULT_WALK_EDIT_SETTINGS)
    const read = readWalkEditSettings({ smoothCuts: false, stillSeconds: 200, finders: { loud: { on: false, level: "high" }, dark: "nonsense" } })
    expect(read.smoothCuts).toBe(false)
    expect(read.stillSeconds).toBe(6)
    expect(read.finders.loud).toEqual({ on: false, level: "high" })
    expect(read.finders.dark).toEqual({ on: true, level: "medium" })
  })
})
