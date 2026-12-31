import { describe, expect, it } from "vitest"

import {
  hostOf,
  readTraderFill,
  readTraderPosition,
  readTwapFill,
} from "@/server/protocols/hyperliquid/trader-reads"

describe("a trader's position", () => {
  const position = (change: Record<string, unknown>) => ({
    type: "oneWay",
    position: {
      coin: "SOL",
      szi: "10",
      entryPx: "100",
      positionValue: "1100",
      liquidationPx: "99",
      leverage: { type: "cross", value: 5 },
      ...change,
    },
  })

  it("says how far up a long is and how far it is from being closed", () => {
    const read = readTraderPosition(position({}))
    expect(read).toMatchObject({ direction: "long", leverage: 5, usd: 1100 })
    expect(read?.percent).toBeCloseTo(10)
    expect(read?.liquidationPercent).toBeCloseTo(10)
  })

  it("turns both round for a short", () => {
    const read = readTraderPosition(
      position({ szi: "-10", liquidationPx: "132" })
    )
    expect(read?.direction).toBe("short")
    expect(read?.percent).toBeCloseTo(-10)
    expect(read?.liquidationPercent).toBeCloseTo(20)
  })

  it("leaves the distance out when Hyperliquid gives no such price", () => {
    expect(
      readTraderPosition(position({ liquidationPx: null }))?.liquidationPercent
    ).toBeNull()
    expect(readTraderPosition(position({ szi: "0.0" }))).toBeNull()
  })
})

it("reads a perps row with what was held before, and leaves spot out", () => {
  const row = {
    coin: "xyz:SILVER",
    px: "30",
    sz: "2",
    side: "A",
    time: 5,
    oid: 1,
    tid: 9,
    startPosition: "2.0",
    closedPnl: "4",
    fee: "0.1",
    dir: "Close Long",
  }
  expect(readTraderFill(row)).toMatchObject({
    marketId: "xyz:SILVER",
    side: "sell",
    heldBefore: 2,
    closedPnl: 4,
  })
  expect(readTraderFill({ ...row, coin: "@107" })).toBeNull()
  expect(readTraderFill({ ...row, coin: "PURR/USDC" })).toBeNull()
  expect(readTraderFill({ ...row, startPosition: undefined })).toBeNull()
})

it("reads a piece of a TWAP under the TWAP's own id", () => {
  // As Hyperliquid sent it on 31 Dec 2026: the id is beside the fill, not in it.
  const row = {
    fill: {
      coin: "HYPE",
      px: "83.318",
      sz: "96.8",
      side: "A",
      time: 1791474889007,
      startPosition: "1064.89",
      dir: "Close Long",
      closedPnl: "-989.6348",
      hash: `0x${"0".repeat(64)}`,
      oid: 568885425004,
      crossed: true,
      fee: "3.629332",
      tid: 735661349776129,
      feeToken: "USDC",
      twapId: null,
    },
    twapId: 2297120,
  }
  expect(readTwapFill(row)).toMatchObject({
    orderId: "twap:2297120",
    marketId: "HYPE",
    side: "sell",
    heldBefore: 1064.89,
    closedPnl: -989.6348,
  })
  expect(readTwapFill({ ...row, fill: { ...row.fill, coin: "@107" } })).toBeNull()
  expect(readTwapFill(row.fill)).toBeNull()
})

it("names the group hosting a market", () => {
  expect(hostOf("xyz:GOOGL")).toBe("xyz")
  expect(hostOf("BTC")).toBe("")
})
