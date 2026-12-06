import { describe, expect, it } from "vitest"

import { timeUnderCursor } from "@/lib/video/video-description"

describe("a time under the cursor in the description", () => {
  const text = "Intro\n1:44 The trick\n1:02:03 Outro, 12:345 not a time"
  it("reads minutes and seconds, and hours, wherever the cursor sits in them", () => {
    expect(timeUnderCursor(text, 6)).toBe(104_000)
    expect(timeUnderCursor(text, 10)).toBe(104_000)
    expect(timeUnderCursor(text, 23)).toBe(3_723_000)
  })
  it("is null away from a time and in a longer number", () => {
    expect(timeUnderCursor(text, 2)).toBeNull()
    expect(timeUnderCursor(text, text.indexOf("12:345") + 2)).toBeNull()
  })
})
