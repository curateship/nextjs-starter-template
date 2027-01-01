import { beforeEach, expect, it, vi } from "vitest"

const ensure = vi.hoisted(() => vi.fn())
const stored = vi.hoisted(() => vi.fn())
const covered = vi.hoisted(() => vi.fn())
const source = vi.hoisted(() => vi.fn())
const recorded = vi.hoisted(() => ({ on: false, kept: undefined as number | undefined }))
vi.mock("@/server/trade/candle-store", () => ({
  ensureCandleCoverage: ensure,
  hasCandleCoverage: covered,
  loadStoredCandles: stored,
}))
vi.mock("@/server/trade/history-source", () => ({ resolveHistorySource: source }))
vi.mock("@/server/protocols/registry", () => ({ getProtocol: () => ({ markets: { recordsOwnBars: recorded.on, barsKept: recorded.kept } }) }))

import { candlesAround, loadJournalTradeCandles } from "@/server/trade/trade-candles"

const OWN = "aster:mainnet:BTCUSDT" as const
const OTHER = "binance:mainnet:BTCUSDT" as const
const HOUR = 3_600_000
const span = { openedAt: Date.now() - 50 * HOUR, closedAt: Date.now() - 48 * HOUR }
const bars = (many: number) => Array.from({ length: many }, (_, openTime) => ({ openTime }))

beforeEach(() => {
  recorded.on = false
  recorded.kept = undefined
  ensure.mockReset().mockResolvedValue(undefined)
  stored.mockReset().mockResolvedValue([])
  covered.mockReset().mockResolvedValue(false)
  source.mockReset().mockResolvedValue(null)
})
const asked = () => [...new Set(ensure.mock.calls.map(([key]) => key))]

it("reads the coin's outside source and leaves its exchange alone", async () => {
  source.mockResolvedValue(OTHER)
  stored.mockImplementation(async (key) => bars(key === OTHER ? 40 : 0))
  expect(await loadJournalTradeCandles(OWN, span)).toMatchObject({ interval: "1m", bars: { length: 40 } })
  expect(asked()).toEqual([OTHER])
})

it("reads the exchange's own candles when the source won't answer, and asks the source once", async () => {
  source.mockResolvedValue(OTHER)
  ensure.mockImplementation(async (key) => {
    if (key === OTHER) throw new Error("403")
  })
  stored.mockImplementation(async (key, interval) => bars(key === OWN && interval === "15m" ? 40 : 0))
  expect(await loadJournalTradeCandles(OWN, span)).toMatchObject({ interval: "15m", bars: { length: 40 } })
  expect(ensure.mock.calls.filter(([key]) => key === OTHER)).toHaveLength(1)
})

it("draws what is kept when the exchange refuses, and passes the refusal on when nothing is", async () => {
  ensure.mockRejectedValue(new Error("EXCHANGE_BUSY:Aster"))
  await expect(loadJournalTradeCandles(OWN, span)).rejects.toThrow("EXCHANGE_BUSY:Aster")
  expect(ensure).toHaveBeenCalledTimes(1)
  stored.mockResolvedValue(bars(40))
  expect((await loadJournalTradeCandles(OWN, span)).bars).toHaveLength(40)
})

it("never asks an exchange that has no candles of its own", async () => {
  recorded.on = true
  stored.mockResolvedValue(bars(40))
  expect((await loadJournalTradeCandles(OWN, span)).bars).toHaveLength(40)
  expect(ensure).not.toHaveBeenCalled()
})

it("draws candles read before without asking, so a used-up limit can't refuse them", async () => {
  covered.mockResolvedValue(true)
  stored.mockResolvedValue(bars(40))
  const askVenue = vi.fn().mockRejectedValue(new Error("no room"))
  expect((await candlesAround(OWN, span, askVenue)).bars).toHaveLength(40)
  expect(askVenue).not.toHaveBeenCalled()
})

it("asks once for an old trade: first for a size its exchange still keeps", async () => {
  recorded.kept = 5_000
  const old = { openedAt: Date.now() - 12 * 24 * HOUR, closedAt: Date.now() - 12 * 24 * HOUR + HOUR }
  stored.mockImplementation(async (_key, interval) => bars(interval === "5m" ? 40 : 0))
  const askVenue = vi.fn(async (read: () => Promise<unknown>) => read())
  expect((await candlesAround(OWN, old, askVenue)).interval).toBe("5m")
  expect(askVenue).toHaveBeenCalledTimes(1)
})
