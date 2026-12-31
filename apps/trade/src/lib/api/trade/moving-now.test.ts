import { describe, expect, it, vi } from "vitest"
import type { MarketCatalog, ProtocolId } from "@/lib/protocols/contracts"

const mocks = vi.hoisted(() => ({ fetch: vi.fn() }))
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const builder = {
      middleware: () => builder,
      inputValidator: () => builder,
      handler:
        <T>(
          fn: (input: {
            data: { protocol?: ProtocolId }
            context: { user: { id: string } }
          }) => T
        ) =>
        (input: { data: { protocol?: ProtocolId } }) =>
          fn({ ...input, context: { user: { id: "account" } } }),
    }
    return builder
  },
}))
vi.mock("@/server/guards", () => ({ userGet: {} }))
vi.mock("@/server/protocols/market-catalog", () => ({
  loadRawMarketCatalog: mocks.fetch,
}))
vi.mock("@/server/protocols/registry", () => ({
  listProtocols: () => [
    {
      id: "aster",
      label: "Aster",
      networks: ["mainnet"],
      capabilities: { markets: true, orders: true },
    },
    {
      id: "phemex",
      label: "Phemex",
      networks: ["mainnet"],
      capabilities: { markets: true, orders: true },
    },
    {
      id: "lighter",
      label: "Lighter",
      networks: ["testnet"],
      capabilities: { markets: true, orders: false },
    },
  ],
}))
vi.mock("@/server/trade/prefs", () => ({
  loadMinimumMarketVolume: async () => 100,
}))
vi.mock("@/lib/api/trade/markets", () => ({
  getMarketsErrorMessage: () => "The exchange did not answer.",
}))

import { loadMovingNow } from "./moving-now"

describe("the mainnet market fan-out", () => {
  it("streams a fast venue before a slow failure and omits venues without mainnet", async () => {
    let reject!: (error: Error) => void
    const slow = new Promise<MarketCatalog>((_, fail) => {
      reject = fail
    })
    mocks.fetch
      .mockImplementationOnce(() =>
        Promise.resolve({
          protocol: "aster",
          protocolLabel: "Aster",
          network: "mainnet",
          rows: [
            { key: "aster:mainnet:QUIET", volume24hUsd: 99 },
            { key: "aster:mainnet:BUSY", volume24hUsd: 100 },
          ],
        })
      )
      .mockImplementationOnce(() => slow)
    const result = await loadMovingNow()
    expect(result.venues.map((venue) => venue.protocol)).toEqual([
      "aster",
      "phemex",
    ])
    // The account's smallest daily volume, $100 here, hides the quiet one.
    const fast = (await result.venues[0].answer).catalog
    expect(fast?.protocol).toBe("aster")
    expect(fast?.rows.map((row) => row.key)).toEqual(["aster:mainnet:BUSY"])
    reject(new Error("down"))
    expect(await result.venues[1].answer).toMatchObject({
      protocolLabel: "Phemex",
      catalog: null,
      message: "The exchange did not answer.",
    })
    expect(mocks.fetch).not.toHaveBeenCalledWith("lighter", expect.anything())
  })
  it("retries only the requested venue", async () => {
    mocks.fetch.mockClear().mockResolvedValue({
      protocol: "aster",
      protocolLabel: "Aster",
      network: "mainnet",
      rows: [],
    })
    const result = await loadMovingNow("aster")
    expect(result.venues).toHaveLength(1)
    await result.venues[0].answer
    expect(mocks.fetch).toHaveBeenCalledExactlyOnceWith("aster", "mainnet")
  })
})
