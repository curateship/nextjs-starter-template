import { describe, expect, it } from "vitest"

import { footageIs4k } from "@/lib/video/footage-4k"
import type { ProjectTimeline } from "@/lib/video/timeline-schema"

const lane = (...clips: { kind: "video" | "image"; mediaId: string }[]): ProjectTimeline["tracks"][number] => ({
  id: "lane",
  muted: false,
  clips: clips.map((clip, index) => ({
    id: `clip-${index}`,
    name: clip.mediaId,
    startMs: index * 1000,
    durationMs: 1000,
    trimStartMs: 0,
    ...clip,
  })),
})

describe("whether a video's footage can be exported in 4K", () => {
  it("is yes when one clip was filmed in 4K, wide or tall", () => {
    const tracks = [lane({ kind: "video", mediaId: "phone" }, { kind: "video", mediaId: "drone" })]
    expect(footageIs4k(tracks, new Map([["phone", 1080], ["drone", 2160]]))).toBe(true)
  })

  it("is no for footage under 4K, and for a 4K picture, which is not a clip filmed", () => {
    expect(footageIs4k([lane({ kind: "video", mediaId: "phone" })], new Map([["phone", 1440]]))).toBe(false)
    expect(footageIs4k([lane({ kind: "image", mediaId: "photo" })], new Map([["photo", 3000]]))).toBe(false)
  })

  it("is no while a file is still being read, or could not be", () => {
    const tracks = [lane({ kind: "video", mediaId: "drone" })]
    expect(footageIs4k(tracks, new Map([["drone", null]]))).toBe(false)
    expect(footageIs4k(tracks, new Map([["drone", 0]]))).toBe(false)
    expect(footageIs4k(tracks, new Map())).toBe(false)
  })
})
