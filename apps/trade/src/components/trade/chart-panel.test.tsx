// @vitest-environment jsdom

import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  ChartPanel,
  IntervalPicker,
  type OlderBarsStatus,
} from "@/components/trade/chart-panel"
import type { ChartSurface } from "@/components/trade/price-chart"
import { TooltipProvider } from "@/components/ui/tooltip"
import { loadCandles, loadOlderCandlesFor } from "@/lib/api/trade/candles"
import { bracketsWithStopAt } from "@/lib/trade/bracket-shortcuts"
import type { ChartInterval } from "@/lib/trade/chart-interval"
import { DEFAULT_CHART_OPTIONS } from "@/lib/trade/chart-options"
import {
  DEFAULT_TRADING_RULES,
  type TradingRule,
} from "@/lib/trade/trading-rules"
import { CHART_INTERVAL_FAVORITES_STORAGE_KEY } from "@/lib/trade/chart-interval"
import type { ChartColors } from "@/lib/trade/chart-theme"
import { DEFAULT_QUICK_ORDER } from "@/lib/trade/quick-order"
import type { LiveTrade } from "@/lib/trade/live-trades"
import type { SmartLadder } from "@/lib/trade/smart-plan"
import type { Trading } from "@/components/trade/use-trading"
import type { TradeOrder } from "@/lib/trade/paper"
import { readWatchPlan } from "@/lib/trade/watch-order"

vi.mock("@/lib/api/trade/candles", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/api/trade/candles")>()
  return { ...actual, loadCandles: vi.fn(), loadOlderCandlesFor: vi.fn() }
})

vi.mock("@/lib/trade/live-market", () => ({
  liveMarkOf: vi.fn(() => null),
  useLiveFigures: vi.fn(() => null),
  watchLiveCandle: vi.fn(() => () => {}),
  useLiveCatchUp: vi.fn(),
}))

// The isomorphic cookie read inside this shell hook throws under the test
// runner, which has neither a server request nor a real browser cookie jar.
// Mocked here rather than guarded in the hook, because the hook is a shell
// file and an edited shell file forks on every future merge.
vi.mock("@/lib/layout/wide-screen", () => ({
  useWideScreen: () => true,
}))

const paint = vi.hoisted(() => ({
  tool: null as "level" | "trendline" | null,
  setTool: vi.fn(),
  create: vi.fn(),
}))

vi.mock("@/components/trade/paint/use-drawings", () => ({
  useChartDrawings: () => ({
    drawings: [],
    tool: paint.tool,
    selectedId: null,
    setTool: paint.setTool,
    setSelectedId: vi.fn(),
    create: paint.create,
    move: vi.fn(),
    remove: vi.fn(),
    clearAll: vi.fn(),
  }),
}))

vi.mock("@/components/trade/use-chart-view", () => ({
  useRememberedChartView: () => ({
    readView: () => null,
    onViewChange: vi.fn(),
  }),
}))

vi.mock("@/components/trade/price-chart", async () => {
  const surface: ChartSurface = {
    width: 800,
    height: 500,
    axisWidth: 60,
    xOf: () => 0,
    xOfContainingBar: () => 0,
    timeAt: () => 0,
    barAt: () => 0,
    yOf: () => 100,
    priceAt: () => 90,
  }
  const colors: ChartColors = {
    text: "#777",
    grid: "#ddd",
    border: "#ddd",
    primary: "#00f",
    up: "#0a0",
    down: "#a00",
    warning: "#aa0",
    alert: "#70c",
    neutral: "#777",
    badgeText: "#fff",
    foreground: "theme-foreground",
    upSoft: "#afa",
    downSoft: "#faa",
  }
  return {
    PriceChart: ({
      overlay,
    }: {
      overlay?: (surface: ChartSurface, colors: ChartColors) => React.ReactNode
    }) => <div data-testid="price-chart">{overlay?.(surface, colors)}</div>,
  }
})

vi.mock("@/components/trade/chart-engine", () => ({
  prefetchChartEngine: vi.fn(),
}))

vi.mock("@/components/trade/trade-lines-layer", async () => {
  const React = await import("react")
  return {
    TradeLinesLayer: ({
      surface,
      onSurface,
      positions = [],
      orders = [],
      entryBadge,
    }: {
      surface: unknown
      onSurface?: (surface: unknown) => void
      positions?: Array<{ id: string }>
      orders?: TradeOrder[]
      entryBadge?: (position: { id: string }) => {
        onRemove: (() => void) | null
      } | null
    }) => {
      React.useLayoutEffect(() => onSurface?.(surface), [surface, onSurface])
      return (
        <>
          {orders.map((order) => (
            <span key={order.id} data-testid="drawn-order">
              {order.id}
            </span>
          ))}
          {positions.map((position) => {
            const badge = entryBadge?.(position)
            return badge?.onRemove ? (
              <button
                key={position.id}
                type="button"
                aria-label={`Remove ladder for ${position.id}`}
                onClick={badge.onRemove}
              />
            ) : null
          })}
        </>
      )
    },
  }
})

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
  window.localStorage.clear()
  paint.tool = null
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  document.querySelectorAll("[data-rules-slot]").forEach((slot) => slot.remove())
  vi.useRealTimers()
  vi.clearAllMocks()
})

function Picker() {
  const [interval, setInterval] = React.useState<ChartInterval>("4h")
  return (
    <TooltipProvider>
      <IntervalPicker value={interval} onChange={setInterval} />
    </TooltipProvider>
  )
}

describe("the chart interval picker", () => {
  it("keeps the timeframe dropdown at the far right when the interval changes", async () => {
    await act(async () => root.render(<Picker />))

    const trigger = host.querySelector<HTMLElement>(
      'button[aria-label="Candle interval"]'
    )
    expect(trigger?.getAttribute("aria-haspopup")).toBe("menu")
    expect(trigger).toBe(trigger?.parentElement?.lastElementChild)
    expect(
      host.querySelector('[role="tab"][aria-selected="true"]')?.textContent
    ).toContain("4h")

    await act(async () => {
      trigger?.dispatchEvent(
        new MouseEvent("pointerdown", { bubbles: true, button: 0 })
      )
    })
    const options = Array.from(
      document.body.querySelectorAll<HTMLElement>("[role=menuitemcheckbox]")
    )
    expect(options.map((option) => option.textContent?.trim())).toEqual([
      "1m",
      "5m",
      "15m",
      "1h",
      "4h",
      "1d",
      "1w",
      "1M",
    ])

    await act(async () => options.at(-1)?.click())
    expect(
      host.querySelector('[role="tab"][aria-selected="true"]')?.textContent
    ).toContain("1M")
    expect(trigger).toBe(trigger?.parentElement?.lastElementChild)
  })

  it("keeps favorite intervals as header shortcuts", async () => {
    await act(async () => root.render(<Picker />))

    const trigger = host.querySelector<HTMLElement>(
      'button[aria-label="Candle interval"]'
    )
    await act(async () => {
      trigger?.dispatchEvent(
        new MouseEvent("pointerdown", { bubbles: true, button: 0 })
      )
    })

    const addOneMinute = document.body.querySelector<HTMLElement>(
      '[aria-label="Add 1m to favorite timeframes"]'
    )
    await act(async () => addOneMinute?.click())

    expect(
      window.localStorage.getItem(CHART_INTERVAL_FAVORITES_STORAGE_KEY)
    ).toBe('["1m"]')
    expect(
      document.body.querySelector(
        '[aria-label="Remove 1m from favorite timeframes"]'
      )
    ).not.toBeNull()
    await act(async () => {
      document.activeElement?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
      )
    })

    const shortcut = host.querySelector<HTMLElement>(
      '[role="tab"][aria-label="Show 1m candles"]'
    )
    expect(
      host.querySelector('[role="tablist"][aria-label="Candle intervals"]')
    ).not.toBeNull()
    expect(shortcut).not.toBeNull()
    expect(
      host.querySelector('button[aria-label="Candle interval"]')
    ).not.toBeNull()
    await act(async () => {
      shortcut?.dispatchEvent(
        new MouseEvent("mousedown", { bubbles: true, button: 0 })
      )
    })
    expect(
      host
        .querySelector('[role="tab"][aria-label="Show 1m candles"]')
        ?.getAttribute("aria-selected")
    ).toBe("true")

    await act(async () => root.render(null))
    await act(async () => root.render(<Picker />))
    expect(
      host.querySelector('[role="tab"][aria-label="Show 1m candles"]')
    ).not.toBeNull()
  })
})

const trading = {
  busy: false,
  wallet: null,
  positions: [],
  orders: [],
  watchOrders: [],
  placing: [],
  ladders: [],
  grids: [],
  liveWalletIds: new Set<string>(),
  trades: [],
  fills: [],
  smartOrders: [],
  walletNames: new Map(),
} as unknown as Trading

function chart(key: string) {
  return (
    <React.StrictMode>
      <ChartPanel
        selectedKey={key}
        interval="15m"
        initialChartView={null}
        initialNarrowChartView={null}
        initialChart={null}
        initialDrawings={{ marketKey: null, rows: [], error: null }}
        initialQuickOrder={DEFAULT_QUICK_ORDER}
        options={DEFAULT_CHART_OPTIONS}
        tradingRules={DEFAULT_TRADING_RULES}
        indicators={{}}
        market={null}
        trading={trading}
        free={0}
        equity={0}
        shownTrade={null}

        addTo={null}

        onAddOpened={() => {}}
      />
    </React.StrictMode>
  )
}

describe("the chart candle request", () => {
  it("waits for BNB older history before showing the empty sentence", async () => {
    vi.useFakeTimers()
    vi.mocked(loadCandles).mockResolvedValue({ candles: [] })
    let finish!: (
      answer: Awaited<ReturnType<typeof loadOlderCandlesFor>>
    ) => void
    vi.mocked(loadOlderCandlesFor).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve
      })
    )
    await act(async () =>
      root.render(
        chart("bnb:mainnet:0x1111111111111111111111111111111111111111")
      )
    )
    await act(async () => vi.advanceTimersByTimeAsync(1000))
    expect(loadOlderCandlesFor).toHaveBeenCalledOnce()
    expect(host.textContent).not.toContain("No candles here yet")
    await act(async () => finish({ candles: [], source: null, partial: false }))
    expect(host.textContent).toContain("No candles here yet")
  })

  it("draws the opening candles and asks only for the store's older rows", async () => {
    vi.useFakeTimers()
    vi.mocked(loadCandles).mockReturnValue(new Promise(() => {}))
    vi.mocked(loadOlderCandlesFor).mockReturnValue(new Promise(() => {}))
    const key = "hyperliquid:mainnet:BTC"

    await act(async () =>
      root.render(
        <ChartPanel
          selectedKey={key}
          interval="4h"
          initialChartView={null}
          initialNarrowChartView={null}
          initialChart={{
            key: `${key}@4h`,
            interval: "4h",
            candles: [
              {
                openTime: 0,
                open: 100,
                high: 110,
                low: 90,
                close: 105,
                volume: 10,
              },
            ],
            error: null,
            pending: false,
          }}
          initialDrawings={{ marketKey: key, rows: [], error: null }}
          initialQuickOrder={DEFAULT_QUICK_ORDER}
          options={DEFAULT_CHART_OPTIONS}
          tradingRules={DEFAULT_TRADING_RULES}
          indicators={{}}
          market={null}
          trading={trading}
          free={0}
          equity={0}
          shownTrade={null}
          addTo={null}
          onAddOpened={() => {}}
          cornerControl={<button aria-label="Chart corner control" />}
        />
      )
    )

    expect(host.querySelector('[data-testid="price-chart"]')).not.toBeNull()
    const cornerControl = host.querySelector<HTMLButtonElement>(
      'button[aria-label="Chart corner control"]'
    )
    expect(cornerControl?.parentElement?.style.right).toBe("72px")
    expect(cornerControl?.parentElement?.className).toContain("bottom-3")
    expect(loadCandles).not.toHaveBeenCalled()
    await act(async () => vi.advanceTimersByTime(0))
    // The venue's slice came with the page. The one request that leaves is
    // the store read behind it.
    expect(loadCandles).not.toHaveBeenCalled()
    expect(loadOlderCandlesFor).toHaveBeenCalledOnce()
    expect(loadOlderCandlesFor).toHaveBeenCalledWith(key, "4h")
  })

  it("waits for the streamed opening slice instead of asking twice", async () => {
    vi.useFakeTimers()
    vi.mocked(loadCandles).mockReturnValue(new Promise(() => {}))
    vi.mocked(loadOlderCandlesFor).mockReturnValue(new Promise(() => {}))
    const key = "hyperliquid:mainnet:BTC"
    const bar = {
      openTime: 0,
      open: 100,
      high: 110,
      low: 90,
      close: 105,
      volume: 10,
    }
    const at = (pending: boolean, candles: (typeof bar)[]) => (
      <ChartPanel
        selectedKey={key}
        interval="4h"
        initialChartView={null}
        initialNarrowChartView={null}
        initialChart={{
          key: `${key}@4h`,
          interval: "4h",
          candles,
          error: null,
          pending,
        }}
        initialDrawings={{ marketKey: key, rows: [], error: null }}
        initialQuickOrder={DEFAULT_QUICK_ORDER}
        options={DEFAULT_CHART_OPTIONS}
        tradingRules={DEFAULT_TRADING_RULES}
        indicators={{}}
        market={null}
        trading={trading}
        free={0}
        equity={0}
        shownTrade={null}
        addTo={null}
        onAddOpened={() => {}}
      />
    )

    // The opening answer's exchange half has not landed: the slice named by
    // the marker is on its way, so nothing is fetched and nothing is drawn.
    await act(async () => root.render(at(true, [])))
    await act(async () => vi.advanceTimersByTime(1_000))
    expect(loadCandles).not.toHaveBeenCalled()
    expect(host.querySelector('[data-testid="price-chart"]')).toBeNull()

    // The slice lands as a prop change. The bars it carries are drawn, and
    // the only request that leaves is the store read behind them.
    await act(async () => root.render(at(false, [bar])))
    await act(async () => vi.advanceTimersByTime(0))
    expect(host.querySelector('[data-testid="price-chart"]')).not.toBeNull()
    expect(loadCandles).not.toHaveBeenCalled()
    expect(loadOlderCandlesFor).toHaveBeenCalledOnce()
    expect(loadOlderCandlesFor).toHaveBeenCalledWith(key, "4h")
  })

  it("stitches the store's rows behind the venue's and says where they came from", async () => {
    vi.useFakeTimers()
    const bar = (openTime: number) => ({
      openTime,
      open: 1,
      high: 1,
      low: 1,
      close: 1,
      volume: 1,
    })
    vi.mocked(loadCandles).mockResolvedValue({ candles: [bar(30), bar(40)] })
    vi.mocked(loadOlderCandlesFor).mockResolvedValue({
      candles: [bar(0), bar(10), bar(20), bar(30)],
      source: {
        key: "dukascopy:mainnet:tslaususd",
        label: "Dukascopy",
        volumeNote: "Dukascopy volume",
        borrowedNote: null,
      },
      partial: false,
    })
    const reports: OlderBarsStatus[] = []

    await act(async () =>
      root.render(
        <ChartPanel
          selectedKey="lighter:mainnet:BTC"
          interval="4h"
          initialChartView={null}
          initialNarrowChartView={null}
          initialChart={null}
          initialDrawings={{ marketKey: null, rows: [], error: null }}
          initialQuickOrder={DEFAULT_QUICK_ORDER}
          options={DEFAULT_CHART_OPTIONS}
          tradingRules={DEFAULT_TRADING_RULES}
          indicators={{}}
          market={null}
          trading={trading}
          free={0}
          equity={0}
          shownTrade={null}
          addTo={null}
          onAddOpened={() => {}}
          onOlderBars={(status) => reports.push(status)}
        />
      )
    )
    await act(async () => vi.advanceTimersByTime(0))
    await act(async () => {
      await Promise.resolve()
    })

    // One venue request, one store request, in that order.
    expect(loadCandles).toHaveBeenCalledOnce()
    expect(loadOlderCandlesFor).toHaveBeenCalledOnce()
    expect(host.querySelector('[data-slot="chart-ready"]')).not.toBeNull()
    expect(reports).toHaveLength(1)
    expect(reports[0]).toMatchObject({
      key: "lighter:mainnet:BTC@4h",
      source: "Dukascopy",
      failed: false,
    })
    // The volume pane says whose volume the older bars carry.
    expect(host.textContent).toContain("Dukascopy volume")
  })

  it("keeps the venue's bars on screen when the store cannot be filled", async () => {
    vi.useFakeTimers()
    const bar = { openTime: 30, open: 1, high: 1, low: 1, close: 1, volume: 1 }
    vi.mocked(loadCandles).mockResolvedValue({ candles: [bar] })
    vi.mocked(loadOlderCandlesFor).mockRejectedValue(
      new Error("Binance is down")
    )
    const reports: OlderBarsStatus[] = []

    await act(async () =>
      root.render(
        <ChartPanel
          selectedKey="lighter:mainnet:ETH"
          interval="4h"
          initialChartView={null}
          initialNarrowChartView={null}
          initialChart={null}
          initialDrawings={{ marketKey: null, rows: [], error: null }}
          initialQuickOrder={DEFAULT_QUICK_ORDER}
          options={DEFAULT_CHART_OPTIONS}
          tradingRules={DEFAULT_TRADING_RULES}
          indicators={{}}
          market={null}
          trading={trading}
          free={0}
          equity={0}
          shownTrade={null}
          addTo={null}
          onAddOpened={() => {}}
          onOlderBars={(status) => reports.push(status)}
        />
      )
    )
    await act(async () => vi.advanceTimersByTime(0))
    await act(async () => {
      await Promise.resolve()
    })

    // No error card over bars that are perfectly good: the header line says
    // the older bars could not be loaded, and the chart stays drawn.
    expect(host.querySelector('[data-slot="chart-ready"]')).not.toBeNull()
    expect(host.textContent).not.toContain("could not load")
    expect(reports).toHaveLength(1)
    expect(reports[0]).toMatchObject({ source: null, failed: true })
  })

  it("asks at once on a cold load and settles rapid later choices", async () => {
    vi.useFakeTimers()
    vi.mocked(loadCandles).mockReturnValue(new Promise(() => {}))

    await act(async () => root.render(chart("hyperliquid:BTC")))
    expect(loadCandles).not.toHaveBeenCalled()

    await act(async () => vi.advanceTimersByTime(0))
    expect(loadCandles).toHaveBeenCalledTimes(1)
    expect(loadCandles).toHaveBeenLastCalledWith("hyperliquid:BTC", "15m")

    for (const market of ["ETH", "SOL", "DOGE", "XRP", "SUI", "AVAX"]) {
      await act(async () => root.render(chart(`hyperliquid:${market}`)))
    }

    await act(async () => vi.advanceTimersByTime(249))
    expect(loadCandles).toHaveBeenCalledTimes(1)

    await act(async () => vi.advanceTimersByTime(1))
    expect(loadCandles).toHaveBeenCalledTimes(2)
    expect(loadCandles).toHaveBeenLastCalledWith("hyperliquid:AVAX", "15m")
  })
})

describe("the chart paint tools", () => {
  it("offers and creates an alert when no wallet is selected", async () => {
    vi.useFakeTimers()
    vi.mocked(loadCandles).mockResolvedValue({
      candles: [
        { openTime: 0, open: 100, high: 101, low: 89, close: 90, volume: 1 },
      ],
    })
    const createAlert = vi.fn()
    const marketKey = "hyperliquid:mainnet:BTC"
    await act(async () =>
      root.render(
        <ChartPanel
          selectedKey={marketKey}
          interval="15m"
          initialChartView={null}
          initialNarrowChartView={null}
          initialChart={null}
          initialDrawings={{ marketKey: null, rows: [], error: null }}
          initialQuickOrder={DEFAULT_QUICK_ORDER}
          priceAlerts={[]}
          onCreatePriceAlert={createAlert}
          options={DEFAULT_CHART_OPTIONS}
          tradingRules={DEFAULT_TRADING_RULES}
          indicators={{}}
          market={{ key: marketKey, price: 105 } as never}
          trading={trading}
          free={0}
          equity={0}
          shownTrade={null}
          addTo={null}
          onAddOpened={() => {}}
        />
      )
    )
    await act(async () => vi.advanceTimersByTimeAsync(0))

    const plot = host.firstElementChild
    await act(async () => {
      plot?.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX: 40,
          clientY: 100,
        })
      )
    })
    const items = Array.from(host.querySelectorAll<HTMLButtonElement>("button"))
    // 90 against a mark of 105: the row names the gap, not the price.
    expect(items.map((item) => item.textContent)).toContain(
      "Alert 14.3% below"
    )
    expect(items.map((item) => item.textContent)).not.toContain("Buy limit")

    await act(async () =>
      items
        .find((item) => item.textContent === "Alert 14.3% below")
        ?.click()
    )
    expect(createAlert).toHaveBeenCalledWith({
      marketKey,
      price: 90,
      currentPrice: 105,
    })
  })

  it("puts the held tool down on right-click without opening a menu", async () => {
    vi.useFakeTimers()
    vi.mocked(loadCandles).mockResolvedValue({
      candles: [
        { openTime: 0, open: 100, high: 101, low: 89, close: 90, volume: 1 },
      ],
    })
    paint.tool = "level"
    const oneTrading = {
      ...trading,
      wallet: { id: "wallet-1" },
    } as unknown as Trading

    await act(async () =>
      root.render(
        <ChartPanel
          selectedKey="hyperliquid:BTC"
          interval="15m"
          initialChartView={null}
          initialNarrowChartView={null}
          initialChart={null}
          initialDrawings={{ marketKey: null, rows: [], error: null }}
          initialQuickOrder={DEFAULT_QUICK_ORDER}
          options={DEFAULT_CHART_OPTIONS}
          tradingRules={DEFAULT_TRADING_RULES}
          indicators={{}}
          market={{ key: "hyperliquid:BTC" } as never}
          trading={oneTrading}
          free={1000}
          equity={1000}
          shownTrade={null}
          addTo={null}
          onAddOpened={() => {}}
        />
      )
    )
    await act(async () => vi.advanceTimersByTimeAsync(0))

    const sheet = host.querySelector<SVGRectElement>(
      "[data-chart-paint] > rect"
    )
    if (!sheet) throw new Error("The active paint sheet was not drawn")
    Object.assign(sheet, {
      hasPointerCapture: () => false,
      releasePointerCapture: vi.fn(),
      setPointerCapture: vi.fn(),
    })
    await act(async () => {
      sheet.dispatchEvent(
        new MouseEvent("pointerdown", {
          bubbles: true,
          button: 2,
          clientX: 40,
          clientY: 100,
        })
      )
      sheet.dispatchEvent(
        new MouseEvent("pointerup", {
          bubbles: true,
          button: 2,
          clientX: 40,
          clientY: 100,
        })
      )
    })
    const contextMenu = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      clientX: 40,
      clientY: 100,
    })
    await act(async () => {
      sheet.dispatchEvent(contextMenu)
    })

    expect(paint.create).not.toHaveBeenCalled()
    expect(paint.setTool).toHaveBeenCalledWith(null)
    expect(contextMenu.defaultPrevented).toBe(true)
    expect(host.querySelector('[role="menu"]')).toBeNull()
  })
})

describe("the chart stop-loss shortcut", () => {
  it("places the clicked stop without changing the existing target", () => {
    const position = {
      id: "position-1",
      walletId: "wallet-1",
      marketKey: "hyperliquid:BTC",
      szi: 1,
      entryPx: 100,
      leverage: 2,
      maxLeverage: 50,
      targets: [{ px: 120, sz: 0.4, orderId: null }],
      tpPx: 120,
      tpSz: 0.4,
      slPx: null,
      feesPaid: 0,
      updatedAt: 0,
    }

    expect(bracketsWithStopAt(position, 90)).toEqual({
      targets: [{ px: 120, sz: 0.4 }],
      slPx: 90,
    })
  })

  it("draws from local state before the background save finishes", async () => {
    vi.useFakeTimers()
    vi.mocked(loadCandles).mockResolvedValue({
      candles: [
        { openTime: 0, open: 100, high: 101, low: 89, close: 90, volume: 1 },
      ],
    })
    const dragBrackets = vi.fn(() => new Promise<void>(() => {}))
    const setBrackets = vi.fn(() => new Promise<boolean>(() => {}))
    const position = {
      id: "position-1",
      walletId: "wallet-1",
      marketKey: "hyperliquid:BTC",
      szi: 1,
      entryPx: 100,
      leverage: 2,
      maxLeverage: 50,
      targets: [],
      tpPx: null,
      slPx: null,
      feesPaid: 0,
      updatedAt: 0,
    }
    const oneTrading = {
      ...trading,
      wallet: { id: "wallet-1" },
      positions: [position],
      walletNames: new Map([["wallet-1", "Practice"]]),
      dragBrackets,
      setBrackets,
    } as unknown as Trading

    await act(async () =>
      root.render(
        <ChartPanel
          selectedKey="hyperliquid:BTC"
          interval="15m"
          initialChartView={null}
          initialNarrowChartView={null}
          initialChart={null}
          initialDrawings={{ marketKey: null, rows: [], error: null }}
          initialQuickOrder={DEFAULT_QUICK_ORDER}
          options={DEFAULT_CHART_OPTIONS}
          tradingRules={DEFAULT_TRADING_RULES}
          indicators={{}}
          market={{ key: "hyperliquid:BTC" } as never}
          trading={oneTrading}
          free={1000}
          equity={1000}
          shownTrade={null}

          addTo={null}

          onAddOpened={() => {}}
        />
      )
    )
    await act(async () => vi.advanceTimersByTimeAsync(0))

    expect(host.querySelector('[data-testid="price-chart"]')).not.toBeNull()
    const plot = host.firstElementChild
    expect(plot).not.toBeNull()
    await act(async () => {
      plot?.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX: 40,
          clientY: 100,
        })
      )
    })
    const stop = Array.from(host.querySelectorAll("button")).find(
      (button) => button.textContent?.startsWith("Stop loss") ?? false
    )
    expect(stop).toBeDefined()
    await act(async () => stop?.click())

    expect(dragBrackets).toHaveBeenCalledWith(position, {
      targets: [],
      slPx: 90,
    })
    expect(setBrackets).not.toHaveBeenCalled()
    expect(host.textContent).not.toContain("Stop loss")
  })

  it("keeps the stop row away from a price the market is already under", async () => {
    vi.useFakeTimers()
    vi.mocked(loadCandles).mockResolvedValue({
      candles: [
        { openTime: 0, open: 100, high: 101, low: 89, close: 90, volume: 1 },
      ],
    })
    // A breakout buy waiting at $120 with the market at $85. A stop at $90 is
    // below what the order pays but above the price, so it would get out the
    // moment the order filled and the chart would not draw it.
    const watched = {
      id: "watch-1",
      walletId: "wallet-1",
      marketKey: "hyperliquid:BTC",
      side: "buy" as const,
      px: 120,
      sz: 2,
      leverage: 1,
      maxLeverage: 50,
      reduceOnly: false,
      tpPx: null,
      slPx: null,
      createdAt: 1,
      updatedAt: 1,
      watched: true as const,
    }
    const oneTrading = {
      ...trading,
      wallet: { id: "wallet-1" },
      positions: [],
      watchOrders: [watched],
      walletNames: new Map([["wallet-1", "Practice"]]),
      editOrder: vi.fn(async () => true),
    } as unknown as Trading

    await act(async () =>
      root.render(
        <ChartPanel
          selectedKey="hyperliquid:BTC"
          interval="15m"
          initialChartView={null}
          initialNarrowChartView={null}
          initialChart={null}
          initialDrawings={{ marketKey: null, rows: [], error: null }}
          initialQuickOrder={DEFAULT_QUICK_ORDER}
          options={DEFAULT_CHART_OPTIONS}
          tradingRules={DEFAULT_TRADING_RULES}
          indicators={{}}
          market={{ key: "hyperliquid:BTC", price: 85 } as never}
          trading={oneTrading}
          free={1000}
          equity={1000}
          shownTrade={null}
          addTo={null}
          onAddOpened={() => {}}
        />
      )
    )
    await act(async () => vi.advanceTimersByTimeAsync(0))

    const plot = host.firstElementChild
    await act(async () => {
      plot?.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX: 40,
          clientY: 100,
        })
      )
    })

    expect(host.textContent).not.toContain("Stop loss")
  })

  it("puts one stop on every waiting order the clicked price suits", async () => {
    vi.useFakeTimers()
    vi.mocked(loadCandles).mockResolvedValue({
      candles: [
        { openTime: 0, open: 100, high: 101, low: 89, close: 90, volume: 1 },
      ],
    })
    const editOrder = vi.fn(
      async (_walletId: string, _orderId: string, _changes: unknown) => true
    )
    const watched = (id: string, px: number) => ({
      id,
      walletId: "wallet-1",
      marketKey: "hyperliquid:BTC",
      side: "buy" as const,
      px,
      sz: 2,
      leverage: 1,
      maxLeverage: 50,
      reduceOnly: false,
      tpPx: null,
      slPx: null,
      createdAt: 1,
      updatedAt: 1,
      watched: true as const,
    })
    const oneTrading = {
      ...trading,
      wallet: { id: "wallet-1" },
      positions: [],
      watchOrders: [watched("watch-1", 100), watched("watch-2", 99)],
      walletNames: new Map([["wallet-1", "Practice"]]),
      editOrder,
    } as unknown as Trading

    await act(async () =>
      root.render(
        <ChartPanel
          selectedKey="hyperliquid:BTC"
          interval="15m"
          initialChartView={null}
          initialNarrowChartView={null}
          initialChart={null}
          initialDrawings={{ marketKey: null, rows: [], error: null }}
          initialQuickOrder={DEFAULT_QUICK_ORDER}
          options={DEFAULT_CHART_OPTIONS}
          tradingRules={DEFAULT_TRADING_RULES}
          indicators={{}}
          market={{ key: "hyperliquid:BTC" } as never}
          trading={oneTrading}
          free={1000}
          equity={1000}
          shownTrade={null}
          addTo={null}
          onAddOpened={() => {}}
        />
      )
    )
    await act(async () => vi.advanceTimersByTimeAsync(0))

    const plot = host.firstElementChild
    await act(async () => {
      plot?.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX: 40,
          clientY: 100,
        })
      )
    })
    const stop = Array.from(host.querySelectorAll("button")).find(
      (button) => button.textContent?.startsWith("Stop loss") ?? false
    )
    expect(stop).toBeDefined()
    await act(async () => stop?.click())

    expect(editOrder.mock.calls.map((call) => call[1])).toEqual([
      "watch-1",
      "watch-2",
    ])
    expect(editOrder.mock.calls[0][2]).toEqual({
      sz: 2,
      leverage: 1,
      tpPx: null,
      slPx: 90,
    })
  })

  it("puts one exit on every waiting order the clicked price suits", async () => {
    vi.useFakeTimers()
    vi.mocked(loadCandles).mockResolvedValue({
      candles: [
        { openTime: 0, open: 100, high: 101, low: 89, close: 90, volume: 1 },
      ],
    })
    const editOrder = vi.fn(
      async (_walletId: string, _orderId: string, _changes: unknown) => true
    )
    // Both buy below the clicked price, so $90 is where they take a profit.
    const watched = (id: string, px: number) => ({
      id,
      walletId: "wallet-1",
      marketKey: "hyperliquid:BTC",
      side: "buy" as const,
      px,
      sz: 2,
      leverage: 1,
      maxLeverage: 50,
      reduceOnly: false,
      tpPx: null,
      slPx: 70,
      createdAt: 1,
      updatedAt: 1,
      watched: true as const,
    })
    const oneTrading = {
      ...trading,
      wallet: { id: "wallet-1" },
      positions: [],
      watchOrders: [watched("watch-1", 80), watched("watch-2", 79)],
      walletNames: new Map([["wallet-1", "Practice"]]),
      editOrder,
    } as unknown as Trading

    await act(async () =>
      root.render(
        <ChartPanel
          selectedKey="hyperliquid:BTC"
          interval="15m"
          initialChartView={null}
          initialNarrowChartView={null}
          initialChart={null}
          initialDrawings={{ marketKey: null, rows: [], error: null }}
          initialQuickOrder={DEFAULT_QUICK_ORDER}
          options={DEFAULT_CHART_OPTIONS}
          tradingRules={DEFAULT_TRADING_RULES}
          indicators={{}}
          market={{ key: "hyperliquid:BTC" } as never}
          trading={oneTrading}
          free={1000}
          equity={1000}
          shownTrade={null}
          addTo={null}
          onAddOpened={() => {}}
        />
      )
    )
    await act(async () => vi.advanceTimersByTimeAsync(0))

    const plot = host.firstElementChild
    await act(async () => {
      plot?.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX: 40,
          clientY: 100,
        })
      )
    })
    const exit = Array.from(host.querySelectorAll("button")).find(
      (button) => button.textContent?.startsWith("Exit") ?? false
    )
    expect(exit).toBeDefined()
    await act(async () => exit?.click())

    expect(editOrder.mock.calls.map((call) => call[1])).toEqual([
      "watch-1",
      "watch-2",
    ])
    expect(editOrder.mock.calls[0][2]).toEqual({
      sz: 2,
      leverage: 1,
      tpPx: 90,
      slPx: 70,
    })
  })

  it.each([null, 85])(
    "prioritizes the position before the waiting order when its stop is %s",
    async (positionStop) => {
      vi.useFakeTimers()
      vi.mocked(loadCandles).mockResolvedValue({
        candles: [
          { openTime: 0, open: 100, high: 101, low: 89, close: 90, volume: 1 },
        ],
      })
      const editOrder = vi.fn(async () => true)
      const dragBrackets = vi.fn(async () => undefined)
      const watched = {
        id: "watch-1",
        walletId: "wallet-1",
        marketKey: "hyperliquid:BTC",
        side: "buy" as const,
        px: 100,
        sz: 2,
        leverage: 1,
        maxLeverage: 50,
        reduceOnly: false,
        tpPx: 120,
        slPx: null,
        createdAt: 1,
        updatedAt: 1,
        watched: true as const,
      }
      const oneTrading = {
        ...trading,
        wallet: { id: "wallet-1" },
        positions: [
          {
            id: "another-position",
            walletId: "wallet-1",
            marketKey: "hyperliquid:BTC",
            szi: 1,
            entryPx: 100,
            leverage: 1,
            maxLeverage: 50,
            targets: [],
            tpPx: null,
            tpSz: null,
            slPx: positionStop,
            feesPaid: 0,
            updatedAt: 1,
          },
        ],
        watchOrders: [watched],
        walletNames: new Map([["wallet-1", "Practice"]]),
        editOrder,
        dragBrackets,
      } as unknown as Trading

      await act(async () =>
        root.render(
          <ChartPanel
            selectedKey="hyperliquid:BTC"
            interval="15m"
            initialChartView={null}
            initialNarrowChartView={null}
            initialChart={null}
            initialDrawings={{ marketKey: null, rows: [], error: null }}
            initialQuickOrder={DEFAULT_QUICK_ORDER}
            options={DEFAULT_CHART_OPTIONS}
            tradingRules={DEFAULT_TRADING_RULES}
            indicators={{}}
            market={{ key: "hyperliquid:BTC" } as never}
            trading={oneTrading}
            free={1000}
            equity={1000}
            shownTrade={null}
            addTo={null}
            onAddOpened={() => {}}
          />
        )
      )
      await act(async () => vi.advanceTimersByTimeAsync(0))

      const plot = host.firstElementChild
      await act(async () => {
        plot?.dispatchEvent(
          new MouseEvent("contextmenu", {
            bubbles: true,
            cancelable: true,
            clientX: 40,
            clientY: 100,
          })
        )
      })
      const stop = Array.from(host.querySelectorAll("button")).find(
        (button) => button.textContent?.startsWith("Stop loss") ?? false
      )
      expect(stop).toBeDefined()
      await act(async () => stop?.click())

      if (positionStop === null) {
        expect(dragBrackets).toHaveBeenCalledWith(oneTrading.positions[0], {
          targets: [],
          slPx: 90,
        })
        expect(editOrder).not.toHaveBeenCalled()
      } else {
        expect(editOrder).toHaveBeenCalledWith("wallet-1", "watch-1", {
          sz: 2,
          leverage: 1,
          tpPx: 120,
          slPx: 90,
        })
        expect(dragBrackets).not.toHaveBeenCalled()
      }
    }
  )
})

describe("the chart take-profit shortcut", () => {
  it.each([100, 50])(
    "offers Exit on either side of entry after a first target, entry=%s",
    async (entryPx) => {
      vi.mocked(loadCandles).mockResolvedValue({
        candles: [
          { openTime: 0, open: 100, high: 101, low: 89, close: 90, volume: 1 },
        ],
      })
      const position = {
        id: "position-1",
        walletId: "wallet-1",
        marketKey: "hyperliquid:BTC",
        szi: -2,
        entryPx,
        leverage: 2,
        maxLeverage: 50,
        targets: [{ px: 80, sz: 0.5, orderId: "target-1" }],
        tpPx: 80,
        tpSz: 0.5,
        slPx: 110,
        feesPaid: 0,
        updatedAt: 0,
      }
      const oneTrading = {
        ...trading,
        wallet: { id: "wallet-1" },
        positions: [position],
        walletNames: new Map([["wallet-1", "Practice"]]),
      } as unknown as Trading

      await act(async () =>
        root.render(
          <ChartPanel
            selectedKey="hyperliquid:BTC"
            interval="15m"
            initialChartView={null}
            initialNarrowChartView={null}
            initialChart={null}
            initialDrawings={{ marketKey: null, rows: [], error: null }}
            initialQuickOrder={DEFAULT_QUICK_ORDER}
            options={DEFAULT_CHART_OPTIONS}
            tradingRules={DEFAULT_TRADING_RULES}
            indicators={{}}
            market={{ key: "hyperliquid:BTC" } as never}
            trading={oneTrading}
            free={1000}
            equity={1000}
            shownTrade={null}
            addTo={null}
            onAddOpened={() => {}}
          />
        )
      )

      const plot = host.firstElementChild
      await act(async () => {
        plot?.dispatchEvent(
          new MouseEvent("contextmenu", {
            bubbles: true,
            cancelable: true,
            clientX: 40,
            clientY: 100,
          })
        )
      })

      expect(host.textContent).toContain("Exit")
    }
  )
})

describe("removing trade history from its chart arrow", () => {
  it("opens a dropdown and sends the whole trade in one click", async () => {
    vi.mocked(loadCandles).mockReturnValue(new Promise(() => {}))
    const marketKey = "hyperliquid:mainnet:BTC"
    const finished: LiveTrade = {
      id: "trade-1",
      walletId: "wallet-1",
      marketKey,
      live: true,
      direction: "long",
      openedAt: 1_000,
      closedAt: 2_000,
      heldMs: 1_000,
      entryPx: 100,
      exitPx: 110,
      sz: 1,
      amountUsd: 100,
      pnl: 10,
      returnPct: 10,
      ending: "closed",
      stopPx: null,
      fills: [
        {
          fillId: "entry",
          orderId: "entry-order",
          walletId: "wallet-1",
          marketKey,
          side: "buy",
          px: 100,
          sz: 1,
          at: 1_000,
          closedPnl: 0,
          fee: 0,
          dir: "Open Long",
          liquidation: false,
        },
        {
          fillId: "exit",
          orderId: "exit-order",
          walletId: "wallet-1",
          marketKey,
          side: "sell",
          px: 110,
          sz: 1,
          at: 2_000,
          closedPnl: 10,
          fee: 0,
          dir: "Close Long",
          liquidation: false,
        },
      ],
    }
    const hideTrades = vi.fn().mockResolvedValue(undefined)
    const oneTrading = {
      ...trading,
      trades: [finished],
      hideTrades,
    } as unknown as Trading

    await act(async () =>
      root.render(
        <ChartPanel
          selectedKey={marketKey}
          interval="15m"
          initialChartView={null}
          initialNarrowChartView={null}
          initialChart={{
            key: `${marketKey}@15m`,
            interval: "15m",
            candles: [
              {
                openTime: 0,
                open: 100,
                high: 110,
                low: 90,
                close: 105,
                volume: 1,
              },
            ],
            error: null,
            pending: false,
          }}
          initialDrawings={{ marketKey, rows: [], error: null }}
          initialQuickOrder={DEFAULT_QUICK_ORDER}
          options={DEFAULT_CHART_OPTIONS}
          tradingRules={DEFAULT_TRADING_RULES}
          indicators={{}}
          market={{ key: marketKey, price: 105 } as never}
          trading={oneTrading}
          free={0}
          equity={0}
          shownTrade={null}
          addTo={null}
          onAddOpened={() => {}}
        />
      )
    )

    const arrow = host.querySelector<SVGPolygonElement>(
      '[data-slot="trade-fill-mark"]'
    )
    await act(async () => {
      arrow?.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX: 120,
          clientY: 160,
        })
      )
    })

    const remove = Array.from(
      document.body.querySelectorAll<HTMLElement>("[role=menuitem]")
    ).find((item) => item.textContent?.includes("Remove trade"))
    expect(remove).toBeTruthy()
    expect(document.body.textContent).not.toContain(
      "Remove this trade from the Journal?"
    )
    await act(async () => remove?.click())

    expect(hideTrades).toHaveBeenCalledWith([finished])
  })

  it("sends every stale fill when its wallet has no matching position", async () => {
    vi.mocked(loadCandles).mockReturnValue(new Promise(() => {}))
    const marketKey = "hyperliquid:mainnet:SOL"
    const first = {
      fillId: "open-1",
      orderId: "open-order-1",
      walletId: "paper-wallet",
      marketKey,
      side: "buy" as const,
      px: 100,
      sz: 1,
      at: 1_000,
      closedPnl: 0,
      fee: 0,
      dir: "Open Long",
      liquidation: false,
      live: false,
    }
    const hideTrades = vi.fn().mockResolvedValue(undefined)
    const oneTrading = {
      ...trading,
      fills: [
        first,
        {
          ...first,
          fillId: "open-2",
          orderId: "open-order-2",
          sz: 2,
        },
      ],
      // A current SOL position in another wallet must not make the old
      // Practice history look current. The wallet and market both identify
      // which fills still belong to a position.
      positions: [
        {
          id: "live-sol-position",
          walletId: "live-wallet",
          marketKey,
          szi: -1,
          entryPx: 150,
          leverage: 1,
          maxLeverage: 20,
          targets: [],
          tpPx: null,
          tpSz: null,
          slPx: null,
          feesPaid: 0,
          updatedAt: 3_000,
          live: true,
        },
      ],
      hideTrades,
    } as unknown as Trading

    await act(async () =>
      root.render(
        <ChartPanel
          selectedKey={marketKey}
          interval="15m"
          initialChartView={null}
          initialNarrowChartView={null}
          initialChart={{
            key: `${marketKey}@15m`,
            interval: "15m",
            candles: [
              {
                openTime: 0,
                open: 100,
                high: 110,
                low: 90,
                close: 105,
                volume: 1,
              },
            ],
            error: null,
            pending: false,
          }}
          initialDrawings={{ marketKey, rows: [], error: null }}
          initialQuickOrder={DEFAULT_QUICK_ORDER}
          options={DEFAULT_CHART_OPTIONS}
          tradingRules={DEFAULT_TRADING_RULES}
          indicators={{}}
          market={{ key: marketKey, price: 105 } as never}
          trading={oneTrading}
          free={0}
          equity={0}
          shownTrade={null}
          addTo={null}
          onAddOpened={() => {}}
        />
      )
    )

    expect(host.querySelectorAll('[data-slot="trade-fill-mark"]')).toHaveLength(
      2
    )
    const arrow = host.querySelector<SVGPolygonElement>(
      '[data-slot="trade-fill-mark"]'
    )
    await act(async () => {
      arrow?.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX: 120,
          clientY: 160,
        })
      )
    })

    const remove = Array.from(
      document.body.querySelectorAll<HTMLElement>("[role=menuitem]")
    ).find((item) => item.textContent?.includes("Remove trade"))
    expect(remove).toBeTruthy()
    await act(async () => remove?.click())

    expect(hideTrades).toHaveBeenCalledOnce()
    expect(hideTrades).toHaveBeenCalledWith([
      expect.objectContaining({
        walletId: first.walletId,
        marketKey,
        fills: oneTrading.fills,
      }),
    ])
  })
})

function ladderWithStatuses(
  statuses: Array<"waiting" | "filled">
): SmartLadder {
  return {
    id: "ladder-1",
    walletId: "wallet-1",
    marketKey: "hyperliquid:BTC",
    kind: "dca",
    status: "active",
    flowRunId: null,
    createdAt: 1,
    updatedAt: 1,
    plan: {
      anchorPx: 110,
      steppedDown: 0,
      reclaim: null,
      rungs: statuses.map((status, index) => ({
        px: 100 - index * 10,
        sz: 1,
        budget: 100 - index * 10,
        status,
        orderId: null,
        sellOrderId: null,
        dead: false,
        touched: false,
      })),
      exitRungs: [],
      takeProfit: null,
      stopLoss: null,
    },
  } as unknown as SmartLadder
}

function chartWithLadder(
  ladder: SmartLadder,
  cancelLadder: (walletId: string, ladderId: string) => Promise<void>,
  equityOfWallet?: (walletId: string) => number | null,
  extraTrading?: Partial<Trading>
) {
  const positions = ladder.plan.rungs.some((rung) => rung.status === "filled")
    ? [
        {
          id: "position-1",
          walletId: ladder.walletId,
          marketKey: ladder.marketKey,
          szi: 1,
          entryPx: 100,
          leverage: 1,
          maxLeverage: 50,
          targets: [],
          tpPx: null,
          slPx: null,
          feesPaid: 0,
          updatedAt: 1,
        },
      ]
    : []
  const oneTrading = {
    ...trading,
    wallet: { id: ladder.walletId },
    positions,
    ladders: [ladder],
    smartOrders: [ladder],
    walletNames: new Map([[ladder.walletId, "Practice"]]),
    cancelLadder,
    ...extraTrading,
  } as unknown as Trading

  return (
    <TooltipProvider>
      <ChartPanel
        selectedKey={ladder.marketKey}
        interval="15m"
        initialChartView={null}
        initialNarrowChartView={null}
        initialChart={{
          key: `${ladder.marketKey}@15m`,
          interval: "15m",
          candles: [
            {
              openTime: 0,
              open: 100,
              high: 110,
              low: 90,
              close: 100,
              volume: 1,
            },
          ],
          error: null,
          pending: false,
        }}
        initialDrawings={{ marketKey: ladder.marketKey, rows: [], error: null }}
        initialQuickOrder={DEFAULT_QUICK_ORDER}
        options={DEFAULT_CHART_OPTIONS}
        tradingRules={DEFAULT_TRADING_RULES}
        indicators={{}}
        market={{ key: ladder.marketKey, price: 100 } as never}
        trading={oneTrading}
        free={1000}
        equity={1000}
        equityOfWallet={equityOfWallet}
        shownTrade={null}
        addTo={null}
        onAddOpened={() => {}}
      />
    </TooltipProvider>
  )
}

describe("removing a DCA ladder from the chart", () => {
  it("draws the exchange order a watch became instead of hiding it as a ladder rung", async () => {
    vi.mocked(loadCandles).mockReturnValue(new Promise(() => {}))
    const ladder = ladderWithStatuses([])
    const order: TradeOrder = {
      id: "exchange-watch",
      walletId: ladder.walletId,
      marketKey: ladder.marketKey,
      side: "buy",
      px: 100,
      sz: 1,
      leverage: 1,
      maxLeverage: 50,
      reduceOnly: false,
      tpPx: 120,
      slPx: 90,
      live: true,
      createdAt: 1,
      updatedAt: 2,
    }
    const plan = readWatchPlan({
      triggerPx: 100,
      side: "buy",
      sz: 1,
      leverage: 1,
      maxLeverage: 50,
      sizeDecimals: 3,
      tpPx: 120,
      slPx: 90,
      phase: "taking",
      orderId: order.id,
    })!
    await act(async () =>
      root.render(
        chartWithLadder(ladder, async () => {}, undefined, {
          ladders: [],
          orders: [order],
          smartOrders: [
            {
              id: "watch",
              walletId: ladder.walletId,
              marketKey: ladder.marketKey,
              kind: "watch",
              status: "active",
              flowRunId: null,
              createdAt: 1,
              updatedAt: 2,
              plan,
            },
          ],
        })
      )
    )
    expect(
      [...host.querySelectorAll('[data-testid="drawn-order"]')].map(
        (one) => one.textContent
      )
    ).toEqual(["exchange-watch"])
  })

  it("disables another DCA ladder on the chart while leaving Grid available", async () => {
    vi.mocked(loadCandles).mockReturnValue(new Promise(() => {}))
    const ladder = ladderWithStatuses(["waiting"])
    await act(async () => root.render(chartWithLadder(ladder, async () => {})))
    await act(async () =>
      host.firstElementChild!.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX: 40,
          clientY: 100,
        })
      )
    )
    const buttons = () => [
      ...host.querySelectorAll<HTMLButtonElement>("button"),
    ]
    await act(async () =>
      buttons()
        .find((one) => one.textContent === "Smart order")!
        .click()
    )
    expect(
      buttons().find((one) => one.textContent === "DCA ladder")?.disabled
    ).toBe(true)
    expect(buttons().find((one) => one.textContent === "Grid")?.disabled).toBe(
      false
    )
  })

  it("opens settings with the account value of the ladder's own wallet", async () => {
    // The settings window measures its own controls; jsdom has nothing to
    // measure with.
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    )
    vi.mocked(loadCandles).mockReturnValue(new Promise(() => {}))
    const ladder = ladderWithStatuses(["waiting", "waiting"])
    ladder.plan = {
      ...ladder.plan,
      anchor: "click",
      leverage: 1,
      maxLeverage: 50,
      sizeDecimals: 3,
      priceTick: null,
      twoGreen: false,
      greenInterval: null,
    }
    const equityOfWallet = vi.fn(() => 2_000)

    await act(async () =>
      root.render(chartWithLadder(ladder, async () => {}, equityOfWallet))
    )
    const settings = host.querySelector<HTMLButtonElement>(
      'button[aria-label="Change the ladder settings"]'
    )
    await act(async () => {
      settings?.click()
      await import("@/components/trade/smart-ladder-settings-window")
    })

    await vi.waitFor(() => {
      const maxPosition = document.getElementById("ladder-pot")
      expect(maxPosition).toBeInstanceOf(HTMLInputElement)
      expect((maxPosition as HTMLInputElement).value).toBe("9.5")
    })
    expect(equityOfWallet).toHaveBeenCalledWith("wallet-1")
  })

  it("removes an empty ladder on the first press", async () => {
    vi.mocked(loadCandles).mockReturnValue(new Promise(() => {}))
    const cancelLadder = vi.fn(async () => {})
    await act(async () =>
      root.render(
        chartWithLadder(
          ladderWithStatuses(["waiting", "waiting"]),
          cancelLadder
        )
      )
    )

    const remove = host.querySelector<HTMLButtonElement>(
      'button[aria-label="Stop buying deeper: cancel every waiting rung"]'
    )
    expect(remove).not.toBeNull()
    await act(async () => remove?.click())

    expect(cancelLadder).toHaveBeenCalledOnce()
    expect(cancelLadder).toHaveBeenCalledWith("wallet-1", "ladder-1")
    expect(document.body.textContent).not.toContain(
      "Stop this ladder buying deeper?"
    )
  })

  it("still asks before stopping a ladder that has bought", async () => {
    vi.mocked(loadCandles).mockReturnValue(new Promise(() => {}))
    const cancelLadder = vi.fn(async () => {})
    await act(async () =>
      root.render(
        chartWithLadder(ladderWithStatuses(["filled", "waiting"]), cancelLadder)
      )
    )

    const remove = host.querySelector<HTMLButtonElement>(
      'button[aria-label="Remove ladder for position-1"]'
    )
    expect(remove).not.toBeNull()
    await act(async () => remove?.click())

    expect(cancelLadder).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain(
      "Stop this ladder buying deeper?"
    )

    const confirm = Array.from(document.body.querySelectorAll("button")).find(
      (button) => button.textContent === "Stop the ladder"
    )
    await act(async () => confirm?.click())
    expect(cancelLadder).toHaveBeenCalledWith("wallet-1", "ladder-1")
  })
})

describe("the rules before a real-money entry", () => {
  afterEach(() => vi.unstubAllGlobals())

  /** Broken on every entry: nobody has been on a chart for a whole day. */
  function timeGuard(then: TradingRule["then"]): TradingRule {
    return {
      id: "rule-time",
      name: "Time guard",
      on: true,
      places: ["order"],
      sides: "both",
      match: "all",
      then,
      cards: [{ type: "timeOnChart", minutes: 1440 }],
      notes: [],
    }
  }

  async function pressLong(rule: TradingRule) {
    // The floating order window measures itself; jsdom has nothing to measure.
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    )
    vi.useFakeTimers()
    vi.mocked(loadCandles).mockResolvedValue({
      candles: [
        { openTime: 0, open: 100, high: 101, low: 89, close: 90, volume: 1 },
      ],
    })
    const place = vi.fn()
    const liveTrading = {
      ...trading,
      wallet: { id: "wallet-1", kind: "live", label: "HL1" },
      liveWalletIds: new Set(["wallet-1"]),
      walletNames: new Map([["wallet-1", "HL1"]]),
      place,
    } as unknown as Trading

    // Beside the host, not in it: React empties its own container on mount.
    const rulesSlot = document.createElement("div")
    rulesSlot.dataset.rulesSlot = ""
    document.body.append(rulesSlot)
    await act(async () =>
      root.render(
        <TooltipProvider>
          <ChartPanel
            selectedKey="hyperliquid:BTC"
            interval="15m"
            initialChartView={null}
            initialNarrowChartView={null}
            initialChart={null}
            initialDrawings={{ marketKey: null, rows: [], error: null }}
            initialQuickOrder={{ ...DEFAULT_QUICK_ORDER, size: "50" }}
            options={DEFAULT_CHART_OPTIONS}
            tradingRules={{ list: [rule] }}
            // The left panel's space for the Rules box.
            rulesSlots={[rulesSlot]}
            indicators={{}}
            market={
              {
                key: "hyperliquid:BTC",
                symbol: "BTC",
                price: 100,
                sizeDecimals: 5,
                minSize: null,
                maxLeverage: 10,
              } as never
            }
            trading={liveTrading}
            free={1000}
            equity={1000}
            shownTrade={null}
            addTo={null}
            onAddOpened={() => {}}
          />
        </TooltipProvider>
      )
    )
    await act(async () => vi.advanceTimersByTimeAsync(0))
    await act(async () => {
      host.firstElementChild?.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX: 40,
          clientY: 100,
        })
      )
    })
    const buttons = () => [...document.querySelectorAll<HTMLButtonElement>("button")]
    await act(async () =>
      buttons()
        .find((one) => one.textContent === "Manual order")!
        .click()
    )
    await act(async () =>
      buttons()
        .find((one) => one.textContent === "Long")!
        .click()
    )
    await act(async () =>
      buttons()
        .find((one) => one.textContent === "Long BTC")!
        .click()
    )
    return { place, buttons }
  }

  it("blocks with only Go back, sends nothing, and reopens the order window", async () => {
    const { place, buttons } = await pressLong(timeGuard("block"))

    const dialog = document.querySelector('[role="dialog"]')
    expect(dialog?.textContent).toContain("Blocked by Time guard")
    expect(dialog?.textContent).toContain("At least 1440 minutes on this chart")
    expect(buttons().some((one) => one.textContent?.includes("anyway"))).toBe(
      false
    )
    expect(place).not.toHaveBeenCalled()

    await act(async () =>
      buttons()
        .find((one) => one.textContent === "Go back")!
        .click()
    )
    expect(place).not.toHaveBeenCalled()
    expect(buttons().some((one) => one.textContent === "Long BTC")).toBe(true)
  })

  it("warns, and a confirmed entry names the rule for the Journal", async () => {
    const { place, buttons } = await pressLong(timeGuard("warn"))

    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      "1 rule not met"
    )
    expect(place).not.toHaveBeenCalled()
    await act(async () =>
      buttons()
        .find((one) => one.textContent?.endsWith("anyway"))!
        .click()
    )
    expect(place).toHaveBeenCalledOnce()
    expect(place.mock.calls[0][0]).toMatchObject({ overrode: ["Time guard"] })
  })

  it("lets a Warn rule's unticked note be gone past, and names the rule", async () => {
    const { place, buttons } = await pressLong({
      ...timeGuard("warn"),
      cards: [],
      notes: ["Did I check the daily trend?"],
    })

    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      "you can still go ahead"
    )
    await act(async () =>
      buttons()
        .find((one) => one.textContent === "Long $50.00 anyway")!
        .click()
    )
    expect(place).toHaveBeenCalledOnce()
    expect(place.mock.calls[0][0]).toMatchObject({ overrode: ["Time guard"] })
  })

  it("holds an entry until every note of a Block rule is ticked, then sends it and asks again next time", async () => {
    const { place, buttons } = await pressLong({
      ...timeGuard("block"),
      cards: [],
      notes: ["Did I check the daily trend?"],
    })

    const dialog = () => document.querySelector('[role="dialog"]')
    expect(dialog()?.textContent).toContain(
      "Tick every note of a blocking rule before this goes out"
    )
    expect(buttons().some((one) => one.textContent === "Long $50.00")).toBe(false)
    expect(place).not.toHaveBeenCalled()

    const box = dialog()?.querySelector<HTMLButtonElement>('[role="checkbox"]')
    await act(async () => box?.click())
    const send = buttons().find((one) => one.textContent === "Long $50.00")
    expect(send).toBeDefined()
    await act(async () => send!.click())

    expect(place).toHaveBeenCalledOnce()
    expect(place.mock.calls[0][0].overrode).toBeUndefined()
    const rulesBox = document.querySelector("[data-rules-box]")
    expect(rulesBox?.textContent).toContain("1 to tick")
  })

  it("shows the rules box on the chart with a cross for a rule that is true", async () => {
    await pressLong(timeGuard("block"))
    const box = document.querySelector("[data-rules-box]")
    expect(box?.textContent).toContain("Blocking")
    expect(box?.textContent).toContain("Time guard")
  })
})
