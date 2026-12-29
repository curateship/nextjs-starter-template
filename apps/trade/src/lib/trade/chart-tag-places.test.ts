import { describe, expect, it } from "vitest"

import { placeTags } from "@/lib/trade/chart-tag-places"

describe("where the name tags go", () => {
  it("leaves a tag on its line when nothing is in the way", () => {
    expect(placeTags([50, 120], [], 300)).toEqual([50, 120])
  })

  it("moves off an order's label and off another tag", () => {
    const [one, two] = placeTags([100, 104], [100], 300)
    expect(Math.abs(one - 100)).toBeGreaterThanOrEqual(20)
    expect(Math.abs(two - 100)).toBeGreaterThanOrEqual(20)
    expect(Math.abs(one - two)).toBeGreaterThanOrEqual(20)
  })

  it("stays inside the chart", () => {
    const placed = placeTags([5, 6, 7], [5], 300)
    for (const y of placed) expect(y).toBeGreaterThanOrEqual(5)
  })

  it("stays on its line when every spot near it is taken", () => {
    const orders = Array.from({ length: 30 }, (_, index) => index * 10)
    expect(placeTags([150], orders, 300)).toEqual([150])
  })
})
