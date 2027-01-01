import { describe, expect, it } from "vitest"

import {
  followPiece,
  movesFromFills,
  type HeardFill,
  type WatchedPosition,
} from "@/lib/copy-trade/trader-moves"

let id = 0
function piece(
  side: "buy" | "sell",
  sz: number,
  heldBefore: number,
  extra: Partial<HeardFill> = {}
): HeardFill {
  id += 1
  return {
    fillId: `f${id}`,
    orderId: "1",
    orderKey: "1",
    marketId: "SOL",
    side,
    px: 100,
    sz,
    at: 1_000 + id,
    closedPnl: 0,
    fee: 0,
    dir: "",
    liquidation: false,
    heldBefore,
    hosted: false,
    ...extra,
  }
}

describe("a trader's pieces as moves", () => {
  it("folds one order's pieces into one move at their average price", () => {
    const [move, ...more] = movesFromFills([
      piece("buy", 1, 0, { px: 100 }),
      piece("buy", 3, 1, { px: 104 }),
    ])
    expect(more).toEqual([])
    expect(move).toMatchObject({
      delta: 4,
      px: 103,
      heldBefore: 0,
      heldAfter: 4,
      orderKeys: ["1"],
    })
  })

  it("puts pieces of one millisecond back in the order they filled", () => {
    const moves = movesFromFills([
      piece("buy", 2, 3, { at: 5 }),
      piece("buy", 1, 0, { at: 5 }),
      piece("buy", 2, 1, { at: 5 }),
    ])
    expect(moves).toHaveLength(1)
    expect(moves[0]).toMatchObject({ heldBefore: 0, heldAfter: 5, delta: 5 })
  })

  it("keeps a close and a new open apart, however close together", () => {
    const moves = movesFromFills([
      piece("sell", 5, 5, { orderKey: "2" }),
      piece("buy", 5, 0, { orderKey: "3" }),
    ])
    expect(moves.map((move) => [move.heldBefore, move.heldAfter])).toEqual([
      [5, 0],
      [0, 5],
    ])
  })

  it("keeps a close and a new short apart when they are two orders", () => {
    const moves = movesFromFills([
      piece("sell", 5, 5, { orderKey: "2" }),
      piece("sell", 2, 0, { orderKey: "3" }),
    ])
    expect(moves.map((move) => [move.heldBefore, move.heldAfter])).toEqual([
      [5, 0],
      [0, -2],
    ])
  })

  it("reads one order that sells a long into a short as turning round", () => {
    const moves = movesFromFills([
      piece("sell", 5, 5, { orderKey: "2" }),
      piece("sell", 2, 0, { orderKey: "2" }),
    ])
    expect(moves).toHaveLength(1)
    expect(moves[0]).toMatchObject({ heldBefore: 5, heldAfter: -2 })
  })

  it("starts again where the record has a hole in it", () => {
    const moves = movesFromFills([piece("buy", 1, 0), piece("buy", 1, 40)])
    expect(moves.map((move) => [move.heldBefore, move.heldAfter])).toEqual([
      [0, 1],
      [40, 41],
    ])
  })

  it("calls a leftover of a rounding nothing", () => {
    const [move] = movesFromFills([piece("sell", 0.3, 0.1 + 0.2)])
    expect(move.heldAfter).toBe(0)
  })

  it("gives moves of several coins in the order they happened", () => {
    const moves = movesFromFills([
      piece("buy", 1, 0, { marketId: "ETH", at: 9 }),
      piece("buy", 1, 0, { marketId: "BTC", at: 3 }),
    ])
    expect(moves.map((move) => move.marketId)).toEqual(["BTC", "ETH"])
  })
})

describe("following a trader for the bell", () => {
  const trade = (side: "buy" | "sell", sz: number, px: number) => ({
    marketId: "SOL",
    side,
    sz,
    px,
  })

  it("says one open and one close, and nothing for adding and trimming", () => {
    const held = new Map<string, WatchedPosition>()
    expect(followPiece(held, trade("buy", 1, 100))).toEqual([
      { kind: "opened", direction: "long", percent: null },
    ])
    expect(followPiece(held, trade("buy", 1, 110))).toEqual([])
    expect(followPiece(held, trade("sell", 1, 115.5))).toEqual([])
    const [closed] = followPiece(held, trade("sell", 1, 105))
    // In at $105 on average. One sold 10% up and one level: 5% up in all.
    expect(closed).toMatchObject({ kind: "closed", direction: "long" })
    expect(closed.percent).toBeCloseTo(5, 6)
    expect(held.size).toBe(0)
  })

  it("counts a short as up when the price falls", () => {
    const held = new Map<string, WatchedPosition>()
    followPiece(held, trade("sell", 2, 100))
    const [closed] = followPiece(held, trade("buy", 2, 90))
    expect(closed).toMatchObject({ kind: "closed", direction: "short" })
    expect(closed.percent).toBeCloseTo(10, 6)
  })

  it("says both when one trade turns a long into a short", () => {
    const held = new Map<string, WatchedPosition>([
      ["SOL", { szi: 1, entryPx: 100, made: 0, sold: 0 }],
    ])
    expect(followPiece(held, trade("sell", 3, 100)).map((one) => one.kind)).toEqual([
      "closed",
      "opened",
    ])
    expect(held.get("SOL")).toMatchObject({ szi: -2, entryPx: 100 })
  })
})
