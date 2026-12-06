import { describe, expect, it } from "vitest"

import { estimateExportBytes, exportOverSmoothCopy, exportSizeWords } from "@/lib/video/export-size"
import type { ProjectTimeline } from "@/lib/video/timeline-schema"

const MB = 1024 ** 2

function clip(mediaId: string, startMs: number, durationMs: number) {
  return {
    id: `${mediaId}-${startMs}`,
    kind: "video" as const,
    name: mediaId,
    startMs,
    durationMs,
    trimStartMs: 0,
    mediaId,
  }
}

function tracks(...lanes: ReturnType<typeof clip>[][]): ProjectTimeline["tracks"] {
  return lanes.map((clips, index) => ({ id: `lane-${index}`, muted: false, clips }))
}

const base = {
  quality: "high" as const,
  aspects: ["9:16" as const],
  pastExports: [],
}

describe("how many times the smooth copy an export comes out", () => {
  const mbit = (megabits: number) => (megabits * 1_000_000) / 8

  it("is the calm multiple for calm footage, as a screen recording measured", () => {
    expect(exportOverSmoothCopy("high", mbit(0.5))).toBe(1.5)
    expect(exportOverSmoothCopy("medium", mbit(0.8))).toBe(0.6)
  })

  it("is the busy multiple for busy camera footage, as the 4K walk measured", () => {
    // The walk's smooth copies run at 3.4 to 4.5 megabits a second.
    expect(exportOverSmoothCopy("high", mbit(3.8))).toBe(5.8)
    expect(exportOverSmoothCopy("4k", mbit(3.8))).toBe(18.5)
    expect(exportOverSmoothCopy("high", mbit(20))).toBe(5.8)
  })

  it("runs in a straight line between the two", () => {
    expect(exportOverSmoothCopy("high", mbit(1.525))).toBeCloseTo((1.5 + 5.8) / 2)
  })

  it("is the same for Small however busy, which is made from the smooth copy", () => {
    expect(exportOverSmoothCopy("low", mbit(0.2))).toBe(exportOverSmoothCopy("low", mbit(5)))
  })
})

describe("estimateExportBytes", () => {
  it("is the smooth copy's size a second times the measured ratio", () => {
    // 1 MB a second is 8 megabits: busy footage, at 5.8 times.
    const bytes = estimateExportBytes({
      ...base,
      tracks: tracks([clip("a", 0, 10_000)]),
      startMs: 0,
      endMs: 10_000,
      footage: new Map([["a", { bytesPerSecond: 1_000_000 }]]),
    })
    expect(bytes).toBeCloseTo(58_000_000)
  })

  it("counts the busier of two clips on top of each other, not both", () => {
    const bytes = estimateExportBytes({
      ...base,
      tracks: tracks([clip("calm", 0, 10_000)], [clip("busy", 0, 10_000)]),
      startMs: 0,
      endMs: 10_000,
      footage: new Map([
        ["calm", { bytesPerSecond: 100_000 }],
        ["busy", { bytesPerSecond: 1_000_000 }],
      ]),
    })
    expect(bytes).toBeCloseTo(58_000_000)
  })

  it("counts only the part being exported, and the still rate where no video shows", () => {
    const bytes = estimateExportBytes({
      ...base,
      tracks: tracks([clip("a", 0, 10_000)]),
      startMs: 5_000,
      endMs: 20_000,
      footage: new Map([["a", { bytesPerSecond: 1_000_000 }]]),
    })
    // 5 seconds of video at 5.8 MB, then 10 seconds of nothing at 50 KB.
    expect(bytes).toBeCloseTo(5 * 5_800_000 + 10 * 50_000)
  })

  it("adds one file per shape ticked", () => {
    const one = estimateExportBytes({
      ...base,
      tracks: tracks([clip("a", 0, 10_000)]),
      startMs: 0,
      endMs: 10_000,
      footage: new Map([["a", { bytesPerSecond: 1_000_000 }]]),
    })!
    const two = estimateExportBytes({
      ...base,
      aspects: ["9:16", "1:1"],
      tracks: tracks([clip("a", 0, 10_000)]),
      startMs: 0,
      endMs: 10_000,
      footage: new Map([["a", { bytesPerSecond: 1_000_000 }]]),
    })
    expect(two).toBe(one * 2)
  })

  it("counts footage filmed at 240 at the 60 frames an export keeps", () => {
    // A 4K aerial: smooth copy 7 megabits a second at 240 frames. At 60
    // frames' worth it is 1.75 megabits, so 4.33 times that, not busy 5.8
    // times the whole 7. Measured, Best came out 5.6 megabits.
    const bytes = estimateExportBytes({
      ...base,
      tracks: tracks([clip("aerial", 0, 1_000)]),
      startMs: 0,
      endMs: 1_000,
      footage: new Map([["aerial", { bytesPerSecond: 875_000, frameRate: 240 }]]),
    })!
    expect((bytes * 8) / 1_000_000).toBeCloseTo(1.75 * (1.5 + (4.3 * 0.95) / 1.45), 2)
  })

  it("is null while a clip's smooth copy is being made", () => {
    expect(
      estimateExportBytes({
        ...base,
        tracks: tracks([clip("a", 0, 10_000)]),
        startMs: 0,
        endMs: 10_000,
        footage: new Map([["a", { bytesPerSecond: null }]]),
      })
    ).toBeNull()
  })

  it("goes by the last export in the same shape and quality, scaled to the part", () => {
    const bytes = estimateExportBytes({
      ...base,
      tracks: tracks([clip("a", 0, 20_000)]),
      startMs: 0,
      endMs: 5_000,
      footage: new Map(),
      pastExports: [
        { status: "ready", quality: "high", aspect: "9:16", file_size: 40 * MB, duration_ms: 20_000 },
        { status: "ready", quality: "low", aspect: "1:1", file_size: 1, duration_ms: 20_000 },
      ],
    })
    expect(bytes).toBe(10 * MB)
  })
})

describe("exportSizeWords", () => {
  it("rounds to whole megabytes, and to tens past 100", () => {
    expect(exportSizeWords(0.5 * MB)).toBe("under 1 MB")
    expect(exportSizeWords(14.3 * MB)).toBe("about 14 MB")
    expect(exportSizeWords(184 * MB)).toBe("about 180 MB")
    expect(exportSizeWords(2.26 * 1024 * MB)).toBe("about 2.3 GB")
  })
})
