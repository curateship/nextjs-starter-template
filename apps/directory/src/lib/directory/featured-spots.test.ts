import { describe, expect, it } from "vitest"

import { type FeaturedSpot, FREE_SPOT, pageOfSpots, spotEndsSoon } from "@/lib/directory/featured-spots"

const DAY = 86_400_000
const inDays = (days: number) => new Date(Date.now() + days * DAY)
const free = (title: string): FeaturedSpot => ({ ...FREE_SPOT, id: title, title, running: true, endedWords: "", endedAt: null })
const paid = (title: string, days: number, amount = 1000): FeaturedSpot => ({
  id: title,
  kind: "paid",
  title,
  plan: "30 days",
  startsAt: inDays(-30),
  endsAt: inDays(days),
  running: days > 0,
  endedWords: days > 0 ? "" : "Its days ran out",
  endedAt: days > 0 ? null : inDays(days),
  amount,
  currency: "cad",
  buyerEmail: "ann@example.com",
})
const ALL = [free("Zed"), paid("Long over", -40), paid("Later", 20, 9000), free("Amy"), paid("Next", 2), paid("Just over", -1)]
const page = { spots: "all", limit: 50, offset: 0 } as const
const names = (query: Partial<Parameters<typeof pageOfSpots>[1]> = {}) => pageOfSpots(ALL, { ...page, ...query }).rows.map((row) => row.title)

describe("a dashboard's featured spots", () => {
  it("start with the one ending next, then the ones with no end, then the latest to end", () => {
    expect(names()).toEqual(["Next", "Later", "Amy", "Zed", "Just over", "Long over"])
    expect(names({ sort: "ends", direction: "desc" })).toEqual(["Later", "Next", "Amy", "Zed", "Long over", "Just over"])
  })

  it("sort by each heading, and page after the search", () => {
    expect(names({ sort: "name" })[0]).toBe("Amy")
    expect(names({ sort: "paid" })[0]).toBe("Later")
    expect(names({ sort: "plan" })[0]).toBe("Just over")
    expect(pageOfSpots(ALL, { ...page, search: " OVER ", limit: 1, offset: 1 })).toMatchObject({ rows: [{ title: "Long over" }], total: 2 })
  })

  it("end soon within a week, never once they have ended or will renew", () => {
    expect(ALL.filter((row) => spotEndsSoon(row)).map((row) => row.title)).toEqual(["Next"])
    expect(spotEndsSoon(ALL[4]!, true)).toBe(false)
  })
})
