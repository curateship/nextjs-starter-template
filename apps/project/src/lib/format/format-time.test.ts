import { describe, expect, it } from "vitest"

import { formatDuration, formatRecentDay, formatRecentDayAndTime } from "@/lib/format/format-time"

describe("formatDuration", () => {
  it("keeps the useful smaller part at each size", () => {
    expect(formatDuration(20_000)).toBe("20s")
    expect(formatDuration(9 * 60_000)).toBe("9m")
    expect(formatDuration((3 * 60 + 12) * 60_000)).toBe("3h 12m")
    expect(formatDuration((3 * 24 + 4) * 60 * 60_000)).toBe("3d 4h")
  })

  it("does not add an empty smaller part", () => {
    expect(formatDuration(3 * 60 * 60_000)).toBe("3h")
    expect(formatDuration(3 * 24 * 60 * 60_000)).toBe("3d")
  })

  it("lets a caller say what zero means", () => {
    expect(formatDuration(0, { zero: "under one candle" })).toBe(
      "under one candle"
    )
  })
})

describe("formatRecentDay and formatRecentDayAndTime", () => {
  const now = new Date(2026, 11, 23, 9, 0)

  it("leaves the year off a date in the current year", () => {
    expect(formatRecentDay(new Date(2026, 9, 14), now)).toBe("Oct 14")
    expect(formatRecentDayAndTime(new Date(2026, 7, 11, 14, 14), now)).toBe("Aug 11, 2:14 PM")
  })

  it("shows the year for any other year", () => {
    expect(formatRecentDay(new Date(2025, 9, 14), now)).toBe("Oct 14, 2025")
    expect(formatRecentDayAndTime(new Date(2025, 7, 11, 14, 14), now)).toBe("Aug 11, 2025, 2:14 PM")
  })

  it("shows a dash for no date and for one that cannot be read", () => {
    expect(formatRecentDay(null)).toBe("-")
    expect(formatRecentDayAndTime("not a date")).toBe("-")
  })
})
