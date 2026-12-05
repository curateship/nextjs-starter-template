import { describe, expect, it } from "vitest"

import type { ProjectTimeline } from "@/lib/video/timeline-schema"
import { alignToKeyframes, placeParts, remapTimeline, TRIM_PAD_MS, trimPlanWords, usedRanges } from "@/lib/video/trim-to-used"

type Clip = ProjectTimeline["tracks"][number]["clips"][number]

function clip(id: string, trimStartMs: number, durationMs: number, extra: Partial<Clip> = {}): Clip {
  return { id, kind: "video", name: id, startMs: 0, durationMs, trimStartMs, mediaId: "m1", ...extra } as Clip
}

function timeline(clips: Clip[]): ProjectTimeline {
  return { aspect: "16:9", tracks: [{ id: "t1", muted: false, clips }] } as unknown as ProjectTimeline
}

describe("the parts of a file a video uses", () => {
  it("widens each clip by the pad, joins the ones that touch, and stays inside the file", () => {
    const ranges = usedRanges(timeline([clip("a", 1_000, 2_000), clip("b", 6_000, 1_000), clip("c", 50_000, 2_000)]), "m1", 53_000)
    expect(ranges).toEqual([
      { fromMs: 0, toMs: 7_000 + TRIM_PAD_MS },
      { fromMs: 50_000 - TRIM_PAD_MS, toMs: 53_000 },
    ])
  })

  it("reads further into the file for a clip played fast", () => {
    expect(usedRanges(timeline([clip("a", 20_000, 5_000, { speed: 2 })]), "m1", 60_000)).toEqual([{ fromMs: 17_000, toMs: 33_000 }])
  })

  it("is nothing to cut when a clip loops, since it may read the whole file", () => {
    expect(usedRanges(timeline([clip("a", 0, 5_000, { loop: true, sourceDurationMs: 10_000 })]), "m1", 10_000)).toBeNull()
  })

  it("starts each part on the keyframe at or before it, joining parts that then meet", () => {
    expect(alignToKeyframes([{ fromMs: 4_500, toMs: 8_000 }, { fromMs: 9_200, toMs: 12_000 }], [0, 2_000, 4_000, 8_000])).toEqual([
      { fromMs: 4_000, toMs: 12_000 },
    ])
  })
})

describe("moving a video onto the kept file", () => {
  it("points each clip at the same moment of footage in the kept file", () => {
    const parts = placeParts([{ fromMs: 0, toMs: 10_000 }, { fromMs: 47_000, toMs: 53_000 }])
    const moved = remapTimeline(timeline([clip("a", 1_000, 2_000, { url: "old" }), clip("c", 50_000, 2_000)]), "m1", "m2", parts, 16_000)!
    const [a, c] = moved.tracks[0].clips
    expect(a).toMatchObject({ mediaId: "m2", trimStartMs: 1_000, sourceDurationMs: 16_000 })
    expect(a.url).toBeUndefined()
    // 50 s in the original is 3 s into the second part, which starts at 10 s.
    expect(c).toMatchObject({ mediaId: "m2", trimStartMs: 13_000 })
  })

  it("refuses when a clip reads footage that was not kept", () => {
    const parts = placeParts([{ fromMs: 0, toMs: 10_000 }])
    expect(remapTimeline(timeline([clip("a", 20_000, 2_000)]), "m1", "m2", parts, 10_000)).toBeNull()
  })
})

describe("the window's words", () => {
  it("says what it frees and why a file stays whole", () => {
    const words = trimPlanWords([
      { name: "long.mov", freedBytes: 3 * 1024 ** 3, skipped: null },
      { name: "intro.mov", freedBytes: 0, skipped: "It is used somewhere else too, so it stays whole." },
    ])
    expect(words.lead).toContain("Cuts 1 file down")
    expect(words.lead).toContain("frees about 3.0 GB")
    expect(words.whole).toEqual(["intro.mov: It is used somewhere else too, so it stays whole."])
  })
})
