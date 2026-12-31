// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, expect, it, vi } from "vitest"
import type {
  MovingNowOpening,
  MovingNowVenue,
} from "@/lib/api/trade/moving-now"
import type { ProtocolId } from "@/lib/protocols/contracts"

const mocks = vi.hoisted(() => ({
  load: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
  clear: vi.fn(),
}))
vi.mock("@/lib/api/trade/moving-now", () => ({ loadMovingNow: mocks.load }))
vi.mock("@/lib/trade/live-market", () => ({
  clearLiveCatalog: mocks.clear,
  retainMarketHistory: () => () => {},
  startLiveMarketData: mocks.start,
}))
import { useMovingNowLive, useMovingNowVenues } from "./use-moving-now"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})
const list = (protocol: ProtocolId): MovingNowVenue => ({
  protocol,
  protocolLabel: protocol,
  message: null,
  catalog: {
    protocol,
    protocolLabel: protocol,
    network: "mainnet",
    networkLabel: "Mainnet",
    picker: {
      categories: "crypto-only",
      hip3: false,
      funding: true,
      openInterest: false,
    },
    rows: [],
  },
})
const venue = (protocol: ProtocolId) => ({
  protocol,
  protocolLabel: protocol,
  answer: Promise.resolve(list(protocol)),
})

it("asks every exchange again each minute, and lets go of one that stops answering", async () => {
  vi.useFakeTimers()
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false)
  mocks.start.mockReturnValue(mocks.stop)
  const opening: MovingNowOpening = {
    venues: [venue("aster"), venue("phemex")],
  }
  mocks.load.mockImplementation(async (protocol: ProtocolId) => ({
    venues: [venue(protocol)],
  }))
  let current: ReturnType<typeof useMovingNowVenues>
  function Probe() {
    current = useMovingNowVenues(opening)
    useMovingNowLive(current.venues, current.retry)
    return (
      <span>
        {current.venues
          .map((one) => `${one.protocol}:${one.message ?? "ok"}`)
          .join(",")}
      </span>
    )
  }
  const host = document.createElement("div"),
    root = createRoot(host)
  try {
    await act(async () => root.render(<Probe />))
    expect(current!.pending).toBe(2)
    const aster = list("aster")
    await act(async () => current.accept(aster))
    expect(host.textContent).toBe("aster:ok")
    expect(mocks.start).toHaveBeenLastCalledWith(
      [aster.catalog],
      expect.any(Function)
    )

    await act(async () => vi.advanceTimersByTimeAsync(60_000))
    expect(mocks.load.mock.calls.map(([protocol]) => protocol)).toEqual([
      "aster",
      "phemex",
    ])
    expect(host.textContent).toBe("aster:ok,phemex:ok")

    // One exchange goes away: its feed is let go and the other one stays.
    mocks.clear.mockClear()
    const down = new Set<ProtocolId>(["aster"])
    mocks.load.mockImplementation(async (protocol: ProtocolId) => {
      if (down.has(protocol)) throw new Error("down")
      return { venues: [venue(protocol)] }
    })
    await act(async () => vi.advanceTimersByTimeAsync(60_000))
    expect(host.textContent).toBe(
      "aster:The market list could not be refreshed.,phemex:ok"
    )
    expect(mocks.clear.mock.calls.map(([one]) => one.protocol)).toEqual([
      "aster",
    ])

    // A hidden tab asks nothing and lets every feed go.
    mocks.load.mockClear()
    mocks.stop.mockClear()
    hidden.mockReturnValue(true)
    await act(async () => document.dispatchEvent(new Event("visibilitychange")))
    expect(mocks.stop).toHaveBeenCalledOnce()
    await act(async () => vi.advanceTimersByTimeAsync(60_000))
    expect(mocks.load).not.toHaveBeenCalled()
  } finally {
    await act(async () => root.unmount())
  }
})
