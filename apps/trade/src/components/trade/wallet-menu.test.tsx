// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { MiddleMenu } from "@/components/trade/middle-menu"
import type { TradeAccount } from "@/components/trade/use-trade-account"
import { WalletMenu } from "@/components/trade/wallet-menu"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { TradePosition } from "@/lib/trade/paper"
import type { TradeWallet } from "@/lib/trade/wallets"

// The Active, All and Inactive tabs ask it for the site's tab styling.
vi.mock("@/components/shell/shell-layout", () => ({ useOptionalShellRuntime: () => null }))
vi.mock("@/lib/trade/live-market", () => ({ useLiveMarks: () => new Map() }))
vi.mock("@/lib/api/trade/wallets", () => ({
  createWallet: vi.fn(),
  deleteWallet: vi.fn(),
  updateWallet: vi.fn(),
  getWalletErrorMessage: () => "Could not save wallet",
}))
vi.mock("@/lib/api/trade/protocols", () => ({
  loadProtocolsOnce: async () => ({ protocols: [] }),
}))
vi.mock("@/lib/api/trade/dust-sweep", () => ({
  loadDustSweepPreview: vi.fn(),
  sweepDustCoinApi: vi.fn(),
}))

const wallet = (id: string, label: string): TradeWallet => ({
  id,
  label,
  kind: "paper",
  status: "active",
  protocol: "hyperliquid",
  network: "mainnet",
  startingBalance: 1_000,
  address: null,
  hasKey: false,
  keyValidUntil: null,
})
const main = wallet("main", "Main")
const spare = wallet("spare", "Spare")
const position: TradePosition = {
  id: "position",
  walletId: "main",
  marketKey: "hyperliquid:mainnet:BTC",
  szi: 1,
  entryPx: 100,
  leverage: 1,
  maxLeverage: 10,
  targets: [],
  tpPx: null,
  slPx: null,
  feesPaid: 0,
  updatedAt: 1,
}
const flattenWallet = vi.fn(async () => {})

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  ;(
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

async function draw(wallets: TradeWallet[]) {
  const account: TradeAccount = {
    loading: false,
    failed: false,
    wallets,
    activeWallet: main,
    summaryOf: () => null,
    refresh: async () => {},
    switchWallet: () => {},
  }
  await act(async () =>
    root.render(
      <TooltipProvider>
        <MiddleMenu
          views={[
            {
              id: "wallet",
              icon: null,
              label: "Wallet",
              content: (onBack) => (
                <WalletMenu
                  account={account}
                  protocol="hyperliquid"
                  cacheScope="person:hyperliquid"
                  trading={{
                    positions: [position],
                    smartOrders: [],
                    busy: false,
                    flattenWallet: flattenWallet as never,
                  }}
                  fallbackMarks={new Map()}
                  markets={new Map()}
                  onBack={onBack}
                />
              ),
            },
          ]}
        />
      </TooltipProvider>
    )
  )
}
const labelled = (label: string) =>
  document.querySelector<HTMLElement>(`[aria-label="${label}"]`)
const named = (text: string) =>
  [...document.querySelectorAll<HTMLElement>("button")].find(
    (button) => button.textContent === text
  )
const press = (target: HTMLElement | null | undefined) =>
  act(async () => target!.click())
const escape = () =>
  act(async () => {
    document.activeElement!.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      })
    )
  })
const openWallets = async () => {
  await press(labelled("More for this dashboard"))
  await press(named("Wallet"))
}

it("walks from the ⋮ to a wallet's settings and back one step at a time", async () => {
  await draw([main, spare])
  await openWallets()
  await press(labelled("Open Spare wallet details"))
  await press(named("Edit wallet"))
  expect(document.getElementById("wallet-edit-label")).not.toBeNull()

  await escape()
  expect(named("Edit wallet")).toBeTruthy()
  await escape()
  // The keyboard lands on the ⋮ of the wallet that was left.
  expect(document.activeElement).toBe(labelled("Open Spare wallet details"))
  await escape()
  expect(document.activeElement).toBe(named("Wallet"))
  await escape()
  expect(named("Wallet")).toBeUndefined()
})

it("goes back to the tab the wallet was opened from", async () => {
  await draw([main, spare])
  await openWallets()
  const all = [...document.querySelectorAll<HTMLElement>('[role="tab"]')].find(
    (tab) => tab.textContent === "All"
  )!
  await act(async () => {
    all.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }))
  })
  await press(labelled("Open Spare wallet details"))
  await escape()
  expect(
    document.querySelector('[role="tab"][data-state="active"]')?.textContent
  ).toBe("All")
})

it("empties a wallet only from the second view, then shows its details", async () => {
  await draw([main, spare])
  await openWallets()
  await press(labelled("Open Main wallet details"))
  await press(named("Empty wallet"))
  expect(flattenWallet).not.toHaveBeenCalled()
  expect(document.body.textContent).toContain("This cannot be undone.")
  await press(named("Empty the wallet"))
  expect(flattenWallet).toHaveBeenCalledWith("main")
  expect(named("Edit wallet")).toBeTruthy()
})

it("falls back to the list when the wallet goes away", async () => {
  await draw([main, spare])
  await openWallets()
  await press(labelled("Open Spare wallet details"))
  await draw([main])
  expect(labelled("Open Main wallet details")).not.toBeNull()
  expect(named("Edit wallet")).toBeUndefined()
})
