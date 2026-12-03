import { describe, expect, it } from "vitest"

import {
  footageFrameRate,
  parseFrameRate,
  videoFrameRate,
} from "@/lib/video/footage-frame-rate"
import type { ProjectTimeline } from "@/lib/video/timeline-schema"

function lane(...clips: { kind: "video" | "image"; mediaId: string }[]): ProjectTimeline["tracks"][number] {
  return {
    id: `lane-${clips.map((clip) => clip.mediaId).join("-")}`,
    muted: false,
    clips: clips.map((clip, index) => ({
      id: `clip-${index}-${clip.mediaId}`,
      name: clip.mediaId,
      startMs: index * 1000,
      durationMs: 1000,
      trimStartMs: 0,
      ...clip,
    })),
  }
}

describe("parseFrameRate", () => {
  it("reads ffprobe's fractions and whole numbers", () => {
    expect(parseFrameRate("30000/1001")).toBeCloseTo(29.97, 2)
    expect(parseFrameRate("60/1")).toBe(60)
    expect(parseFrameRate("25")).toBe(25)
    // A screen recording's uneven rate, from a real file on 3 Dec 2026.
    expect(parseFrameRate("222120/4049")).toBeCloseTo(54.86, 2)
  })

  it("gives null for no rate", () => {
    expect(parseFrameRate("0/0")).toBeNull()
    expect(parseFrameRate("")).toBeNull()
    expect(parseFrameRate(undefined)).toBeNull()
    expect(parseFrameRate("N/A")).toBeNull()
  })
})

describe("footageFrameRate", () => {
  it("is 60 when any video clip was filmed at 60", () => {
    const rates = new Map([["thirty", 29.97], ["sixty", 59.94]])
    expect(footageFrameRate([lane({ kind: "video", mediaId: "thirty" }, { kind: "video", mediaId: "sixty" })], rates)).toEqual({ rate: 60, unread: false })
  })

  it("is 30 when every clip was filmed at 30, and counts 44 and 50 as 60", () => {
    expect(footageFrameRate([lane({ kind: "video", mediaId: "a" })], new Map([["a", 30]])).rate).toBe(30)
    expect(footageFrameRate([lane({ kind: "video", mediaId: "a" })], new Map([["a", 44.4]])).rate).toBe(60)
    expect(footageFrameRate([lane({ kind: "video", mediaId: "a" })], new Map([["a", 50]])).rate).toBe(60)
  })

  it("counts a clip not read yet as 30 and says so", () => {
    expect(footageFrameRate([lane({ kind: "video", mediaId: "a" })], new Map([["a", null]]))).toEqual({ rate: 30, unread: true })
    expect(footageFrameRate([lane({ kind: "video", mediaId: "a" })], new Map())).toEqual({ rate: 30, unread: true })
  })

  it("leaves a rate that could not be read, and pictures, out", () => {
    const rates = new Map([["a", 0], ["still", 60]])
    expect(footageFrameRate([lane({ kind: "video", mediaId: "a" }, { kind: "image", mediaId: "still" })], rates)).toEqual({ rate: 30, unread: false })
  })
})

describe("videoFrameRate", () => {
  it("takes the pick over the footage", () => {
    expect(videoFrameRate(30, { rate: 60, unread: false })).toBe(30)
    expect(videoFrameRate(null, { rate: 60, unread: false })).toBe(60)
    expect(videoFrameRate(undefined, { rate: 30, unread: true })).toBe(30)
  })
})
