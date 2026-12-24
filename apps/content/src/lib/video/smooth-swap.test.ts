import { describe, expect, it } from "vitest"

import { isSmoothCopyUrl } from "@/lib/video/rough-copy"
import { smoothSwapPlan } from "@/lib/video/smooth-swap"
import type { ProjectTimeline } from "@/lib/video/timeline-schema"

type Clip = ProjectTimeline["tracks"][number]["clips"][number]
const clip = (id: string, url: string, mediaId = "walk"): Clip => ({ id, kind: "video", name: id, mediaId, url, startMs: 0, durationMs: 10_000, trimStartMs: 0 })

const ORIGINAL = "https://files.example/media/walk.mov"
const SMOOTH = "https://files.example/video/proxies/u/walk/1.mp4"
const ready = new Map([["walk", SMOOTH]])
const none = new Map<string, string>()

/** Swapped in place (getting-media-ready.md, Features/15 Part 4). */
describe("moving a clip onto its smooth copy", () => {
  it("swaps a file nothing on screen is showing at once, even while the video plays", () => {
    const plan = { clips: [clip("a", ORIGINAL)], ready, swapped: none, players: [] }
    expect(smoothSwapPlan({ ...plan, playing: true })).toEqual({ now: ["walk"], warm: [] })
    expect(smoothSwapPlan({ ...plan, playing: false })).toEqual({ now: ["walk"], warm: [] })
  })

  it("holds a file on screen until the pause, then gets a player for each of its players ready", () => {
    const shown = clip("a", ORIGINAL)
    const plan = {
      clips: [shown, clip("b", ORIGINAL)],
      ready,
      swapped: none,
      players: [[ORIGINAL, { clip: shown }], [`${ORIGINAL}#next`, { clip: clip("b", ORIGINAL) }]] as [string, { clip: Clip }][],
    }
    expect(smoothSwapPlan({ ...plan, playing: true })).toEqual({ now: [], warm: [] })
    expect(smoothSwapPlan({ ...plan, playing: false })).toEqual({
      now: [],
      warm: [
        { key: SMOOTH, fromKey: ORIGINAL, mediaId: "walk", url: SMOOTH },
        { key: `${SMOOTH}#next`, fromKey: `${ORIGINAL}#next`, mediaId: "walk", url: SMOOTH },
      ],
    })
  })

  it("does nothing once swapped, for a clip already on the copy, or while no copy is ready", () => {
    const players: [string, { clip: Clip }][] = [[ORIGINAL, { clip: clip("a", ORIGINAL) }]]
    const nothing = { now: [], warm: [] }
    expect(smoothSwapPlan({ clips: [clip("a", ORIGINAL)], ready, swapped: ready, players, playing: false })).toEqual(nothing)
    expect(smoothSwapPlan({ clips: [clip("a", SMOOTH)], ready, swapped: none, players, playing: false })).toEqual(nothing)
    // A copy that failed is never ready, so the clip stays on the original.
    expect(smoothSwapPlan({ clips: [clip("a", ORIGINAL)], ready: none, swapped: none, players, playing: false })).toEqual(nothing)
  })

  it("uses a player already on the copy, from a clip added since", () => {
    const players: [string, { clip: Clip }][] = [[ORIGINAL, { clip: clip("a", ORIGINAL) }], [SMOOTH, { clip: clip("b", SMOOTH) }]]
    expect(smoothSwapPlan({ clips: [clip("a", ORIGINAL), clip("b", SMOOTH)], ready, swapped: none, players, playing: false })).toEqual({ now: ["walk"], warm: [] })
  })

  it("tells a smooth copy from an original and a rough copy", () => {
    expect(isSmoothCopyUrl(SMOOTH)).toBe(true)
    expect(isSmoothCopyUrl(ORIGINAL)).toBe(false)
    expect(isSmoothCopyUrl("https://files.example/video/proxies/u/walk/rough-1.mp4")).toBe(false)
  })
})
