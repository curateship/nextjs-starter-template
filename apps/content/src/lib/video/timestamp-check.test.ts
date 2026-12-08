import { describe, expect, it } from "vitest"

import { checkTimestamps } from "@/lib/video/timestamp-check"

const why = (words: string, videoMs = 3_600_000) => checkTimestamps(words, videoMs).map((problem) => [problem.line, problem.why])

describe("the YouTube timestamp check", () => {
  it("says nothing about a description with no times, or with good ones", () => {
    expect(why("Just words.")).toEqual([])
    expect(why("Intro\n00:00 Highlights\n00:15 Union Station\n02:40 The square")).toEqual([])
  })

  it("flags a first time that is not 0:00, and too few times", () => {
    expect(why("00:15 Union Station\n02:40 The square")).toEqual([
      [0, "The first time has to be 0:00."],
      [1, "YouTube needs at least 3 times."],
    ])
  })

  it("flags times under 10 seconds apart, going backwards, or past the end", () => {
    expect(why("0:00 Start\n0:05 Too soon\n0:30 Fine\n0:20 Back\n9:00 Late", 120_000)).toEqual([
      [1, "Less than 10 seconds after 0:00."],
      [3, "Comes before 0:30, the time above it."],
      [4, "Past the end of the video, 2:00."],
    ])
  })

  it("flags a last time under 10 seconds before the end", () => {
    expect(why("0:00 Start\n0:30 Middle\n1:55 Too late", 120_000)).toEqual([[2, "Less than 10 seconds before the end, 2:00."]])
  })
})
