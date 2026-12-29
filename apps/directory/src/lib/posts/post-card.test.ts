import { describe, expect, it } from "vitest"

import { coverFocusStyle, coverSrcSet, postCardLabel } from "@/lib/posts/post-card"
import { momentOnSiteDay, siteDay } from "@/lib/posts/site-day"

describe("a post's card", () => {
  it("is labelled by its kind, or its category when it has none", () => {
    const category = { name: "Pizza", slug: "pizza" }
    expect(postCardLabel({ kind: { name: "Guides", slug: "guides", color: "green" }, category })).toBe("Guides")
    expect(postCardLabel({ kind: null, category })).toBe("Pizza")
    expect(postCardLabel({ kind: null, category: null })).toBeNull()
  })

  it("asks for no smaller copy of a video's still, which is on YouTube", () => {
    expect(coverSrcSet("https://i.ytimg.com/vi/abc/hqdefault.jpg")).toBeUndefined()
  })

  it("moves a crop only when a spot was picked", () => {
    expect(coverFocusStyle({ x: 50, y: 50 })).toBeUndefined()
    expect(coverFocusStyle({ x: 20, y: 80 })).toEqual({ objectPosition: "20% 80%" })
  })
})

describe("a site's own day", () => {
  it("is not the next one while it is still evening there", () => {
    expect(siteDay("America/Toronto", new Date("2026-09-18T01:00:00Z"))).toBe("2026-09-17")
  })

  it("finds the moment a clock there reads, on either side of the clocks changing", () => {
    expect(momentOnSiteDay("America/Toronto", "2026-07-01", "09:00").toISOString()).toBe("2026-07-01T13:00:00.000Z")
    expect(momentOnSiteDay("America/Toronto", "2026-12-01", "09:00").toISOString()).toBe("2026-12-01T14:00:00.000Z")
    expect(momentOnSiteDay("America/Toronto", "2026-11-01", "12:00").toISOString()).toBe("2026-11-01T17:00:00.000Z")
  })
})
