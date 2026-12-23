import { describe, expect, it } from "vitest"

import { compareTickOutcome } from "@/lib/real-estate/real-estate-browser-lists"
import { reducedFromCents } from "@/lib/real-estate/real-estate-fields"

/** What ticking Compare does (task real-estate/01, Part 29), and how long a price drop shows (Part 30). */
describe("compareTickOutcome", () => {
  const sale = (id: string) => ({ id, deal: "sale" as const })

  it("adds, takes off, stops at four, and asks before mixing sale with rent", () => {
    expect(compareTickOutcome({ deal: "sale", ids: [] }, sale("a"))).toBe("add")
    expect(compareTickOutcome({ deal: "sale", ids: ["a"] }, sale("a"))).toBe("remove")
    expect(compareTickOutcome({ deal: "sale", ids: ["a", "b", "c", "d"] }, sale("e"))).toBe("full")
    expect(compareTickOutcome({ deal: "sale", ids: ["a"] }, { id: "r", deal: "rent" })).toBe("other-tab")
    // An emptied list has no tab of its own, so a rental starts one.
    expect(compareTickOutcome({ deal: "sale", ids: [] }, { id: "r", deal: "rent" })).toBe("add")
    // Taking one off always works, even from a full list.
    expect(compareTickOutcome({ deal: "sale", ids: ["a", "b", "c", "d"] }, sale("d"))).toBe("remove")
  })
})

describe("reducedFromCents", () => {
  const droppedAt = new Date("2099-01-05T12:00:00Z")
  const days = (count: number) => new Date(droppedAt.getTime() + count * 24 * 60 * 60 * 1000)
  const property = { priceCents: 849_000_00, priceWasCents: 899_000_00, priceDroppedAt: droppedAt }

  it("says what the price came down from for 14 days", () => {
    expect(reducedFromCents(property, days(0))).toBe(899_000_00)
    expect(reducedFromCents(property, days(13.9))).toBe(899_000_00)
    expect(reducedFromCents(property, days(14))).toBeNull()
  })

  it("says nothing with no drop, no price, or a price back above the old one", () => {
    expect(reducedFromCents({ priceCents: 849_000_00, priceWasCents: null, priceDroppedAt: null }, days(1))).toBeNull()
    expect(reducedFromCents({ ...property, priceCents: null }, days(1))).toBeNull()
    expect(reducedFromCents({ ...property, priceCents: 899_000_00 }, days(1))).toBeNull()
  })
})
