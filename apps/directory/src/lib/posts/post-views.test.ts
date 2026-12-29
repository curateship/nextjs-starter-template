import { describe, expect, it } from "vitest"

import { viewBars } from "@/lib/posts/post-views"

describe("the Views tab's bars", () => {
  const at = new Date("2026-03-02T03:00:00Z")

  it("has one for each day, with the quiet ones empty", () => {
    const bars = viewBars({ days: 7, daily: [{ day: "2026-02-24", views: 3 }, { day: "2026-03-02", views: 5 }] }, at)
    expect(bars.map((bar) => bar.label)).toEqual(["Feb 24", "Feb 25", "Feb 26", "Feb 27", "Feb 28", "Mar 1", "Mar 2"])
    expect(bars.map((bar) => bar.views)).toEqual([3, 0, 0, 0, 0, 0, 5])
  })

  it("draws a year by the month, and loses no day of it", () => {
    const daily = [{ day: "2025-03-03", views: 2 }, { day: "2025-12-31", views: 4 }, { day: "2026-03-01", views: 1 }]
    const bars = viewBars({ days: 365, daily }, at)
    expect(bars).toHaveLength(13)
    expect(bars[0]).toEqual({ label: "Mar 2025", views: 2 })
    expect(bars.at(-1)).toEqual({ label: "Mar", views: 1 })
    expect(bars.reduce((sum, bar) => sum + bar.views, 0)).toBe(7)
  })
})
