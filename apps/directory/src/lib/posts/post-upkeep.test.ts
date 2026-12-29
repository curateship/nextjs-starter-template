import { describe, expect, it } from "vitest"

import { featuredText, isFeaturedOn, isInSeason, isYearDay } from "@/lib/posts/post-featured"
import { isTimeToCheck } from "@/lib/posts/post-upkeep"

const season = { featuredFromDay: "05-01", featuredToDay: "09-30" }
const never = { featuredFromDay: null, featuredToDay: null }

describe("Time to check again", () => {
  it("is a year after somebody last looked", () => {
    expect(isTimeToCheck({ lastLooked: "2025-12-28", ...never }, "2026-12-29")).toBe(true)
    expect(isTimeToCheck({ lastLooked: "2025-12-30", ...never }, "2026-12-29")).toBe(false)
  })

  it("comes a month before a yearly season nobody has looked at since the last", () => {
    expect(isTimeToCheck({ lastLooked: "2026-08-01", ...season }, "2027-04-10")).toBe(true)
    expect(isTimeToCheck({ lastLooked: "2026-11-01", ...season }, "2027-04-10")).toBe(false)
    expect(isTimeToCheck({ lastLooked: "2026-08-01", ...season }, "2027-02-10")).toBe(false)
  })
})

describe("Featured", () => {
  it("runs over New Year, and through its last day", () => {
    expect(isInSeason("01-05", "12-01", "01-31")).toBe(true)
    expect(isInSeason("06-05", "12-01", "01-31")).toBe(false)
    const until = { featured: true, featuredUntil: "2027-01-31", ...never }
    expect(isFeaturedOn(until, "2027-01-31")).toBe(true)
    expect(isFeaturedOn(until, "2027-02-01")).toBe(false)
    expect(featuredText(until, "2026-12-29")).toBe("Featured until Jan 31, 2027")
    expect(isYearDay("02-30")).toBe(false)
  })
})
