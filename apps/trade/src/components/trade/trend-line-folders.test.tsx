// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/api/trade/trend-lines", () => ({
  getTrendLineFoldersErrorMessage: () => "not saved",
  getTrendLineFoldersLoadErrorMessage: () => "Your folders did not load.",
  loadTrendLineCoins: vi.fn(),
  saveTrendLineAlertFolders: vi.fn(async () => ({ saved: true })),
}))
vi.mock("@/lib/toast/error-toast", () => ({
  showErrorToast: vi.fn(),
  useErrorToast: vi.fn(),
}))

import { IndicatorsMenu } from "@/components/trade/indicators-menu"
import type { ChartIndicators } from "@/components/trade/use-indicators"
import { TooltipProvider } from "@/components/ui/tooltip"
import {
  loadTrendLineCoins,
  saveTrendLineAlertFolders,
} from "@/lib/api/trade/trend-lines"
import type { MarketKey } from "@/lib/protocols/contracts"
import { defaultIndicatorSettings } from "@/lib/trade/indicators/registry"

const settings = defaultIndicatorSettings()
const setParam = vi.fn()
const coins = {
  folders: [
    {
      id: "majors",
      name: "Majors",
      protocol: "binance" as const,
      network: "mainnet" as const,
      coins: 4,
    },
    {
      id: "memes",
      name: "Memes",
      protocol: "hyperliquid" as const,
      network: "mainnet" as const,
      coins: 9,
    },
  ],
  picked: ["majors"],
  watching: 100,
  wanted: 140,
  notes: ["Too few closed candles on 15m."],
}

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  Object.assign(globalThis, {
    IS_REACT_ACT_ENVIRONMENT: true,
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  })
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.clearAllMocks()
})

const find = (text: string) =>
  [...document.querySelectorAll<HTMLElement>("button, label")].find(
    (one) => one.textContent?.trim().startsWith(text)
  )

async function openSettings() {
  await act(async () =>
    root.render(
      <TooltipProvider>
        <IndicatorsMenu
          indicators={{ settings, setParam } as unknown as ChartIndicators}
          context={{ zone: "UTC", interval: "15m" }}
          marketKey={"binance:mainnet:BTCUSDT" as MarketKey}
        />
      </TooltipProvider>
    )
  )
  await act(async () =>
    host.querySelector<HTMLElement>('[aria-label^="Indicators"]')?.click()
  )
  await act(async () =>
    document
      .querySelector<HTMLElement>('[aria-label="Settings for Trend lines"]')
      ?.click()
  )
}

describe("the folders that send trend line alerts", () => {
  it("lists them under their exchange and saves the picks with the rest", async () => {
    vi.mocked(loadTrendLineCoins).mockResolvedValue(coins)
    await openSettings()
    const text = document.body.textContent
    expect(text).toContain("Trend lines are off on 15m.")
    expect(text).toContain("Too few closed candles on 15m.")
    expect(text).toContain("Binance")
    expect(text).toContain("Hyperliquid")
    expect(text).toContain("Watching 100 of 140 coins.")

    await act(async () =>
      find("Memes")?.querySelector<HTMLElement>('[role="checkbox"]')?.click()
    )
    expect(saveTrendLineAlertFolders).not.toHaveBeenCalled()
    await act(async () => find("Save changes")?.click())
    expect(saveTrendLineAlertFolders).toHaveBeenCalledWith(["majors", "memes"])
  })

  it("saves nothing when no pick changed", async () => {
    vi.mocked(loadTrendLineCoins).mockResolvedValue(coins)
    await openSettings()
    await act(async () => find("Save changes")?.click())
    expect(saveTrendLineAlertFolders).not.toHaveBeenCalled()
  })

  it("offers to try again when the folders did not load", async () => {
    vi.mocked(loadTrendLineCoins).mockRejectedValueOnce(new Error("down"))
    vi.mocked(loadTrendLineCoins).mockResolvedValueOnce(coins)
    await openSettings()
    expect(document.body.textContent).toContain("Your folders did not load.")
    await act(async () => find("Try again")?.click())
    expect(document.body.textContent).toContain("Majors")
  })
})
