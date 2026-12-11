import { describe, expect, it } from "vitest"

import { clashNameWords, endScreenBoxAt, endScreenClashes, inEndScreen } from "@/lib/video/end-screen"

describe("clashNameWords (Polish/13 Part 28)", () => {
  it("quotes a short name, cuts a long text clip's words at about 30 characters, and names a blank one a clip", () => {
    expect(clashNameWords("Logo")).toBe('"Logo"')
    expect(clashNameWords("Thanks for walking with me today, see you next week")).toBe('"Thanks for walking with me tod…"')
    expect(clashNameWords("  ")).toBe("a clip")
  })
})

const clip = (patch: Partial<Parameters<typeof endScreenClashes>[0][number]["clips"][number]>) => ({
  id: "c",
  kind: "text",
  name: "Thanks for walking",
  startMs: 0,
  durationMs: 5_000,
  ...patch,
})

describe("the end screen's time", () => {
  it("is the last 20 seconds", () => {
    expect(inEndScreen(99_999, 120_000)).toBe(false)
    expect(inEndScreen(100_000, 120_000)).toBe(true)
    expect(inEndScreen(120_000, 120_000)).toBe(true)
  })

  it("starts later by the outro's length, and never with an outro of 20 seconds or more", () => {
    expect(inEndScreen(104_999, 120_000, 5_000)).toBe(false)
    expect(inEndScreen(105_000, 120_000, 5_000)).toBe(true)
    expect(inEndScreen(119_000, 120_000, 20_000)).toBe(false)
    expect(endScreenClashes([{ clips: [clip({ x: 0.9, y: 0.7, startMs: 100_000, durationMs: 4_000 })] }], "16:9", 120_000, 5_000)).toEqual([])
  })

  it("is the whole of a video shorter than 20 seconds", () => {
    expect(inEndScreen(0, 12_000)).toBe(true)
  })
})

describe("the measured boxes", () => {
  it("are the video bottom left and Subscribe bottom right", () => {
    expect(endScreenBoxAt(0.18, 0.68)?.id).toBe("video")
    expect(endScreenBoxAt(0.9, 0.68)?.id).toBe("subscribe")
    expect(endScreenBoxAt(0.5, 0.5)).toBeNull()
    expect(endScreenBoxAt(0.9, 0.2)).toBeNull()
  })
})

describe("what sits under the end screen", () => {
  it("names words whose middle is in a box while the end screen is up", () => {
    const clashes = endScreenClashes([{ clips: [clip({ x: 0.9, y: 0.7, startMs: 100_000 })] }], "16:9", 120_000)
    expect(clashes).toEqual([expect.objectContaining({ name: "Thanks for walking", atMs: 100_000, box: expect.objectContaining({ id: "subscribe" }) })])
  })

  it("says the first moment it is under one, for a clip that started earlier", () => {
    const [clash] = endScreenClashes([{ clips: [clip({ x: 0.2, y: 0.7, startMs: 90_000, durationMs: 30_000 })] }], "16:9", 120_000)
    expect(clash.atMs).toBe(100_000)
  })

  it("leaves out words gone before the end screen, words in the middle, and the footage itself", () => {
    const clashes = endScreenClashes(
      [
        { clips: [clip({ x: 0.9, y: 0.7, startMs: 0, durationMs: 100_000 })] },
        { clips: [clip({ id: "mid", x: 0.5, y: 0.5, startMs: 110_000 })] },
        { clips: [clip({ id: "walk", kind: "video", startMs: 0, durationMs: 120_000 })] },
      ],
      "16:9",
      120_000
    )
    expect(clashes).toEqual([])
  })

  it("counts a small picture over the footage", () => {
    const clashes = endScreenClashes([{ clips: [clip({ kind: "image", scale: 0.3, x: 0.2, y: 0.7, startMs: 110_000 })] }], "16:9", 120_000)
    expect(clashes).toHaveLength(1)
  })

  it("is nothing on a tall video, which is a Short with no end screen", () => {
    expect(endScreenClashes([{ clips: [clip({ x: 0.9, y: 0.7, startMs: 100_000 })] }], "9:16", 120_000)).toEqual([])
  })
})
