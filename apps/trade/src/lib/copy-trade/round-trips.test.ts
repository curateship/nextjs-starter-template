import { describe, expect, it } from "vitest"

import {
  buildRoundTrips,
  MOST_ORDERS_KEPT,
  type TraderFill,
} from "@/lib/copy-trade/round-trips"

let next = 0

/** `size` is signed: a buy is positive. */
function fill(
  heldBefore: number,
  size: number,
  px: number,
  at: number,
  extra: Partial<TraderFill> = {}
): TraderFill {
  next += 1
  return {
    fillId: `f${next}`,
    orderId: `o${next}`,
    marketId: "BTC",
    side: size > 0 ? "buy" : "sell",
    px,
    sz: Math.abs(size),
    at,
    closedPnl: 0,
    fee: 0,
    dir: "",
    liquidation: false,
    heldBefore,
    ...extra,
  }
}

describe("buildRoundTrips", () => {
  it("counts adding twice and taking half off as one trade", () => {
    const { trades, carry } = buildRoundTrips([
      fill(0, 1, 100, 1, { fee: 1 }),
      fill(1, 1, 110, 2, { fee: 1 }),
      fill(2, -1, 120, 3, { closedPnl: 15, fee: 1 }),
      fill(1, -1, 130, 4, { closedPnl: 25, fee: 1 }),
    ])
    expect(trades).toHaveLength(1)
    expect(trades[0]).toMatchObject({
      direction: "long",
      openedAt: 1,
      closedAt: 4,
      entryPx: 105,
      exitPx: 125,
      usd: 210,
      pnl: 36,
      fees: 4,
      buys: 2,
      sells: 2,
      addedWhileLosing: false,
    })
    expect(carry).toEqual({})
  })

  it("leaves out a trade whose start is not on record", () => {
    // The record opens on an add to a position 5 coins big. Read as an
    // opening, its sale would come out as a finished trade that never was.
    const { trades } = buildRoundTrips([
      fill(5, 1, 100, 1),
      fill(6, -6, 90, 2, { closedPnl: -500 }),
      fill(0, 1, 90, 3),
      fill(1, -1, 95, 4, { closedPnl: 5 }),
    ])
    expect(trades.map((trade) => trade.pnl)).toEqual([5])
  })

  it("puts the pieces of one millisecond back in order", () => {
    const { trades, holes } = buildRoundTrips([
      fill(3, 2, 100, 1),
      fill(0, 1, 100, 1),
      fill(1, 2, 100, 1),
      fill(2, -2, 101, 2, { closedPnl: 2 }),
      fill(5, -3, 101, 2, { closedPnl: 3 }),
    ])
    expect(holes).toBe(0)
    expect(trades).toHaveLength(1)
    expect(trades[0].pnl).toBe(5)
  })

  it("splits a flip: the money to the half that closed, the fee by size", () => {
    const { trades, carry } = buildRoundTrips([
      fill(0, 1, 100, 1),
      fill(1, -4, 110, 2, { closedPnl: 10, fee: 4 }),
      fill(-3, 3, 100, 3, { closedPnl: 30, fee: 1 }),
    ])
    expect(trades.map((trade) => [trade.direction, trade.pnl])).toEqual([
      ["short", 26],
      ["long", 9],
    ])
    expect(carry).toEqual({})
  })

  it("drops the trade a hole falls in and starts again from flat", () => {
    const { trades, holes } = buildRoundTrips([
      fill(0, 2, 100, 1),
      // 2 were held and this row says 9: something in between is missing.
      fill(9, -9, 90, 2, { closedPnl: -90 }),
      fill(0, 1, 90, 3),
      fill(1, -1, 91, 4, { closedPnl: 1 }),
    ])
    expect(holes).toBe(1)
    expect(trades.map((trade) => trade.pnl)).toEqual([1])
  })

  it("gives the same trades read in one go or carried on from yesterday", () => {
    const all = [
      fill(0, 2, 100, 1, { fee: 1 }),
      fill(2, 1, 95, 2, { fee: 1 }),
      fill(3, -5, 104, 3, { closedPnl: 17, fee: 2 }),
      fill(-2, 2, 100, 4, { closedPnl: 8, fee: 1 }),
      fill(0, 1, 50, 5, { marketId: "ETH" }),
    ]
    const whole = buildRoundTrips(all, {}, { keepOrders: true })
    for (let cut = 1; cut < all.length; cut += 1) {
      const first = buildRoundTrips(all.slice(0, cut), {}, { keepOrders: true })
      // Saved to the database and read back between the two reads.
      const saved = JSON.parse(JSON.stringify(first.carry))
      const rest = buildRoundTrips(all.slice(cut), saved, { keepOrders: true })
      expect([...rest.trades, ...first.trades]).toEqual(whole.trades)
      expect(rest.carry).toEqual(whole.carry)
    }
  })

  it("ends a trade that rounding leaves a hair away from nothing", () => {
    const { trades } = buildRoundTrips([
      fill(0, 0.1, 100, 1),
      fill(0.1, 0.2, 100, 2),
      // 0.1 + 0.2 is 0.30000000000000004 to a computer.
      fill(0.3, -0.3, 101, 3, { closedPnl: 1 }),
      fill(0, 0.5, 100, 4),
      fill(0.5, -0.5, 101, 5, { closedPnl: 1 }),
    ])
    expect(trades).toHaveLength(2)
  })

  it("counts buying more only once the trade is down 1%", () => {
    const at = (px: number) =>
      buildRoundTrips([
        fill(0, 1, 100, 1),
        fill(1, 1, px, 2),
        fill(2, -2, 100, 3),
      ]).trades[0].addedWhileLosing
    expect(at(99.5)).toBe(false)
    expect(at(99)).toBe(true)
    // A short loses as the price rises.
    const short = buildRoundTrips([
      fill(0, -1, 100, 1),
      fill(-1, -1, 102, 2),
      fill(-2, 2, 100, 3),
    ])
    expect(short.trades[0].addedWhileLosing).toBe(true)
  })

  it("counts one order once and keeps a long trade's first and last orders", () => {
    const pieces = [
      fill(0, 1, 100, 1, { orderId: "a" }),
      fill(1, 3, 104, 2, { orderId: "a" }),
      fill(4, -4, 110, 3, { orderId: "b" }),
    ]
    const [trade] = buildRoundTrips(pieces, {}, { keepOrders: true }).trades
    expect([trade.buys, trade.sells]).toEqual([1, 1])
    expect(trade.orders?.[0]).toMatchObject({ px: 103, sz: 4, at: 1 })

    const many = Array.from({ length: 1000 }, (_, i) => fill(i, 1, 100, i + 1))
    const [big] = buildRoundTrips(
      [...many, fill(1000, -1000, 100, 2000)],
      {},
      { keepOrders: true }
    ).trades
    expect(big.buys).toBe(1000)
    expect(big.orders).toHaveLength(MOST_ORDERS_KEPT)
    expect(big.orders?.[0].at).toBe(1)
    expect(big.orders?.at(-1)?.at).toBe(2000)
  })
})
