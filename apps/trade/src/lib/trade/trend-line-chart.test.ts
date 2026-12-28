import { describe, expect, it } from "vitest"

import {
  trendLineAwayWords,
  trendLineRecordWords,
} from "@/lib/trade/trend-line-chart"

describe("what a clicked line says", () => {
  it("names how far price is and on which side", () => {
    const flat = {
      from: { time: 0, price: 102 },
      to: { time: 10, price: 102 },
    }
    expect(trendLineAwayWords(flat, 100, 20)).toBe("2.00% above price")
    expect(trendLineAwayWords(flat, 104, 20)).toBe("1.92% below price")
  })

  it("counts only breaks that finished", () => {
    expect(trendLineRecordWords({ count: 20, keptGoing: 7 }, "BTC 1h")).toBe(
      "Last 20 breaks on BTC 1h: 7 moved as far as the gap between the lines before coming back."
    )
    expect(trendLineRecordWords({ count: 0, keptGoing: 0 }, "BTC 1h")).toBe(
      "No finished breaks on BTC 1h to count yet."
    )
  })
})
