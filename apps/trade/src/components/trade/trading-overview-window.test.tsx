// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/api/trade/trading-overview", () => ({
  loadTradingOverviewPage: vi.fn(),
  getTradingOverviewErrorMessage: () => "The trading overview could not be loaded. Try again.",
}))

import {
  TradingOverviewGrid,
  useTradingOverview,
} from "@/components/trade/trading-overview-dashboard"
import { TooltipProvider } from "@/components/ui/tooltip"
import { loadTradingOverviewPage } from "@/lib/api/trade/trading-overview"
import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import type { TradingOverview } from "@/lib/trade/dashboard/overview"

/** Overview with one widget in one spot. */
function only(id: string): WidgetLayout {
  return { top: { columns: 1, spots: [id] }, bottom: { columns: 0, spots: [] } }
}

/**
 * What the dashboard actually says about when it started counting.
 *
 * The arithmetic is pinned in `lib/trade/profit-window.test.ts`; this file
 * covers the half that kept going wrong on screen — the words. Twice the
 * period was correct underneath and still read "two days ago" in the widget,
 * because the phrase was typed into the sentence instead of worked out. PnL
 * Graph now names its period as real dates on its dates button, so this
 * renders the real widget on two different days and reads those dates back.
 */

const overview: TradingOverview = {
  readAt: new Date("2026-08-24T16:00:00.000Z").getTime(),
  wallets: [
    {
      id: "main",
      label: "Main",
      network: "mainnet",
      venue: "Hyperliquid",
      startingBalance: 5_000,
      summary: {
        walletId: "main",
        state: "ok",
        equity: 5_200,
        free: 4_000,
        inTrades: 1_200,
        openProfit: 40,
        madeOrLost: 190,
        settled: 150,
        unpricedFills: 0,
      },
      performance: { settled: 150, fees: 3, open: 40, madeOrLost: 190 },
      profit: [
        { at: new Date("2026-08-20T04:00:00.000Z").getTime(), money: 0 },
        { at: new Date("2026-08-24T16:00:00.000Z").getTime(), money: 190 },
      ],
    },
  ],
  fills: [],
  activeTrades: [],
  activeTradesUnavailable: [],
  bots: [],
  profit: [],
  missingVenues: [],
  unpricedFills: 0,
}

let host: HTMLDivElement
let root: Root

function show(on: string, shownOverview = overview) {
  vi.setSystemTime(new Date(on))
  act(() => {
    root.render(
      <TooltipProvider>
        <TradingOverviewGrid
          admin={false}
          overview={shownOverview}
          layout={only("equity")}
          onChange={vi.fn()}
        />
      </TooltipProvider>
    )
  })
  return host.textContent ?? ""
}

beforeEach(() => {
  vi.useFakeTimers()
  ;(
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    value: "visible",
  })
  window.localStorage.clear()
  // The period dropdown scrolls its picked option into view; jsdom has no
  // scrolling or pointer capture of its own.
  Element.prototype.scrollIntoView ??= () => {}
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.releasePointerCapture ??= () => {}
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

/**
 * Opens PnL graph's ⋮, where its period and dates are (Tyler, 10 Nov 2026:
 * "also move this into the dotted dropdown"), and hands back the menu.
 */
async function openGraphMenu() {
  const more = host.querySelector<HTMLButtonElement>('button[aria-label="More for PnL graph"]')
  expect(more).not.toBeNull()
  await act(async () => more?.click())
  const menu = document.querySelector<HTMLElement>('[data-slot="popover-content"]')
  expect(menu).not.toBeNull()
  return menu!
}

/**
 * Opens PnL graph's wallet dropdown at the header's top right (Tyler, 15 Nov
 * 2026: "Move the wallets here as a dropdown") and hands back its list.
 */
function openWallets() {
  const trigger = host.querySelector<HTMLButtonElement>('button[aria-label^="Wallet: "]')
  expect(trigger).not.toBeNull()
  act(() => trigger?.click())
  const list = document.querySelector<HTMLElement>('[data-slot="popover-content"] section[aria-label="Wallets"]')
  expect(list).not.toBeNull()
  return list!
}

/** Picks one of the period presets from the ⋮'s dropdown (10 Nov 2026). */
async function pickPreset(menu: HTMLElement, label: string) {
  const trigger = menu.querySelector<HTMLButtonElement>('[aria-label="Profit date range"]')
  expect(trigger).not.toBeNull()
  await act(async () => {
    trigger?.focus()
    trigger?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
  })
  const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
    (one) => one.textContent === label
  )
  expect(option).toBeDefined()
  await act(async () => {
    option?.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerType: "mouse" }))
    option?.click()
  })
}

/** The preset the ⋮'s dropdown shows. */
function shownPreset(menu: HTMLElement) {
  return menu.querySelector('[aria-label="Profit date range"]')?.textContent
}

/** What the From and To pickers in the ⋮ show. */
function shownDates(menu: HTMLElement) {
  return [
    menu.querySelector("#pnl-menu-from-date")?.textContent,
    menu.querySelector("#pnl-menu-to-date")?.textContent,
  ]
}

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.useRealTimers()
  vi.clearAllMocks()
})

describe("sales the exchange has not priced yet", () => {
  it("are named in the wallet dropdown, not on the card", () => {
    const [main] = overview.wallets
    if (main.summary.state !== "ok") throw new Error("expected figures")
    show("2026-08-24T16:00:00.000Z", {
      ...overview,
      wallets: [{ ...main, summary: { ...main.summary, unpricedFills: 1 } }],
      unpricedFills: 1,
    })

    expect(host.textContent).not.toContain("not priced")
    const rows = [...openWallets().querySelectorAll("button[aria-pressed]")].map(
      (row) => row.textContent
    )
    expect(rows[0]).toContain("1 connected · 1 sale not priced yet")
    expect(rows[1]).toContain("Hyperliquid · 1 sale not priced yet")
  })
})

describe("what the widgets say about when they started", () => {
  it("puts the result for the selected row in the card's header", async () => {
    const shown = show("2026-08-24T16:00:00.000Z")
    expect(shown).not.toContain("Profit and loss")
    expect(shown).toContain("+$190.00+3.65%")
    // 24px on a phone, 30px from 768px up.
    const figure = host.querySelector(
      '[aria-label="Current made or lost"] > .font-mono'
    )?.className
    expect(figure).toContain("text-2xl")
    expect(figure).toContain("md:text-3xl")
    const chart = host.querySelector(
      'section[aria-label="All wallets profit history"]'
    )
    const result = host.querySelector('[aria-label="Current made or lost"]')
    const header = host.querySelector('[data-slot="dashboard-card-header"]')
    expect(header?.contains(result)).toBe(true)
    expect(chart?.contains(result)).toBe(false)
    expect(chart?.textContent).toContain(
      "Balance$5,200.00Settled+$150.00Open+$40.00Fees$3.00"
    )
    // Named once, on the shell's widget card heading that holds its ⋮ (8 Nov
    // 2026: "like how shell does it"), and never inside the card again.
    expect(host.querySelector('section[aria-label="PnL graph"] h2')?.textContent).toBe("PnL graph")
    expect(shown.split("PnL graph")).toHaveLength(2)
    expect(shown).not.toContain("1 wallet")
    // The period and dates are in the widget's ⋮, not on the card.
    expect(shown).not.toContain("1D1W1M3M6MAll")
    const menu = await openGraphMenu()
    // A dropdown showing the preset, and the dates with three-letter months.
    expect(shownPreset(menu)).toBe("All")
    expect(shownDates(menu)).toEqual(["Aug 20, 2026", "Aug 24, 2026"])
  })

  it("filters 1D to today and shows the day in the ⋮'s dates", async () => {
    show("2026-08-24T16:00:00.000Z")
    const menu = await openGraphMenu()
    await pickPreset(menu, "1D")

    expect(shownPreset(menu)).toBe("1D")
    expect(shownDates(menu)).toEqual(["Aug 24, 2026", "Aug 24, 2026"])
  })

  it("moves the ⋮'s dates with the calendar", async () => {
    show("2026-08-25T16:00:00.000Z")
    const menu = await openGraphMenu()
    await pickPreset(menu, "1D")
    expect(shownDates(menu)).toEqual(["Aug 25, 2026", "Aug 25, 2026"])
  })

  it("selects All wallets first and makes the whole card follow the selection", () => {
    const secondWallet: TradingOverview["wallets"][number] = {
      ...overview.wallets[0],
      id: "alpha",
      label: "Alpha",
      summary: {
        walletId: "alpha",
        state: "ok",
        equity: 1_000,
        free: 1_000,
        inTrades: 0,
        openProfit: 0,
        madeOrLost: -20,
        settled: -20,
        unpricedFills: 0,
      },
      performance: { settled: -20, fees: 1, open: 0, madeOrLost: -20 },
    }
    show("2026-08-24T16:00:00.000Z", {
      ...overview,
      wallets: [...overview.wallets, secondWallet],
    })
    // The list is a dropdown now, not a column beside the chart.
    expect(host.querySelector('section[aria-label="Wallets"]')).toBeNull()
    expect(
      host.querySelector('button[aria-label^="Wallet: "]')?.textContent
    ).toBe("All wallets")
    const walletButtons = [
      ...openWallets().querySelectorAll<HTMLButtonElement>("button[aria-pressed]"),
    ]

    expect(walletButtons).toHaveLength(3)
    expect(walletButtons[0].textContent).toContain("All wallets")
    expect(walletButtons[0].getAttribute("aria-pressed")).toBe("true")
    expect(walletButtons[0].className).toContain("bg-muted")
    expect(walletButtons[1].className).toContain("cursor-pointer")
    expect(host.textContent).toContain("+$170.00")

    const alpha = walletButtons.find((button) =>
      button.textContent?.includes("Alpha")
    )
    act(() => alpha?.click())

    // Picking a wallet closes the dropdown, which now names it.
    expect(document.querySelector('[data-slot="popover-content"]')).toBeNull()
    expect(
      host.querySelector('button[aria-label^="Wallet: "]')?.textContent
    ).toBe("Alpha")
    const reopened = [
      ...openWallets().querySelectorAll<HTMLButtonElement>("button[aria-pressed]"),
    ]
    expect(reopened[0].getAttribute("aria-pressed")).toBe("false")
    expect(
      reopened
        .find((button) => button.textContent?.includes("Alpha"))
        ?.getAttribute("aria-pressed")
    ).toBe("true")
    expect(host.textContent).toContain("-$20.00-2.00%")
    expect(
      host.querySelector('section[aria-label="Alpha profit history"]')
        ?.textContent
    ).toContain("Balance$1,000.00Settled-$20.00Open$0.00Fees$1.00")
  })

  it("folds wallets holding nothing under Show empty wallets", () => {
    const emptyWallet: TradingOverview["wallets"][number] = {
      ...overview.wallets[0],
      id: "empty",
      label: "Empty one",
      summary: {
        walletId: "empty",
        state: "ok",
        equity: 0,
        free: 0,
        inTrades: 0,
        openProfit: 0,
        madeOrLost: 0,
        settled: 0,
        unpricedFills: 0,
      },
      performance: { settled: 0, fees: 0, open: 0, madeOrLost: 0 },
      profit: [],
    }
    show("2026-08-24T16:00:00.000Z", {
      ...overview,
      wallets: [...overview.wallets, emptyWallet],
    })

    const list = openWallets()
    expect(list.textContent).toContain("2 connected")
    expect(list.textContent).not.toContain("Empty one")
    const toggle = [...list.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent === "Show 1 empty wallet"
    )
    act(() => toggle?.click())
    expect(list.textContent).toContain("Empty one")
    expect(list.textContent).toContain("Hide 1 empty wallet")
  })

  it("sorts wallet columns and remembers the choice", () => {
    const secondWallet: TradingOverview["wallets"][number] = {
      ...overview.wallets[0],
      id: "alpha",
      label: "Alpha",
      summary: {
        walletId: "alpha",
        state: "ok",
        equity: 5_010,
        free: 5_010,
        inTrades: 0,
        openProfit: 0,
        madeOrLost: 10,
        settled: 10,
        unpricedFills: 0,
      },
      performance: { settled: 10, fees: 1, open: 0, madeOrLost: 10 },
    }
    show("2026-08-24T16:00:00.000Z", {
      ...overview,
      wallets: [...overview.wallets, secondWallet],
    })

    const list = openWallets()
    const walletHeader = list.querySelector<HTMLButtonElement>(
      'button[aria-label^="Sort wallets by wallet"]'
    )
    expect(walletHeader).not.toBeNull()
    act(() => walletHeader?.click())

    const walletRows = [
      ...list.querySelectorAll<HTMLButtonElement>("button[aria-pressed]"),
    ]
    expect(walletRows[1].textContent).toContain("Alpha")
    expect(walletRows[2].textContent).toContain("Main")
    expect(window.localStorage.getItem("trade-overview-wallet-sort")).toBe(
      "wallet-asc"
    )
  })

  it("hides switched-off wallets and keeps unreachable wallets honest", () => {
    const shown = show("2026-08-24T16:00:00.000Z", {
      ...overview,
      wallets: [
        ...overview.wallets,
        {
          id: "off",
          label: "Off wallet",
          network: "mainnet",
          venue: "Aster",
          startingBalance: 1_000,
          summary: { walletId: "off", state: "inactive" },
          performance: null,
          profit: null,
        },
        {
          id: "missing",
          label: "Missing wallet",
          network: "mainnet",
          venue: "Phemex",
          startingBalance: 1_000,
          summary: { walletId: "missing", state: "unreachable" },
          performance: null,
          profit: null,
        },
        {
          id: "also-missing",
          label: "Also missing",
          network: "mainnet",
          venue: "Phemex",
          startingBalance: 1_000,
          summary: { walletId: "also-missing", state: "unreachable" },
          performance: null,
          profit: null,
        },
      ],
      missingVenues: ["Phemex"],
    })

    expect(shown).not.toContain("Off wallet")
    expect(shown).not.toContain("Switched off")
    expect(shown).not.toContain("3 wallets")
    expect(shown).not.toContain("4 wallets")
    const listed = openWallets().textContent
    expect(listed).not.toContain("Off wallet")
    expect(listed).toContain("1 connected · 2 missing")
    expect(listed).toContain("Phemex did not answer")
  })

  it("keeps the card useful before a real wallet has any trades", () => {
    const shown = show("2026-08-24T16:00:00.000Z", {
      ...overview,
      wallets: [],
      profit: [],
    })

    expect(openWallets().textContent).toContain("0 connected")
    expect(shown).not.toContain("0 wallets")
    expect(shown).toContain("No real trades have been recorded yet.")
  })

  it("uses the shared trade badges for buys and sells", () => {
    vi.setSystemTime(new Date("2026-08-24T16:00:00.000Z"))
    const fills: TradingOverview["fills"] = [
      {
        fillId: "buy-1",
        walletId: "main",
        walletLabel: "Main",
        venue: "Hyperliquid",
        market: "BTC",
        side: "buy",
        px: 65_000,
        sz: 0.01,
        at: new Date("2026-08-24T15:00:00.000Z").getTime(),
        fee: 0.1,
        money: -0.1,
      },
      {
        fillId: "sell-1",
        walletId: "main",
        walletLabel: "Main",
        venue: "Hyperliquid",
        market: "ETH",
        side: "sell",
        px: 3_000,
        sz: 0.1,
        at: new Date("2026-08-24T14:00:00.000Z").getTime(),
        fee: 0.1,
        money: 12,
      },
    ]
    act(() => {
      root.render(
        <TooltipProvider>
          <TradingOverviewGrid
          admin={false}
            overview={{ ...overview, fills }}
            layout={only("trades")}
            onChange={vi.fn()}
          />
        </TooltipProvider>
      )
    })

    const buy = [...host.querySelectorAll("span")].find(
      (node) => node.textContent === "Buy"
    )
    const sell = [...host.querySelectorAll("span")].find(
      (node) => node.textContent === "Sell"
    )
    expect(buy?.className).toContain("bg-emerald-500/10")
    expect(buy?.className).toContain("rounded-md")
    expect(sell?.className).toContain("bg-destructive/10")
    expect(sell?.className).toContain("rounded-md")
    // Drawn in the shell's widget card, whose heading names it and counts it.
    expect(host.querySelector('section[aria-label="All trades"]')?.textContent).toContain("2")
    expect(
      host.querySelector('[data-slot="table-container"]')?.className
    ).toContain("color-mix")
  })
})

/** Overview as the dashboard draws it: its own read, then the grid. */
function Live() {
  const read = useTradingOverview(true)
  return read.overview ? (
    <TradingOverviewGrid admin={false} overview={read.overview} layout={only("equity")} onChange={vi.fn()} />
  ) : (
    <p>{read.error ?? "Reading"}</p>
  )
}

async function showLive(on: string) {
  vi.setSystemTime(new Date(on))
  await act(async () => {
    root.render(
      <TooltipProvider>
        <Live />
      </TooltipProvider>
    )
  })
}

describe("keeping the overview current", () => {
  it("reads as it opens, then replaces the figures after one refresh", async () => {
    const fresh: TradingOverview = {
      ...overview,
      readAt: new Date("2026-08-24T16:00:15.000Z").getTime(),
      wallets: overview.wallets.map((wallet) => ({
        ...wallet,
        summary:
          wallet.summary.state === "ok"
            ? { ...wallet.summary, openProfit: 80 }
            : wallet.summary,
        performance: wallet.performance
          ? { ...wallet.performance, open: 80, madeOrLost: 230 }
          : null,
      })),
    }
    vi.mocked(loadTradingOverviewPage)
      .mockResolvedValueOnce({ overview, layout: only("equity") })
      .mockResolvedValueOnce({ overview: fresh, layout: only("equity") })
    await showLive("2026-08-24T16:00:00.000Z")
    expect(host.textContent).toContain("+$190.00")

    await act(async () => vi.advanceTimersByTimeAsync(15_000))

    expect(loadTradingOverviewPage).toHaveBeenCalledTimes(2)
    expect(host.textContent).toContain("+$230.00")
    expect(host.textContent).toContain("Open+$80.00")
  })

  it("keeps the last good figures when a refresh fails", async () => {
    vi.mocked(loadTradingOverviewPage)
      .mockResolvedValueOnce({ overview, layout: only("equity") })
      .mockRejectedValue(new Error("exchange unavailable"))
    await showLive("2026-08-24T16:00:00.000Z")

    await act(async () => vi.advanceTimersByTimeAsync(15_000))

    expect(host.textContent).toContain("+$190.00")
    expect(host.textContent).toContain("Open+$40.00")
    expect(host.textContent).not.toContain("+$0.00")
  })

  it("says so when the first read fails, with nothing made up", async () => {
    vi.mocked(loadTradingOverviewPage).mockRejectedValue(new Error("exchange unavailable"))
    await showLive("2026-08-24T16:00:00.000Z")
    expect(host.textContent).toContain("The trading overview could not be loaded. Try again.")
    expect(host.textContent).not.toContain("$0.00")
  })

  it("pauses while hidden and makes one catch-up read when shown", async () => {
    vi.mocked(loadTradingOverviewPage).mockResolvedValue({
      overview,
      layout: only("equity"),
    })
    await showLive("2026-08-24T16:00:00.000Z")
    expect(loadTradingOverviewPage).toHaveBeenCalledTimes(1)
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden",
    })
    document.dispatchEvent(new Event("visibilitychange"))

    await act(async () => vi.advanceTimersByTimeAsync(60_000))
    expect(loadTradingOverviewPage).toHaveBeenCalledTimes(1)

    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    })
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"))
      await Promise.resolve()
    })

    expect(loadTradingOverviewPage).toHaveBeenCalledTimes(2)
  })
})
