import { describe, expect, it } from "vitest"

import { progressSeconds } from "@/server/video/media-workers"

describe("progressSeconds", () => {
  it("reads the time done from ffmpeg's -progress lines", () => {
    expect(progressSeconds("out_time_us=12500000")).toBe(12.5)
    // out_time_ms is microseconds too, despite its name.
    expect(progressSeconds("out_time_ms=3000000")).toBe(3)
  })

  it("ignores every other line and the N/A before the first frame", () => {
    expect(progressSeconds("out_time_us=N/A")).toBeNull()
    expect(progressSeconds("out_time=00:00:12.500000")).toBeNull()
    expect(progressSeconds("frame=300")).toBeNull()
    expect(progressSeconds("progress=continue")).toBeNull()
  })
})
