import { describe, expect, it } from "vitest"

import { clipOnSteadyCopy, copyKindsFor, steadyCopyCovers, steadyCopyKey, steadySpan } from "@/lib/video/steady-span"

const clip = { trimStartMs: 60_000, durationMs: 3000, sourceDurationMs: 1_200_000 }

describe("the part of a file a steadied copy covers", () => {
  it("reaches back 2 seconds for a blend and on 1 past the end, out to whole 5 seconds", () => {
    expect(steadySpan(clip)).toEqual({ fromMs: 55_000, toMs: 65_000 })
    expect(steadySpan({ ...clip, trimStartMs: 62_400 })).toEqual({ fromMs: 60_000, toMs: 70_000 })
  })

  it("reads twice as much file at double speed, before and after", () => {
    expect(steadySpan({ ...clip, speed: 2 })).toEqual({ fromMs: 55_000, toMs: 70_000 })
  })

  it("stops at the start and end of the file", () => {
    expect(steadySpan({ ...clip, trimStartMs: 500 })).toEqual({ fromMs: 0, toMs: 5000 })
    expect(steadySpan({ ...clip, trimStartMs: 1_198_000, durationMs: 2000 })).toEqual({ fromMs: 1_195_000, toMs: 1_200_000 })
  })

  it("is the whole file for a looped clip, which reads its file round and round", () => {
    expect(steadySpan({ ...clip, loop: true })).toBeNull()
    expect(steadyCopyKey("m1", null)).toBe("m1")
    expect(steadyCopyKey("m1", { fromMs: 55_000, toMs: 65_000 })).toBe("m1:55000-65000")
  })

  it("is held by a copy that reaches round it, or by a copy of the whole file", () => {
    expect(steadyCopyCovers({ fromMs: 50_000, toMs: 70_000 }, { fromMs: 55_000, toMs: 65_000 })).toBe(true)
    expect(steadyCopyCovers({ fromMs: 55_000, toMs: 65_000 }, { fromMs: 55_000, toMs: 70_000 })).toBe(false)
    expect(steadyCopyCovers({ fromMs: null, toMs: null }, { fromMs: 55_000, toMs: 65_000 })).toBe(true)
    expect(steadyCopyCovers({ fromMs: 0, toMs: 5000 }, null)).toBe(false)
  })

  it("moves the clip's spot in the file to the same frame in the copy", () => {
    expect(clipOnSteadyCopy(clip, { fromMs: 55_000, toMs: 65_000 })).toEqual({
      trimStartMs: 5000,
      durationMs: 3000,
      sourceDurationMs: 10_000,
    })
    expect(clipOnSteadyCopy(clip, { fromMs: null, toMs: null })).toBe(clip)
  })

  it("asks for the steadied copy first, then the cleaned one, and names each apart", () => {
    const span = { fromMs: 0, toMs: 5000 }
    expect(copyKindsFor({})).toEqual([])
    expect(copyKindsFor({ grain: "light" }).map((kind) => steadyCopyKey("m1", span, kind))).toEqual(["m1:0-5000~light"])
    expect(copyKindsFor({ steady: true, grain: "strong" }).map((kind) => steadyCopyKey("m1", null, kind))).toEqual(["m1", "m1~steady-strong"])
    // The longest id there can be still fits the column.
    const longest = steadyCopyKey("x".repeat(36), { fromMs: 86_395_000, toMs: 86_400_000 }, { steady: true, grain: "medium" })
    expect(longest.length).toBeLessThanOrEqual(80)
  })
})
