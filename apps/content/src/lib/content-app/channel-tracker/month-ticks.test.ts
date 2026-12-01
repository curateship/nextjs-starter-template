import { describe, expect, it } from "vitest"

import { monthTicks } from "@/lib/content-app/channel-tracker/month-ticks"

/** `count` months ending at `last` ("2026-11"), oldest first. */
function monthsEnding(last: string, count: number): string[] {
  const [year, month] = last.split("-").map(Number)
  return Array.from({ length: count }, (_unused, index) => {
    const date = new Date(Date.UTC(year, month - 1 - (count - 1 - index), 1))
    return date.toISOString().slice(0, 7)
  })
}

describe("monthTicks", () => {
  it("labels every month when they all fit", () => {
    const months = monthsEnding("2026-11", 6)
    expect(monthTicks(months, 800)).toEqual({ months, years: false })
  })

  it("skips months on a wide chart so the labels shown still fit", () => {
    const months = monthsEnding("2026-11", 60)
    const ticks = monthTicks(months, 800)
    expect(ticks.years).toBe(false)
    expect(ticks.months[0]).toBe(months[0])
    // 60 labels of 56px in 800px: every fifth.
    expect(ticks.months).toHaveLength(12)
    expect(ticks.months.length * 56).toBeLessThanOrEqual(800)
  })

  it("names years alone on a phone, under each January", () => {
    const ticks = monthTicks(monthsEnding("2026-11", 36), 290)
    expect(ticks).toEqual({ months: ["2024-01", "2025-01", "2026-01"], years: true })
  })

  it("skips years on a phone when every year would touch", () => {
    const ticks = monthTicks(monthsEnding("2026-11", 240), 290)
    expect(ticks.years).toBe(true)
    // 20 years in 290px is 14.5px a year, so a 34px label needs every third.
    expect(ticks.months).toEqual(["2007-01", "2010-01", "2013-01", "2016-01", "2019-01", "2022-01", "2025-01"])
  })

  it("names the first month when a phone's stretch has no January", () => {
    expect(monthTicks(monthsEnding("2026-11", 8), 290)).toEqual({ months: ["2026-04"], years: false })
  })

  it("still labels every month on a phone when they fit", () => {
    const months = monthsEnding("2026-11", 3)
    expect(monthTicks(months, 290)).toEqual({ months, years: false })
  })

  it("has nothing to label with no months or no width", () => {
    expect(monthTicks([], 800)).toEqual({ months: [], years: false })
    expect(monthTicks(monthsEnding("2026-11", 3), 0)).toEqual({ months: [], years: false })
  })
})
