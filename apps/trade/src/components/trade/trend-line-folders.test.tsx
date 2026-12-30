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
const reset = vi.fn()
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

async function openAlerts() {
  await openSettings()
  await act(async () =>
    document.querySelector<HTMLElement>('[aria-label="Show Alerts"]')?.click()
  )
}

async function openSettings(name = "Trend lines") {
  await act(async () =>
    root.render(
      <TooltipProvider>
        <IndicatorsMenu
          indicators={{ settings, setParam, reset } as unknown as ChartIndicators}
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
      .querySelector<HTMLElement>(`[aria-label="Settings for ${name}"]`)
      ?.click()
  )
}

const back = () =>
  document.querySelector<HTMLElement>('[aria-label^="Back to indicators"]')

describe("an indicator's settings", () => {
  it("take the list's place in the menu, and the arrow brings it back", async () => {
    await openSettings("VWAP")
    expect(document.querySelector('[data-slot="dialog-content"]')).toBeNull()
    expect(document.querySelector('[aria-label="Settings for EMA 20 / 50 / 200"]')).toBeNull()

    await act(async () => back()?.click())
    expect(back()).toBeNull()
    expect(document.activeElement?.getAttribute("aria-label")).toBe(
      "Settings for VWAP"
    )
  })

  it("go back to the list on Escape without closing the menu", async () => {
    await openSettings("Base")
    await act(async () =>
      document.activeElement?.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          cancelable: true,
        })
      )
    )
    expect(
      document.querySelector('[aria-label="Settings for Base"]')
    ).not.toBeNull()
  })

  it.each([
    ["Base", ["Settings", "Visibility"]],
    ["EMA 20 / 50 / 200", ["Lines", "Signals"]],
    ["VWAP", ["Setups", "Lines", "Bands", "Look"]],
  ])("open and fold every card of %s", async (name, titles) => {
    await openSettings(name)
    const arrow = (does: string, title: string) =>
      document.querySelector<HTMLElement>(`[aria-label="${does} ${title}"]`)
    expect(arrow("Hide", titles[0])).not.toBeNull()
    expect(arrow("Show", titles[titles.length - 1])).not.toBeNull()
    for (const title of titles) {
      if (arrow("Show", title)) {
        await act(async () => arrow("Show", title)?.click())
      }
      expect(arrow("Hide", title)).not.toBeNull()
      await act(async () => arrow("Hide", title)?.click())
      expect(arrow("Show", title)).not.toBeNull()
    }
  })

  it("change the chart as they are made", async () => {
    await openSettings("VWAP")
    await act(async () => find("Longer trades")?.click())
    expect(setParam).toHaveBeenCalledWith("vwap", "weekLine", true)
    expect(setParam).toHaveBeenCalledWith("vwap", "arrowLine", "week")
    await act(async () => find("Reset to defaults")?.click())
    expect(reset).toHaveBeenCalledWith("vwap")
  })
})

describe("the folders that send trend line alerts", () => {
  it("lists them under their exchange and saves a pick on the way back", async () => {
    vi.mocked(loadTrendLineCoins).mockResolvedValue(coins)
    await openAlerts()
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
    await act(async () => back()?.click())
    expect(saveTrendLineAlertFolders).toHaveBeenCalledTimes(1)
    expect(saveTrendLineAlertFolders).toHaveBeenCalledWith(["majors", "memes"])
  })

  it("saves a pick by itself once the ticks sit still", async () => {
    vi.useFakeTimers()
    try {
      vi.mocked(loadTrendLineCoins).mockResolvedValue(coins)
      await openAlerts()
      const tick = (name: string) =>
        act(async () =>
          find(name)?.querySelector<HTMLElement>('[role="checkbox"]')?.click()
        )
      await tick("Memes")
      await tick("Majors")
      await act(async () => vi.advanceTimersByTimeAsync(1_000))
      expect(saveTrendLineAlertFolders).toHaveBeenCalledTimes(1)
      expect(saveTrendLineAlertFolders).toHaveBeenCalledWith(["memes"])
    } finally {
      vi.useRealTimers()
    }
  })

  it("waits for a pick's save before it lists the folders again", async () => {
    vi.mocked(loadTrendLineCoins).mockResolvedValue(coins)
    let landed = () => {}
    vi.mocked(saveTrendLineAlertFolders).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          landed = () => resolve({ saved: true })
        })
    )
    await openAlerts()
    await act(async () =>
      find("Memes")?.querySelector<HTMLElement>('[role="checkbox"]')?.click()
    )
    await act(async () => back()?.click())
    expect(loadTrendLineCoins).toHaveBeenCalledTimes(1)
    await act(async () =>
      document
        .querySelector<HTMLElement>('[aria-label="Settings for Trend lines"]')
        ?.click()
    )
    expect(loadTrendLineCoins).toHaveBeenCalledTimes(1)
    await act(async () => landed())
    expect(loadTrendLineCoins).toHaveBeenCalledTimes(2)
  })

  it("empties the picks on a reset", async () => {
    vi.mocked(loadTrendLineCoins).mockResolvedValue(coins)
    await openAlerts()
    await act(async () => find("Reset to defaults")?.click())
    await act(async () => back()?.click())
    expect(saveTrendLineAlertFolders).toHaveBeenCalledWith([])
  })

  it("saves nothing when no pick changed", async () => {
    vi.mocked(loadTrendLineCoins).mockResolvedValue(coins)
    await openAlerts()
    await act(async () => back()?.click())
    expect(saveTrendLineAlertFolders).not.toHaveBeenCalled()
  })

  it("offers to try again when the folders did not load", async () => {
    vi.mocked(loadTrendLineCoins).mockRejectedValueOnce(new Error("down"))
    vi.mocked(loadTrendLineCoins).mockResolvedValueOnce(coins)
    await openAlerts()
    expect(document.body.textContent).toContain("Your folders did not load.")
    await act(async () => find("Try again")?.click())
    expect(document.body.textContent).toContain("Majors")
  })
})
