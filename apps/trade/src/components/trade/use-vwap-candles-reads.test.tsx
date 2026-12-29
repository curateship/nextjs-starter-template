// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"

import {
  useVwapCandles,
  type VwapLoad,
} from "@/components/trade/use-vwap-candles"
import type { VwapCandles } from "@/lib/trade/vwap"

const waiting: { from: number; answer: () => void; fail: () => void }[] = []
vi.mock("@/lib/api/trade/vwap", () => ({
  readVwapCandles: ({ from }: { from: number }) =>
    new Promise<VwapCandles>((resolve, reject) => {
      const through = Math.floor(Date.now() / 900_000) * 900_000
      waiting.push({
        from,
        answer: () =>
          resolve({
            bars: [],
            barMs: 900_000,
            loadedFrom: from,
            through,
            fine: null,
            stock: false,
            source: "stored",
          }),
        fail: () => reject(new Error("busy")),
      })
    }),
}))

it("draws from the short read, and keeps it whether or not the long one lands", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const reachAt = () => ({ first: 900, all: 100 })
  let load: VwapLoad = { status: "loading" }
  function Chart({ coin }: { coin: string }) {
    load = useVwapCandles(coin, "4h", reachAt)
    return null
  }
  const loadedFrom = () => load.status === "ready" && load.candles.loadedFrom
  const root = createRoot(document.createElement("div"))

  await act(async () => root.render(<Chart coin="AAA" />))
  expect(waiting.map(({ from }) => from)).toEqual([900])
  await act(async () => waiting[0].answer())
  expect(loadedFrom()).toBe(900)
  expect(waiting.map(({ from }) => from)).toEqual([900, 100])
  await act(async () => waiting[1].answer())
  expect(loadedFrom()).toBe(100)
  expect(waiting).toHaveLength(2)

  await act(async () => root.render(<Chart coin="BBB" />))
  expect(load.status).toBe("loading")
  await act(async () => waiting[2].answer())
  await act(async () => waiting[3].fail())
  expect(loadedFrom()).toBe(900)
  expect(waiting).toHaveLength(4)
  await act(async () => root.unmount())
})
