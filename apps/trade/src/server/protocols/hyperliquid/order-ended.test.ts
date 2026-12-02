import { describe, expect, it } from "vitest"

import { hyperliquidOrderEndedFrom } from "@/server/protocols/hyperliquid/orders"
import { getProtocol } from "@/server/protocols/registry"

/**
 * Hyperliquid's own answers for the three 181 PONS close orders of
 * 2 Dec 2026, copied from `orderStatus`. The close waited on order
 * 622475085094 for good, because nothing asked Hyperliquid whether it had
 * ended, and it had: "reduceOnlyCanceled", three seconds after it arrived.
 */
function reply(status: string, sz = "181.0", origSz = "181.0") {
  return {
    status: "order",
    order: {
      order: {
        coin: "PONS",
        side: "A",
        limitPx: "0.1249",
        sz,
        oid: 622475085094,
        timestamp: 1796244638196,
        triggerCondition: "N/A",
        isTrigger: false,
        triggerPx: "0.0",
        children: [],
        isPositionTpsl: false,
        reduceOnly: true,
        orderType: "Limit",
        origSz,
        tif: "Alo",
        cloid: "0x2b454cafacfa4eeb88dd7ba5f0cacfba",
      },
      status,
      statusTimestamp: 1796244641229,
    },
  }
}

describe("whether Hyperliquid has ended an order", () => {
  it("reads the PONS close's reduceOnlyCanceled as ended with nothing sold", () => {
    expect(hyperliquidOrderEndedFrom(reply("reduceOnlyCanceled"))).toEqual({
      ended: true,
      filledSz: 0,
    })
  })

  it("reads a plain cancel and a post-only refusal as ended", () => {
    expect(hyperliquidOrderEndedFrom(reply("canceled"))).toEqual({
      ended: true,
      filledSz: 0,
    })
    expect(hyperliquidOrderEndedFrom(reply("badAloPxRejected"))).toEqual({
      ended: true,
      filledSz: 0,
    })
  })

  it("counts what a cancelled order sold before it ended", () => {
    expect(
      hyperliquidOrderEndedFrom(reply("canceled", "121.0", "181.0"))
    ).toEqual({ ended: true, filledSz: 60 })
  })

  it("reads a filled order as ended with all of it sold", () => {
    expect(hyperliquidOrderEndedFrom(reply("filled", "0.0"))).toEqual({
      ended: true,
      filledSz: 181,
    })
  })

  it("reads an open order as still working", () => {
    expect(hyperliquidOrderEndedFrom(reply("open"))).toEqual({
      ended: false,
      filledSz: 0,
    })
  })

  it("gives no answer for an order it cannot find or a status it does not know", () => {
    expect(hyperliquidOrderEndedFrom({ status: "unknownOid" })).toBeNull()
    expect(hyperliquidOrderEndedFrom(reply("somethingNew"))).toBeNull()
    expect(hyperliquidOrderEndedFrom(null)).toBeNull()
  })

  it("is wired into the engine for Hyperliquid wallets", () => {
    expect(getProtocol("hyperliquid").orders?.orderEnded).toBeTypeOf("function")
  })
})
