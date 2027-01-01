import { describe, expect, it } from "vitest"

import type { CopyListRow } from "@/lib/copy-trade/copies"
import { copyConcerns, copyNeedsYou, copyStatus } from "@/lib/copy-trade/copy-needs"
import { MADE_MONEY_DOT, WARNING_DOT } from "@/lib/trade/money-tone"

const copy = (over: Partial<CopyListRow>) =>
  ({ status: "active", why: null, pausedItself: false, traderLeft: null, ...over }) as CopyListRow

describe("a copy that needs Tyler", () => {
  const lossLimit = copy({ status: "paused", pausedItself: true, why: "Your copied trades lost more than the limit you set." })

  it("is one that paused itself, and nothing else", () => {
    expect(copyNeedsYou(lossLimit)).toBe(true)
    expect(copyNeedsYou(copy({ status: "paused", why: "You paused it." }))).toBe(false)
    // It leaves when it is resumed or stopped.
    expect(copyNeedsYou({ ...lossLimit, status: "active" })).toBe(false)
    expect(copyNeedsYou({ ...lossLimit, status: "stopped" })).toBe(false)
  })

  it("has an orange dot that says why, and a green one again after", () => {
    expect(copyStatus(lossLimit).dot).toBe(WARNING_DOT)
    expect(copyConcerns(lossLimit)).toEqual(["Your copied trades lost more than the limit you set."])
    expect(copyStatus({ ...lossLimit, status: "active", pausedItself: false, why: null }).dot).toBe(MADE_MONEY_DOT)
  })

  it("turns orange when the trader left Winners, without waiting for an answer", () => {
    const left = copy({ traderLeft: "Won 70 of 120 trades and lost money overall." })
    expect(copyStatus(left).dot).toBe(WARNING_DOT)
    expect(copyConcerns(left)[0]).toContain("no longer passes Winners' rules")
    expect(copyNeedsYou(left)).toBe(false)
    expect(copyConcerns({ ...left, status: "stopped" })).toEqual([])
  })
})
