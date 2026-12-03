import { describe, expect, it } from "vitest"

import { RENDER_QUALITIES } from "@/lib/video/render"
import {
  exportDiskBytes,
  exportDurationMs,
  exportTimeoutMs,
  renderSize,
  timelineEndMs,
} from "@/server/video/render"

/**
 * The numbers the finished file is described by. All three are stored in
 * columns that only take whole numbers, and the width and height have to be
 * even on top of that, so a fraction anywhere here fails the export after the
 * render has already happened.
 */

describe("how long the export runs", () => {
  it("is a whole number of milliseconds, however the clips fall", () => {
    // Real clip lengths: the editor works in frames, so they land on fractions.
    const tracks = [
      {
        id: "a",
        muted: false,
        clips: [
          { id: "1", startMs: 0, durationMs: 2014.0625 },
          { id: "2", startMs: 2014.0625, durationMs: 914.0625 },
        ],
      },
    ]
    const end = timelineEndMs(tracks as never)
    expect(end).not.toBe(Math.round(end))
    expect(Number.isInteger(exportDurationMs(end))).toBe(true)
  })

  it("is nothing when there is nothing on the timeline", () => {
    expect(timelineEndMs([])).toBe(0)
  })
})

describe("the size of the picture", () => {
  it("is whole and even for every shape and every quality", () => {
    for (const aspect of ["9:16", "16:9", "1:1", "4:3"] as const) {
      for (const quality of RENDER_QUALITIES) {
        const size = renderSize(aspect, quality.id)
        expect(size.width % 2).toBe(0)
        expect(size.height % 2).toBe(0)
        expect(Number.isInteger(size.width)).toBe(true)
        expect(Number.isInteger(size.height)).toBe(true)
      }
    }
  })
})

describe("how long ffmpeg may take over one export", () => {
  it("is never less than ten minutes, however short the export", () => {
    expect(exportTimeoutMs(5_000)).toBe(10 * 60_000)
  })

  it("grows with the export, four times its length, so twenty minutes gets eighty", () => {
    // The live server made a 20-minute export at 0.75 times playing speed;
    // once its length stopped it at 15 minutes in.
    expect(exportTimeoutMs(20 * 60_000)).toBe(80 * 60_000)
    expect(exportTimeoutMs(2 * 60_000)).toBe(10 * 60_000)
  })
})

describe("the room an export needs on disk", () => {
  const MB = 1024 * 1024

  it("is an hour of the heaviest file, with room to spare over what was measured", () => {
    // Wide at Best measured 40MB a minute; the check allows 60.
    expect(exportDiskBytes(60 * 60_000, "high", false)).toBe(3600 * MB)
  })

  it("counts the second copy evening out the sound writes", () => {
    expect(exportDiskBytes(10 * 60_000, "medium", true)).toBe(
      2 * exportDiskBytes(10 * 60_000, "medium", false)
    )
  })

  it("has no limit on length: two hours is simply twice one", () => {
    expect(exportDiskBytes(120 * 60_000, "low", false)).toBe(
      2 * exportDiskBytes(60 * 60_000, "low", false)
    )
  })
})
