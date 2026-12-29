import { describe, expect, it, vi } from "vitest"

vi.mock("@/lib/api/trade/vwap", () => ({ readVwapCandles: vi.fn() }))

import { joinVwapCandles } from "@/components/trade/use-vwap-candles"
import type { VwapCandles } from "@/lib/trade/vwap"

const STEP = 15 * 60_000

const slice = (first: number, last: number, close = 1) => ({
  bars: Array.from({ length: last - first }, (_, index) => ({
    openTime: (first + index) * STEP,
    high: close,
    low: close,
    close,
    volume: 1,
  })),
  loadedFrom: first * STEP,
  through: last * STEP,
})
const candles = (
  first: number,
  last: number,
  extra: Partial<VwapCandles> = {}
): VwapCandles => ({
  ...slice(first, last),
  barMs: STEP,
  fine: null,
  stock: false,
  source: "stored",
  ...extra,
})

describe("adding newly closed candles", () => {
  it("puts them behind the old ones and takes the newer copy of an overlap", () => {
    const both = joinVwapCandles(candles(0, 10), {
      ...candles(9, 12),
      ...slice(9, 12, 2),
    })!
    expect(both.bars.map((bar) => bar.openTime / STEP)).toEqual(
      Array.from({ length: 12 }, (_, index) => index)
    )
    expect(both.bars[9].close).toBe(2)
    expect([both.loadedFrom, both.through]).toEqual([0, 12 * STEP])
  })

  it("starts over when there is a hole, or the source changed", () => {
    expect(joinVwapCandles(candles(0, 10), candles(11, 12))).toBeNull()
    expect(
      joinVwapCandles(candles(0, 10), candles(9, 12, { source: "recent" }))
    ).toBeNull()
  })

  it("keeps the small candles when a new read of them failed", () => {
    const fine = { ...slice(0, 10), barMs: 60_000 }
    expect(
      joinVwapCandles(candles(0, 10, { fine }), candles(9, 12))!.fine
    ).toEqual(fine)
  })
})
