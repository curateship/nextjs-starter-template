import { describe, expect, it } from "vitest"

import { isPriced, measureOpenTrade, movedToday, type OpenTrade } from "@/lib/copy-trade/open-trades"

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
const MIDNIGHT = 100 * DAY
const today = "2027-01-02"
const seen = (extra: object = {}) => ({
  openedAt: MIDNIGHT - DAY,
  coins: 2,
  cost: 100,
  px: 110 as number | null,
  at: MIDNIGHT + MINUTE,
  today,
  dayStart: MIDNIGHT,
  ...extra,
})
const open = (extra: Partial<OpenTrade> = {}): OpenTrade => ({
  openedAt: MIDNIGHT - DAY,
  coins: 2,
  px: 110,
  pxAt: MIDNIGHT + MINUTE,
  openUsd: 20,
  day: today,
  dayCoins: 2,
  dayUsd: 50,
  ...extra,
})
const moved = (trade: OpenTrade, fills: Parameters<typeof movedToday>[1] = []) =>
  movedToday(trade, fills, MIDNIGHT, today, MIDNIGHT + 2 * MINUTE)
const sold = (sz: number) => ({ side: "sell" as const, sz, at: MIDNIGHT + MINUTE })

describe("measuring what a copy holds", () => {
  it("starts the day with the last look before midnight, and keeps that all day", () => {
    const yesterday = open({ day: "2027-01-01", openUsd: 30, dayCoins: 9, dayUsd: 9 })
    const first = measureOpenTrade(yesterday, seen())
    expect(first).toMatchObject({ openUsd: 20, day: today, dayCoins: 2, dayUsd: 30 })
    expect(measureOpenTrade(first, seen({ px: 90 }))).toMatchObject({ openUsd: -20, dayCoins: 2, dayUsd: 30 })
  })

  it("starts at nothing for a trade bought today, and at now for one it never looked at before", () => {
    expect(measureOpenTrade(undefined, seen({ openedAt: MIDNIGHT + 1 }))).toMatchObject({ dayCoins: 0, dayUsd: 0 })
    expect(measureOpenTrade(undefined, seen())).toMatchObject({ dayCoins: 2, dayUsd: 20 })
  })

  it("is a loss for a short when the price goes up", () => {
    expect(measureOpenTrade(undefined, seen({ coins: -2 })).openUsd).toBe(-20)
  })

  it("keeps the last price and its time when none was heard, and has no result before the first", () => {
    expect(measureOpenTrade(open({ pxAt: 7 }), seen({ px: null }))).toMatchObject({ px: 110, pxAt: 7, openUsd: 20 })
    const never = measureOpenTrade(undefined, seen({ px: null }))
    expect(never).toMatchObject({ px: null, openUsd: null, dayUsd: null })
    // The day then starts at the first price, not at nothing.
    expect(measureOpenTrade(never, seen())).toMatchObject({ openUsd: 20, dayUsd: 20 })
  })

  it("does not take a price from minutes ago for the price now", () => {
    const at = MIDNIGHT + MINUTE
    expect(isPriced(open(), at + 2 * MINUTE)).toBe(true)
    expect(isPriced(open(), at + 3 * MINUTE)).toBe(false)
    expect(isPriced(open({ coins: 0, pxAt: null }), at)).toBe(true)
  })
})

describe("how much an open trade moved today", () => {
  it("is the difference with midnight", () => {
    expect(moved(open())).toBe(-30)
  })

  it("takes off what was up at midnight once the copy sells, which its sale banks again", () => {
    expect(moved(open({ coins: 0, openUsd: 0 }), [sold(2)])).toBe(-50)
    expect(moved(open({ coins: 1, openUsd: 10 }), [sold(1)])).toBe(-40)
  })

  it("leaves out the part you sold yourself", () => {
    expect(moved(open({ coins: 0, openUsd: 0 }))).toBe(0)
    expect(moved(open({ coins: 1, openUsd: 10 }))).toBe(10 - 25)
  })

  it("tells a trade bought again today from the one held at midnight", () => {
    const again = open({ openedAt: MIDNIGHT + 30_000, coins: 3, openUsd: 6 })
    const before = { side: "sell" as const, sz: 2, at: MIDNIGHT + 10_000 }
    const after = { side: "buy" as const, sz: 3, at: MIDNIGHT + 31_000 }
    expect(moved(again, [before, after])).toBe(6 - 50)
    expect(moved(again, [after])).toBe(6)
  })

  it("is not known without a price", () => {
    expect(moved(open({ pxAt: MIDNIGHT - 5 * MINUTE }))).toBeNull()
  })
})
