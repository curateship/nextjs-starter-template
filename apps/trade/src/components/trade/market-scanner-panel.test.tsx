// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { beforeEach, afterEach, expect, it, vi } from "vitest"
import { defaultScannerSettings } from "@/lib/trade/market-scanner"
import type { MarketCatalog, MarketRow } from "@/lib/protocols/contracts"
const mocks = vi.hoisted(() => ({
  load: vi.fn(),
  save: vi.fn(),
  error: vi.fn(),
  scan: vi.fn(),
  retry: vi.fn(),
}))
vi.mock("@/lib/api/trade/market-scanner", () => ({
  loadMarketScannerSettings: mocks.load,
  saveMarketScannerSettings: mocks.save,
}))
vi.mock("@/lib/trade/use-market-scanner", () => ({
  useMarketScanner: mocks.scan,
}))
vi.mock("@/lib/protocols/live-registry", () => ({
  getLiveAdapter: () => ({ watchFigures: vi.fn() }),
}))
vi.mock("@/lib/toast/error-toast", () => ({
  showErrorToast: mocks.error,
  dismissErrorToast: vi.fn(),
}))
// The settings window reports Saving and Saved to the page header.
vi.mock("@/components/shell/shell-layout", () => ({
  useShellRuntime: () => ({ reportSaveStatus: vi.fn() }),
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }))
import { BlockHeadingContext } from "@/components/trade/notes/trade-block-views"
import { MarketScannerMenu } from "./market-scanner-panel"
import { TooltipProvider } from "@/components/ui/tooltip"
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
let root: Root, host: HTMLDivElement
const settings = { ...defaultScannerSettings(), mode: "volume" as const }
const market = { key: "hyperliquid:mainnet:BTC", symbol: "BTC" } as MarketRow
const catalog = {
  protocol: "hyperliquid",
  network: "mainnet",
  rows: [market],
} as MarketCatalog
const movement = {
  range: 3,
  atr: 1,
  multiple: 3,
  rangeFraction: 0.03,
  atrFraction: 0.01,
  bandWidth: 0.02,
  change: 0.024,
}
function button(text: string) {
  return [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (node) => node.textContent === text
  )!
}
async function input(id: string, value: string) {
  await act(async () => {
    const node = document.getElementById(id) as HTMLInputElement
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value"
    )!.set!.call(node, value)
    node.dispatchEvent(new Event("input", { bubbles: true }))
  })
}
/**
 * A stand-in for the Scanner block around the list: it shows the heading's
 * count, holds the heading's buttons, and folds or opens the block, as the
 * page's block card does.
 */
function InBlock({
  startOpen = true,
  children,
}: {
  startOpen?: boolean
  children: React.ReactNode
}) {
  const [open, setOpen] = React.useState(startOpen)
  const [count, setCount] = React.useState<number | undefined>(undefined)
  const [actions, setActions] = React.useState<HTMLSpanElement | null>(null)
  const heading = React.useMemo(
    () => ({ actions, setCount, open }),
    [actions, open]
  )
  return (
    <TooltipProvider>
      <span data-testid="count">{count ?? ""}</span>
      <span ref={setActions} />
      <button type="button" aria-label="Fold or open" onClick={() => setOpen(!open)} />
      <BlockHeadingContext.Provider value={heading}>
        {children}
      </BlockHeadingContext.Provider>
    </TooltipProvider>
  )
}
function count() {
  return document.querySelector('[data-testid="count"]')?.textContent
}
function foldOrOpen() {
  return document.querySelector<HTMLButtonElement>('[aria-label="Fold or open"]')!
}
function settingsCog() {
  return document.querySelector<HTMLButtonElement>(
    '[aria-label="Market scanner settings"]'
  )!
}
beforeEach(() => {
  vi.clearAllMocks()
  window.localStorage.clear()
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  mocks.load.mockResolvedValue({
    settings,
    venues: [{ protocol: "hyperliquid", label: "Hyperliquid" }],
  })
  mocks.save.mockImplementation(async (next) => next)
  mocks.scan.mockReturnValue({
    snapshot: {
      loaded: true,
      rows: [],
      total: 1,
      candles: 1,
      warming: 1,
      unavailable: 0,
      errors: [],
    },
    retry: mocks.retry,
    dismiss: vi.fn(),
  })
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})
/** The wait after the last change before the window saves, and a little more. */
async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 760))
  })
}
function box(id: string) {
  return document.getElementById(id) as HTMLInputElement
}
async function openSettings() {
  await act(async () =>
    root.render(
      <InBlock>
        <MarketScannerMenu
          accountId="test-account"
          catalogs={[catalog]}
          selectedMarketKey={null}
          onSelectMarket={vi.fn()}
        />
      </InBlock>
    )
  )
  const cog = settingsCog()
  await act(async () => cog.click())
}
it("saves a change by itself, holds a box that is not a number yet, and ends with Done", async () => {
  await openSettings()
  const dialog = () => document.querySelector('[role="dialog"]')
  expect(dialog()?.textContent).toContain("Market scanner settings")
  expect(button("Save changes")).toBeUndefined()
  expect(button("Cancel")).toBeUndefined()

  // A box cleared to type a new figure is marked, says its range, and saves
  // nothing.
  await input("scanner-volumeMultiple", "")
  expect(box("scanner-volumeMultiple").getAttribute("aria-invalid")).toBe("true")
  expect(dialog()?.textContent).toContain(
    "Enter a number from 0.1 to 1,000. Until then the scanner keeps using 5."
  )
  await settle()
  expect(mocks.save).not.toHaveBeenCalled()

  // A real figure saves itself, with no click, and the window stays open.
  await input("scanner-volumeMultiple", "3")
  expect(box("scanner-volumeMultiple").getAttribute("aria-invalid")).toBeNull()
  expect(mocks.save).not.toHaveBeenCalled()
  await settle()
  expect(mocks.save.mock.calls).toEqual([[{ ...settings, volumeMultiple: 3 }]])
  expect(dialog()).not.toBeNull()

  await act(async () => button("Done").click())
  expect(dialog()).toBeNull()
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 5))
  })
  // Focus comes back to the cog in the block's heading.
  expect(document.activeElement).toBe(settingsCog())
  const again = settingsCog()
  await act(async () => again.click())
  expect(box("scanner-volumeMultiple").value).toBe("3")
})
it("sends a change still settling when Done is clicked", async () => {
  await openSettings()
  await input("scanner-volumeMultiple", "9")
  await act(async () => button("Done").click())
  expect(mocks.save.mock.calls).toEqual([[{ ...settings, volumeMultiple: 9 }]])
  const again = settingsCog()
  await act(async () => again.click())
  expect(box("scanner-volumeMultiple").value).toBe("9")
})
it("puts the last saved settings back when a save is refused", async () => {
  await openSettings()
  mocks.save.mockRejectedValueOnce(new Error("offline"))
  await input("scanner-volumeMultiple", "8")
  await settle()
  expect(mocks.error).toHaveBeenCalledWith(
    "Could not save Market scanner settings, so the last saved ones are back. Make the change again."
  )
  expect(document.querySelector('[role="dialog"]')).not.toBeNull()
  expect(box("scanner-volumeMultiple").value).toBe("5")
})
it("leaves a box with the figure in force when it is left holding nothing", async () => {
  await openSettings()
  await input("scanner-volumeMultiple", "")
  await act(async () => {
    // React listens for focusout, which is what a blur bubbles as.
    box("scanner-volumeMultiple").dispatchEvent(
      new FocusEvent("focusout", { bubbles: true })
    )
  })
  expect(box("scanner-volumeMultiple").value).toBe("5")
  expect(box("scanner-volumeMultiple").getAttribute("aria-invalid")).toBeNull()
})
it("keeps the last exchange ticked", async () => {
  await openSettings()
  const only = document.getElementById("scanner-hyperliquid") as HTMLButtonElement
  expect(only.disabled).toBe(true)
  await act(async () => only.click())
  await settle()
  expect(mocks.save).not.toHaveBeenCalled()
})
it("shows signed movement, unavailable values and exact chart navigation", async () => {
  const select = vi.fn()
  mocks.scan.mockReturnValue({
    snapshot: {
      loaded: true,
      total: 4,
      candles: 3,
      warming: 0,
      unavailable: 0,
      errors: [],
      rows: [
        {
          market,
          since: Date.now() - 120000,
          updated: Date.now(),
          change: movement.change,
          rule: "volume matched",
          pace: 5,
          traded: 50000,
        },
        {
          market: { ...market, key: "aster:mainnet:BTCUSDT", symbol: "BTC" },
          since: Date.now(),
          updated: Date.now(),
          change: -0.012,
          rule: "volume matched",
          pace: 4,
          traded: 40000,
        },
        {
          market: { ...market, key: "hyperliquid:mainnet:ETH", symbol: "ETH" },
          since: Date.now(),
          updated: Date.now(),
          change: 0,
          rule: "volume matched",
          pace: 4,
          traded: 40000,
        },
        {
          market: { ...market, key: "hyperliquid:mainnet:SOL", symbol: "SOL" },
          since: Date.now(),
          updated: Date.now(),
          change: null,
          rule: "volume matched",
          pace: 3,
          traded: 30000,
        },
      ],
    },
    retry: mocks.retry,
    dismiss: vi.fn(),
  })
  await act(async () =>
    root.render(
      <InBlock>
        <MarketScannerMenu
          accountId="test-account"
          catalogs={[catalog]}
          selectedMarketKey={market.key}
          onSelectMarket={select}
        />
      </InBlock>
    )
  )
  const rows = document.querySelectorAll("li a")
  expect(rows[0].textContent).toBe("BTC2m ago+2.40%")
  expect(rows[0].lastElementChild?.className).toContain("text-emerald")
  expect(rows[1].lastElementChild?.className).toContain("text-destructive")
  expect(rows[1].getAttribute("href")).toBe(
    "/trade?market=aster%3Amainnet%3ABTCUSDT"
  )
  expect(rows[2].lastElementChild?.textContent).toBe("0.00%")
  expect(rows[3].lastElementChild?.textContent).toBe("-")
  await act(async () => (rows[0] as HTMLAnchorElement).click())
  expect(select).toHaveBeenCalledWith(market.key)
  expect(
    document.querySelector('[aria-label="Delete BTC from scanner"]')
  ).toBeNull()
  const dismiss = mocks.scan.mock.results.at(-1)!.value.dismiss
  select.mockClear()
  await act(async () =>
    rows[0].dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        clientX: 20,
        clientY: 30,
      })
    )
  )
  const remove = document.querySelector<HTMLElement>('[role="menuitem"]')!
  expect(remove.textContent).toContain("Delete")
  await act(async () => remove.click())
  expect(dismiss).toHaveBeenCalledWith(market.key)
  expect(select).not.toHaveBeenCalled()
})
it("offers retry when settings cannot load", async () => {
  mocks.load.mockRejectedValueOnce(new Error("offline"))
  await act(async () =>
    root.render(
      <InBlock>
        <MarketScannerMenu
          accountId="test-account"
          catalogs={[]}
          selectedMarketKey={null}
          onSelectMarket={vi.fn()}
        />
      </InBlock>
    )
  )
  expect(document.body.textContent).toContain("Could not load scanner settings")
  await act(async () => button("Retry").click())
  expect(document.body.textContent).toContain(
    "No markets meet your conditions yet"
  )
})

it("offers the plain 5% one-minute preset and shows only its controls while preserving saved advanced values", async () => {
  await act(async () =>
    root.render(
      <InBlock>
        <MarketScannerMenu
          accountId="test-account"
          catalogs={[catalog]}
          selectedMarketKey={null}
          onSelectMarket={vi.fn()}
        />
      </InBlock>
    )
  )
  const cog = settingsCog()
  await act(async () => cog.click())
  await act(async () => button("Use 5% rise in 1 minute").click())
  expect(
    (document.getElementById("scanner-priceIncreasePct") as HTMLInputElement)
      .value
  ).toBe("5")
  expect(document.getElementById("scanner-atrPeriod")).toBeNull()
  expect(document.getElementById("scanner-volumeMultiple")).toBeNull()
  expect(document.body.textContent).toContain("1 minute ago")
  await act(async () => button("Done").click())
  expect(mocks.save).toHaveBeenCalledWith(
    expect.objectContaining({
      mode: "price",
      priceIncreasePct: 5,
      priceWindowSeconds: 60,
      volumeMultiple: settings.volumeMultiple,
      atrPeriod: settings.atrPeriod,
      enabled: true,
    })
  )
})

it("saves nothing when untouched older settings are closed", async () => {
  const {
    priceIncreasePct: _increase,
    priceWindowSeconds: _window,
    ...olderSettings
  } = settings
  mocks.load.mockResolvedValue({
    settings: olderSettings,
    venues: [{ protocol: "hyperliquid", label: "Hyperliquid" }],
  })
  await act(async () =>
    root.render(
      <InBlock>
        <MarketScannerMenu
          accountId="test-account"
          catalogs={[catalog]}
          selectedMarketKey={null}
          onSelectMarket={vi.fn()}
        />
      </InBlock>
    )
  )
  const cog = settingsCog()
  await act(async () => cog.click())
  await act(async () => button("Done").click())
  expect(document.querySelector('[role="dialog"]')).toBeNull()
  expect(mocks.save).not.toHaveBeenCalled()
})

/**
 * **Clearing every match used to need one right-click per row.** Matches stay
 * until they are deleted, so a busy scanner left a list only patience could
 * empty (Tyler, 14 Sep 2026).
 */
it("clears every match in one press, and offers no broom with nothing to clear", async () => {
  const dismissAll = vi.fn()
  const rows = [
    {
      market,
      since: Date.now(),
      updated: Date.now(),
      change: 0.02,
      rule: "volume matched",
      pace: 5,
      traded: 50_000,
    },
  ]
  const snapshot = {
    loaded: true,
    total: 1,
    candles: 1,
    warming: 0,
    unavailable: 0,
    errors: [],
    rows,
  }
  mocks.scan.mockReturnValue({
    snapshot,
    retry: mocks.retry,
    dismiss: vi.fn(),
    dismissAll,
  })
  await act(async () =>
    root.render(
      <InBlock>
        <MarketScannerMenu
          accountId="test-account"
          catalogs={[catalog]}
          selectedMarketKey={null}
          onSelectMarket={vi.fn()}
        />
      </InBlock>
    )
  )
  const clear = document.querySelector<HTMLButtonElement>(
    '[aria-label="Clear all scanner matches"]'
  )!
  expect(clear).not.toBeNull()
  // A broom, not a bin: the bin on one result's menu deletes that match.
  expect(clear.querySelector("svg")?.getAttribute("class")).toContain(
    "lucide-brush-cleaning"
  )
  // The broom clears at once: no confirmation window.
  await act(async () => clear.click())
  expect(dismissAll).toHaveBeenCalledTimes(1)
  expect(document.querySelector('[role="alertdialog"]')).toBeNull()

  mocks.scan.mockReturnValue({
    snapshot: { ...snapshot, rows: [] },
    retry: mocks.retry,
    dismiss: vi.fn(),
    dismissAll,
  })
  await act(async () =>
    root.render(
      <InBlock>
        <MarketScannerMenu
          accountId="test-account"
          catalogs={[catalog]}
          selectedMarketKey={null}
          onSelectMarket={vi.fn()}
        />
      </InBlock>
    )
  )
  expect(
    document.querySelector('[aria-label="Clear all scanner matches"]')
  ).toBeNull()
})

/**
 * **The heading counts what was found since the block was last open** (Tyler,
 * 15 Oct 2026, of the radar that held the scanner until 7 Nov 2026), the same
 * way the Alerts block counts fired alerts.
 */
it("counts new matches on the heading and clears the count when opened", async () => {
  const found = (key: string, since: number) => ({
    market: { ...market, key, symbol: key.split(":").at(-1)! },
    since,
    updated: Date.now(),
    change: 0.05,
    rule: "price matched",
    pace: 1,
    traded: 1,
  })
  const scanWith = (rows: ReturnType<typeof found>[]) =>
    mocks.scan.mockReturnValue({
      snapshot: {
        loaded: true,
        total: 3,
        candles: 0,
        warming: 0,
        unavailable: 0,
        errors: [],
        rows,
      },
      retry: mocks.retry,
      dismiss: vi.fn(),
      dismissAll: vi.fn(),
    })
  const draw = () =>
    act(async () =>
      root.render(
        <InBlock startOpen={false}>
          <MarketScannerMenu
            accountId="test-account"
            catalogs={[catalog]}
            selectedMarketKey={null}
            onSelectMarket={vi.fn()}
          />
        </InBlock>
      )
    )
  scanWith([found("hyperliquid:mainnet:BTC", 1), found("hyperliquid:mainnet:ETH", 2)])
  await draw()
  expect(count()).toBe("2")

  await act(async () => foldOrOpen().click())
  expect(count()).toBe("0")
  await act(async () => foldOrOpen().click())

  scanWith([
    found("hyperliquid:mainnet:SOL", 3),
    found("hyperliquid:mainnet:BTC", 1),
    found("hyperliquid:mainnet:ETH", 2),
  ])
  await draw()
  expect(count()).toBe("1")

  // What was seen is kept in this browser, so a reload counts nothing old.
  await act(async () => root.unmount())
  root = createRoot(host)
  await draw()
  expect(count()).toBe("1")
})
