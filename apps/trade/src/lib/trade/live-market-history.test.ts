// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import type { LiveFigures, MarketCatalog } from "@/lib/protocols/contracts"

const feed = vi.hoisted(() => ({
  figures: (_updates: ReadonlyMap<string, LiveFigures>) => {},
  catchUp: () => {},
  stops: vi.fn(),
}))
vi.mock("@/lib/protocols/live-registry", () => ({
  getLiveAdapter: () => ({
    watchFigures: (_network: string, listener: typeof feed.figures) => {
      feed.figures = listener
      return feed.stops
    },
    watchCatchUp: (_network: string, listener: () => void) => {
      feed.catchUp = listener
      return feed.stops
    },
  }),
}))
vi.mock("@/lib/api/trade/markets", () => ({ refreshMarketPrices: vi.fn() }))

import {
  clearLiveCatalog,
  liveFiguresOf,
  liveVenueStatus,
  marketHistory,
  retainMarketHistory,
  startLiveMarketData,
} from "./live-market"

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
describe("live figures", () => {
  it("keeps the latest figures, expires stale ones and clears windows on recovery", () => {
    vi.useFakeTimers()
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) =>
      setTimeout(() => callback(Date.now()), 16)
    )
    vi.stubGlobal("cancelAnimationFrame", clearTimeout)
    vi.setSystemTime(1_000_000)
    const key = "aster:mainnet:BTCUSDT"
    const catalog: MarketCatalog = {
      protocol: "aster",
      protocolLabel: "Aster",
      network: "mainnet",
      networkLabel: "Mainnet",
      picker: {
        categories: "crypto-only",
        hip3: false,
        funding: true,
        openInterest: false,
      },
      rows: [
        {
          key,
          marketId: "BTCUSDT",
          symbol: "BTC",
          quoteAsset: "USDT",
          subExchange: null,
          category: "crypto",
          sizeDecimals: null,
          priceTick: null,
          minOrderValueUsd: null,
          maxLeverage: null,
          isolatedOnly: false,
          iconUrl: null,
          price: 90,
          change24h: null,
          volume24hUsd: 1000,
          fundingHourly: null,
          openInterestUsd: null,
        },
      ],
    }
    clearLiveCatalog(catalog)
    const release = retainMarketHistory(),
      stop = startLiveMarketData([catalog], () => {})
    expect(liveVenueStatus(catalog, Date.now())).toBe("connecting")
    for (let second = 0; second <= 5; second++) {
      vi.setSystemTime(1_000_000 + second * 1000)
      feed.figures(
        new Map([
          [
            "BTCUSDT",
            {
              price: 100 + second,
              change24h: 0.1,
              volume24hUsd: 1000 + second * 100,
              fundingHourly: null,
              openInterestUsd: null,
            },
          ],
        ])
      )
      vi.advanceTimersByTime(20)
    }
    expect(liveFiguresOf(key, Date.now())?.value).toMatchObject({
      price: 105,
      volume24hUsd: 1500,
    })
    expect(marketHistory.window(key, Date.now(), 5)?.traded).toBe(500)
    expect(liveVenueStatus(catalog, Date.now())).toBe("live")
    vi.advanceTimersByTime(31_000)
    expect(liveFiguresOf(key, Date.now())).toBeNull()
    expect(liveVenueStatus(catalog, Date.now())).toBe("stale")
    feed.catchUp()
    vi.advanceTimersByTime(20)
    expect(marketHistory.window(key, Date.now(), 5)).toBeNull()
    expect(liveVenueStatus(catalog, Date.now(), false)).toBe("paused")
    stop()
    release()
    clearLiveCatalog(catalog)
    expect(feed.stops).toHaveBeenCalledTimes(2)
  })
})
