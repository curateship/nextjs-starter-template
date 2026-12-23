import { describe, expect, it } from "vitest"

import { binDaysLeft } from "@/lib/project/bin-days"

describe("binDaysLeft", () => {
  // Noon on the reader's own clock, away from midnight and from clock changes.
  const deleted = new Date(2026, 5, 1, 12)
  const later = (days: number, hours = 0) => new Date(2026, 5, 1 + days, 12 + hours)
  const line = (now: Date) => binDaysLeft(deleted.toISOString(), now)

  it("counts down from 30", () => {
    expect(line(deleted)).toBe("30 days left")
    expect(line(later(18))).toBe("12 days left")
    expect(line(later(29))).toBe("1 day left")
  })

  it("says Goes today on the last day, before and after the moment it is up", () => {
    expect(line(later(30, -11))).toBe("Goes today")
    expect(line(later(30, 3))).toBe("Goes today")
  })

  it("still says Goes today while a late clean-up is on its way", () => {
    expect(line(later(31))).toBe("Goes today")
  })
})
