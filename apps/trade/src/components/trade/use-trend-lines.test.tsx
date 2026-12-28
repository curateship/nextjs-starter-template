// @vitest-environment jsdom

import { act, useEffect } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/api/trade/trend-lines", () => ({
  getTrendLineChangeErrorMessage: () => "not saved",
  getTrendLinesErrorMessage: () => "not loaded",
  keepLine: vi.fn(),
  loadTrendLines: vi.fn(),
  swapTrendLine: vi.fn(),
}))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn() }))

import { useTrendLines } from "@/components/trade/use-trend-lines"
import { keepLine, loadTrendLines } from "@/lib/api/trade/trend-lines"
import type { MarketKey } from "@/lib/protocols/contracts"
import { showErrorToast } from "@/lib/toast/error-toast"
import type { Drawing } from "@/lib/trade/drawings"
import type { ChartTrendLines } from "@/lib/trade/trend-line-chart"

const BTC = "binance:mainnet:BTCUSDT" as MarketKey
const ETH = "binance:mainnet:ETHUSDT" as MarketKey
const linesAt = (through: number) =>
  ({
    through,
    size: 1,
    lines: [],
    record: { count: 0, keptGoing: 0 },
  }) satisfies ChartTrendLines
const saved = { on: true, params: {}, open: false, shutCards: [] }
const line = { pair: "recent", side: "top", key: "top:1:2" } as const

let root: Root
let held: ReturnType<typeof useTrendLines>
const onKept = vi.fn()

function Probe(props: {
  marketKey: MarketKey
  closes: number
  saved?: typeof saved
}) {
  const next = useTrendLines({ interval: "1h", saved, onKept, ...props })
  useEffect(() => {
    held = next
  })
  return null
}

async function show(props: Parameters<typeof Probe>[0]) {
  await act(async () => root.render(<Probe {...props} />))
  await act(async () => vi.advanceTimersByTimeAsync(300))
}

beforeEach(() => {
  vi.useFakeTimers()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  root = createRoot(document.createElement("div"))
})
afterEach(async () => {
  await act(async () => root.unmount())
  vi.useRealTimers()
  vi.resetAllMocks()
})

describe("a chart's trend lines", () => {
  it("asks again on a candle close and keeps the old lines after a failure", async () => {
    vi.mocked(loadTrendLines).mockResolvedValueOnce(linesAt(1))
    await show({ marketKey: BTC, closes: 0 })
    expect(held.lines?.through).toBe(1)

    vi.mocked(loadTrendLines).mockRejectedValue(new Error("down"))
    await show({ marketKey: BTC, closes: 1 })
    await show({ marketKey: BTC, closes: 2 })
    expect(held.lines?.through).toBe(1)
    expect(showErrorToast).toHaveBeenCalledTimes(1)

    vi.mocked(loadTrendLines).mockResolvedValue(linesAt(3))
    await show({ marketKey: BTC, closes: 3 })
    expect(held.lines?.through).toBe(3)
  })

  it("never shows one coin's lines on another", async () => {
    vi.mocked(loadTrendLines).mockResolvedValueOnce(linesAt(1))
    await show({ marketKey: BTC, closes: 0 })
    vi.mocked(loadTrendLines).mockReturnValue(new Promise(() => {}))
    await show({ marketKey: ETH, closes: 0 })
    expect(held.lines).toBeNull()
  })

  it("asks for nothing until the switch is saved as on", async () => {
    await show({ marketKey: BTC, closes: 0, saved: { ...saved, on: false } })
    expect(loadTrendLines).not.toHaveBeenCalled()
  })

  it("hands a kept line over with the lines that make way for it", async () => {
    vi.mocked(loadTrendLines).mockResolvedValue(linesAt(1))
    await show({ marketKey: BTC, closes: 0 })
    const drawing = { id: "mine" } as Drawing
    vi.mocked(keepLine).mockResolvedValue({ lines: linesAt(2), drawing })
    await act(async () => held.keep(line))
    expect(onKept).toHaveBeenCalledWith(BTC, drawing)
    expect(held.lines?.through).toBe(2)

    vi.mocked(keepLine).mockRejectedValue(new Error("full"))
    await act(async () => held.keep(line))
    expect(showErrorToast).toHaveBeenCalledWith("not saved")
    expect(held.lines?.through).toBe(2)
  })
})
