// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/api/trade/aster-margin-mode", () => ({
  getAsterMarginModeLoadErrorMessage: vi.fn(() => "Could not load"),
  getAsterMarginModeSaveErrorMessage: vi.fn(() => "Could not save"),
  loadAsterMarginModes: vi.fn(),
  saveAsterMarginMode: vi.fn(),
}))
vi.mock("@/lib/toast/error-toast", () => ({
  showErrorToast: vi.fn(),
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }))

import { pickAnswer, settingRow } from "@/components/trade/setting-rows-for-tests"
import { AsterMarginRows } from "@/components/workers/aster-margin-settings"
import { TooltipProvider } from "@/components/ui/tooltip"
import {
  loadAsterMarginModes,
  saveAsterMarginMode,
} from "@/lib/api/trade/aster-margin-mode"
import { showErrorToast } from "@/lib/toast/error-toast"

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.clearAllMocks()
})

const reads = () => settingRow("Aster margin").getAttribute("aria-label")

describe("Aster margin settings", () => {
  it("names each wallet once there are two", async () => {
    vi.mocked(loadAsterMarginModes).mockReturnValue(new Promise(() => {}))
    await act(async () =>
      root.render(
        <TooltipProvider>
          <AsterMarginRows
            initialWallets={[
              { walletId: "one", label: "Main", mode: "cross" },
              { walletId: "two", label: "Spare", mode: "isolated" },
            ]}
          />
        </TooltipProvider>
      )
    )
    expect(settingRow("Aster, Main").getAttribute("aria-label")).toBe("Aster, Main, Cross")
    expect(settingRow("Aster, Spare").getAttribute("aria-label")).toBe("Aster, Spare, Isolated")
  })

  it("draws the remembered mode while Aster is checked", async () => {
    vi.mocked(loadAsterMarginModes).mockReturnValue(new Promise(() => {}))

    await act(async () =>
      root.render(
        <TooltipProvider>
          <AsterMarginRows
            initialWallets={[
              { walletId: "wallet-1", label: "Aster live", mode: "cross" },
            ]}
          />
        </TooltipProvider>
      )
    )

    expect(reads()).toBe("Aster margin, Cross")
  })

  it("shows the exchange mode and saves a new choice", async () => {
    vi.mocked(loadAsterMarginModes).mockResolvedValue([
      { walletId: "wallet-1", label: "Aster live", mode: "cross" },
    ])
    vi.mocked(saveAsterMarginMode).mockResolvedValue({
      walletId: "wallet-1",
      label: "Aster live",
      mode: "isolated",
    })

    await act(async () =>
      root.render(
        <TooltipProvider>
          <AsterMarginRows />
        </TooltipProvider>
      )
    )

    expect(reads()).toBe("Aster margin, Cross")
    expect(host.textContent).toContain("Isolated uses USDT only")
    expect(host.textContent).toContain("USDC")

    await pickAnswer("Aster margin", "Isolated")

    expect(saveAsterMarginMode).toHaveBeenCalledWith("wallet-1", "isolated")
    expect(reads()).toBe("Aster margin, Isolated")
  })

  it("restores the previous choice when Aster refuses the change", async () => {
    vi.mocked(loadAsterMarginModes).mockResolvedValue([
      { walletId: "wallet-1", label: "Aster live", mode: "isolated" },
    ])
    vi.mocked(saveAsterMarginMode).mockRejectedValue(
      new Error("LIVE_MARGIN_MODE")
    )

    await act(async () =>
      root.render(
        <TooltipProvider>
          <AsterMarginRows />
        </TooltipProvider>
      )
    )
    await pickAnswer("Aster margin", "Cross")

    expect(reads()).toBe("Aster margin, Isolated")
    expect(showErrorToast).toHaveBeenCalledWith("Could not save")
  })

  it("offers to try the load again after a failure", async () => {
    vi.mocked(loadAsterMarginModes)
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce([])

    await act(async () =>
      root.render(
        <TooltipProvider>
          <AsterMarginRows />
        </TooltipProvider>
      )
    )
    expect(reads()).toBe("Aster margin, Try again")

    await act(async () => settingRow("Aster margin").click())

    expect(loadAsterMarginModes).toHaveBeenCalledTimes(2)
    expect(host.textContent).toContain(
      "Connect and switch on an Aster mainnet wallet to choose its margin mode."
    )
  })
})
