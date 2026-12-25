// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@tanstack/react-router", () => ({
  useRouter: () => ({ invalidate: vi.fn() }),
}))
const status = vi.hoisted(() => vi.fn())
vi.mock("@/components/shell/shell-layout", () => ({
  useShellRuntime: () => ({ reportSaveStatus: status }),
}))
vi.mock("@/lib/api/trade/liquidation-warning-settings", () => ({
  getLiquidationWarningLoadErrorMessage: vi.fn(() => "Could not load"),
  getLiquidationWarningSaveErrorMessage: vi.fn(() => "Could not save"),
  loadLiquidationWarningSettings: vi.fn(),
  saveLiquidationWarningSettings: vi.fn(),
}))
vi.mock("@/lib/toast/error-toast", () => ({
  dismissErrorToast: vi.fn(),
  showErrorToast: vi.fn(),
}))

import { LiquidationWarningSettings } from "@/components/workers/liquidation-warning-settings"
import { TooltipProvider } from "@/components/ui/tooltip"
import {
  loadLiquidationWarningSettings,
  saveLiquidationWarningSettings,
} from "@/lib/api/trade/liquidation-warning-settings"
import { showErrorToast } from "@/lib/toast/error-toast"

let host: HTMLDivElement
let root: Root

function enter(input: HTMLInputElement, value: string) {
  const setValue = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value"
  )?.set
  setValue?.call(input, value)
  input.dispatchEvent(new InputEvent("input", { bubbles: true }))
}

// The browser sends no form here: two boxes and no button.
const pressEnter = (input: HTMLInputElement) =>
  act(async () => {
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true })
    )
  })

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

describe("liquidation warning settings", () => {
  it("draws route data without another loading request", async () => {
    await act(async () => {
      root.render(
        <TooltipProvider>
          <LiquidationWarningSettings initialValue={{ usd: 12, pct: null }} />
        </TooltipProvider>
      )
    })

    expect(host.textContent).not.toContain("Reading the liquidation warning")
    expect(
      host.querySelector<HTMLInputElement>("#liquidation-warning-usd")?.value
    ).toBe("12")
    expect(loadLiquidationWarningSettings).not.toHaveBeenCalled()
  })

  it("draws blank as off and saves either distance", async () => {
    vi.mocked(loadLiquidationWarningSettings).mockResolvedValue({
      usd: null,
      pct: 50,
    })
    vi.mocked(saveLiquidationWarningSettings).mockResolvedValue({
      usd: 5.1,
      pct: null,
    })

    await act(async () => {
      root.render(
        <TooltipProvider>
          <LiquidationWarningSettings />
        </TooltipProvider>
      )
    })

    const usd = host.querySelector<HTMLInputElement>("#liquidation-warning-usd")
    const pct = host.querySelector<HTMLInputElement>("#liquidation-warning-pct")
    expect(usd?.value).toBe("")
    expect(pct?.value).toBe("50")
    expect(host.textContent).toContain(
      "Leave both blank to switch off the account default"
    )

    expect(host.querySelector("button")).toBeNull()
    await act(async () => enter(usd!, "5.1"))
    await act(async () => enter(pct!, ""))
    await pressEnter(pct!)

    expect(saveLiquidationWarningSettings).toHaveBeenCalledExactlyOnceWith({
      usd: 5.1,
      pct: null,
    })
  })

  it("refuses more than 100 out of 100", async () => {
    vi.mocked(loadLiquidationWarningSettings).mockResolvedValue({
      usd: null,
      pct: null,
    })
    await act(async () => {
      root.render(
        <TooltipProvider>
          <LiquidationWarningSettings />
        </TooltipProvider>
      )
    })
    const pct = host.querySelector<HTMLInputElement>(
      "#liquidation-warning-pct"
    )!
    await act(async () => enter(pct, "101"))
    expect(pct.getAttribute("aria-invalid")).toBe("true")
    expect(showErrorToast).not.toHaveBeenCalled()
    await pressEnter(pct)

    expect(saveLiquidationWarningSettings).not.toHaveBeenCalled()
    expect(showErrorToast).toHaveBeenCalledWith(
      "Enter positive amounts. Out of 100 cannot be above 100."
    )
    expect(pct.value).toBe("101")
  })

  it("saves a good distance beside a wrong one, which keeps its last saved number", async () => {
    vi.mocked(saveLiquidationWarningSettings).mockResolvedValue({
      usd: 20,
      pct: 50,
    })
    await act(async () => {
      root.render(
        <TooltipProvider>
          <LiquidationWarningSettings initialValue={{ usd: 12, pct: 50 }} />
        </TooltipProvider>
      )
    })
    const box = (name: string) =>
      host.querySelector<HTMLInputElement>(`#liquidation-warning-${name}`)!
    await act(async () => enter(box("pct"), "500"))
    await act(async () => enter(box("usd"), "20"))
    await act(async () => {
      box("usd").focus()
      box("usd").blur()
    })
    expect(saveLiquidationWarningSettings).toHaveBeenCalledExactlyOnceWith({
      usd: 20,
      pct: 50,
    })
    expect(box("pct").value).toBe("500")
    expect(box("pct").getAttribute("aria-invalid")).toBe("true")

    // Put back to what the account already holds, it is not sent again.
    await act(async () => enter(box("pct"), "50"))
    await pressEnter(box("pct"))
    expect(box("pct").getAttribute("aria-invalid")).toBeNull()
    expect(saveLiquidationWarningSettings).toHaveBeenCalledOnce()
  })

  it("offers to try the load again after a failure", async () => {
    vi.mocked(loadLiquidationWarningSettings)
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ usd: 12, pct: null })

    await act(async () => {
      root.render(
        <TooltipProvider>
          <LiquidationWarningSettings />
        </TooltipProvider>
      )
    })

    expect(host.textContent).toContain(
      "The liquidation warning could not be loaded."
    )
    expect(showErrorToast).toHaveBeenCalledWith("Could not load")

    await act(async () => {
      host.querySelector<HTMLButtonElement>("button")!.click()
    })

    expect(loadLiquidationWarningSettings).toHaveBeenCalledTimes(2)
    expect(
      host.querySelector<HTMLInputElement>("#liquidation-warning-usd")?.value
    ).toBe("12")
  })
})
