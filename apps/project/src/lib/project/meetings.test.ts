import { describe, expect, it } from "vitest"

import { endAfter, minutesBetween } from "@/lib/project/meetings"

describe("a meeting's end following its start", () => {
  it("keeps the length", () => {
    expect(endAfter("14:00", minutesBetween("10:00", "10:30"))).toBe("14:30")
    expect(endAfter("08:15", minutesBetween("10:00", "11:45"))).toBe("10:00")
  })

  it("stops at 23:59", () => {
    expect(endAfter("23:45", 30)).toBe("23:59")
  })

  it("is below zero when the end is before the start", () => {
    expect(minutesBetween("10:30", "10:00")).toBe(-30)
  })
})
