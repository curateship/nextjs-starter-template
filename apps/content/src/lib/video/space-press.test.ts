import { describe, expect, it } from "vitest"

import { pressWhenText } from "@/lib/video/space-press"

describe("pressWhenText", () => {
  const now = new Date("2026-12-10T20:00:00.000Z")

  it("says tomorrow in the presser's own time zone", () => {
    expect(pressWhenText(new Date("2026-12-11T20:00:00.000Z"), "UTC", now)).toBe("tomorrow at 8:00 PM")
  })

  it("says today when the day is up later today there", () => {
    // 20:00 UTC is 12:00 in Los Angeles; 23:40 UTC is 3:40 PM the same day.
    expect(pressWhenText(new Date("2026-12-10T23:40:00.000Z"), "America/Los_Angeles", now)).toBe("today at 3:40 PM")
  })

  it("falls back to UTC for a zone it does not know", () => {
    expect(pressWhenText(new Date("2026-12-11T20:00:00.000Z"), "Not/AZone", now)).toBe("tomorrow at 8:00 PM")
  })
})
