import { describe, expect, it } from "vitest"

import { MAX_SCENE_CUTS, MIN_SCENE_MS, parseSceneTimes, sceneSplitPoints } from "@/lib/video/scene-splits"

describe("reading ffmpeg's scene times", () => {
  it("takes each selected frame's time, in order", () => {
    const printed = "frame:0    pts:61440   pts_time:4.0\nlavfi.scene_score=0.91\nframe:1    pts:30720   pts_time:2.0\nlavfi.scene_score=0.88\n"
    expect(parseSceneTimes(printed)).toEqual([2_000, 4_000])
    expect(parseSceneTimes("")).toEqual([])
  })
})

describe("where a clip is split", () => {
  const clip = { startMs: 10_000, durationMs: 20_000 }

  it("places each cut along the timeline from the clip's start", () => {
    expect(sceneSplitPoints(clip, [4_000, 12_000])).toEqual([14_000, 22_000])
  })

  it("halves the footage time on a clip played twice as fast", () => {
    expect(sceneSplitPoints({ ...clip, speed: 2 }, [4_000, 12_000])).toEqual([12_000, 16_000])
  })

  it("leaves out cuts too near an edge or the cut before", () => {
    expect(sceneSplitPoints(clip, [500, 5_000, 5_400, 19_500])).toEqual([15_000])
    expect(MIN_SCENE_MS).toBe(1_000)
  })

  it("stops at the most cuts one press makes", () => {
    const many = Array.from({ length: 500 }, (_, index) => 1_000 + index * 1_000)
    expect(sceneSplitPoints({ startMs: 0, durationMs: 600_000 }, many)).toHaveLength(MAX_SCENE_CUTS)
  })
})
