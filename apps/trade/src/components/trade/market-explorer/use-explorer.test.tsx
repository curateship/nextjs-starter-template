// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, expect, it, vi } from "vitest"
import type {
  ExplorerOpening,
  ExplorerVenue,
} from "@/lib/api/trade/market-explorer"
import type { ProtocolId } from "@/lib/protocols/contracts"
import { defaultExplorerPrefs } from "@/lib/trade/market-explorer"

const mocks = vi.hoisted(() => ({
  load: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
  clear: vi.fn(),
  save: vi.fn(),
}))
vi.mock("@/lib/api/trade/market-explorer", () => ({
  loadMarketExplorer: mocks.load,
  saveMarketExplorer: mocks.save,
}))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn() }))
vi.mock("@/lib/trade/live-market", () => ({
  clearLiveCatalog: mocks.clear,
  retainMarketHistory: () => () => {},
  startLiveMarketData: mocks.start,
}))
import {
  useExplorerLive,
  useExplorerPrefs,
  useExplorerVenues,
} from "./use-explorer"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})
it("releases deselected feeds, excludes them from refreshes and fetches newly enabled venues", async () => {
  vi.useFakeTimers()
  vi.spyOn(document, "hidden", "get").mockReturnValue(false)
  mocks.start.mockReturnValue(mocks.stop)
  const aster: ExplorerVenue = {
    protocol: "aster",
    protocolLabel: "Aster",
    hidden: 0,
    orders: true,
    message: null,
    catalog: {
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
      rows: [],
    },
  }
  const opening: ExplorerOpening = {
    prefs: defaultExplorerPrefs(),
    minimumVolume: 0,
    availableVenues: [
      { protocol: "aster", protocolLabel: "Aster" },
      { protocol: "phemex", protocolLabel: "Phemex" },
    ],
    venues: [
      {
        protocol: "aster",
        protocolLabel: "Aster",
        answer: Promise.resolve(aster),
      },
    ],
  }
  mocks.load.mockImplementation(async (protocol: ProtocolId) => ({
    ...opening,
    venues: [
      {
        protocol,
        answer: Promise.resolve({
          ...aster,
          protocol,
          catalog: { ...aster.catalog!, protocol },
        }),
      },
    ],
  }))
  let current: ReturnType<typeof useExplorerVenues>
  function Probe({ selected }: { selected: ProtocolId[] }) {
    current = useExplorerVenues(opening, selected)
    useExplorerLive(current.venues, current.retry)
    return (
      <span>{current.venues.map((venue) => venue.protocol).join(",")}</span>
    )
  }
  const host = document.createElement("div"),
    root = createRoot(host)
  try {
    await act(async () => root.render(<Probe selected={["aster"]} />))
    await act(async () => current.accept(aster))
    expect(host.textContent).toBe("aster")
    await act(async () => root.render(<Probe selected={[]} />))
    expect(host.textContent).toBe("")
    expect(mocks.stop).toHaveBeenCalled()
    expect(mocks.clear).toHaveBeenCalledWith(aster.catalog)
    mocks.load.mockClear()
    await act(async () => vi.advanceTimersByTime(60_000))
    expect(mocks.load).not.toHaveBeenCalled()
    await act(async () => root.render(<Probe selected={["phemex"]} />))
    expect(mocks.load).toHaveBeenCalledExactlyOnceWith("phemex")
    expect(host.textContent).toBe("phemex")
    mocks.load.mockClear()
    await act(async () => vi.advanceTimersByTime(60_000))
    expect(mocks.load).toHaveBeenCalledExactlyOnceWith("phemex")
  } finally {
    await act(async () => root.unmount())
  }
})

it("filters by the search box without ever saving it, and ignores a search saved before", async () => {
  vi.useFakeTimers()
  mocks.save.mockResolvedValue(undefined)
  const start = defaultExplorerPrefs()
  const old = {
    ...start,
    current: { ...start.current, search: "OLD" },
    views: [
      { id: "mine", name: "Mine", view: { ...start.current, search: "OLD" } },
    ],
  }
  let page: ReturnType<typeof useExplorerPrefs>
  function Probe() {
    page = useExplorerPrefs(old)
    return <span>{page.prefs.current.search}</span>
  }
  const host = document.createElement("div"),
    root = createRoot(host)
  try {
    await act(async () => root.render(<Probe />))
    expect(host.textContent).toBe("")
    expect(page!.prefs.views[0].view.search).toBe("")

    await act(async () => page.setSearch("BTC"))
    await act(async () => vi.advanceTimersByTime(1000))
    expect(host.textContent).toBe("BTC")
    expect(mocks.save).not.toHaveBeenCalled()

    // Another change saves without the search, and leaves it in the box.
    const change = () =>
      page.change({
        ...page.prefs,
        current: { ...page.prefs.current, minimumVolume: 1e6 },
      })
    await act(async () => change())
    await act(async () => vi.advanceTimersByTimeAsync(1000))
    expect(host.textContent).toBe("BTC")
    const sent = mocks.save.mock.calls[0][0]
    expect(sent.current).toMatchObject({ search: "", minimumVolume: 1e6 })
    expect(sent.views[0].view.search).toBe("")

    // So does a save that fails.
    mocks.save.mockRejectedValueOnce(new Error("offline"))
    await act(async () => change())
    await act(async () => vi.advanceTimersByTimeAsync(1000))
    expect(host.textContent).toBe("BTC")

    // Switching to a saved view starts with an empty box.
    await act(async () =>
      page.change({
        ...page.prefs,
        activeView: "mine",
        current: page.prefs.views[0].view,
      })
    )
    expect(host.textContent).toBe("")
  } finally {
    await act(async () => root.unmount())
  }
})
