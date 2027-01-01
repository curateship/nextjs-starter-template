// @vitest-environment jsdom

import { act, useState } from "react"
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
  getLiquidationWarningSaveErrorMessage: vi.fn(() => "Could not save"),
  saveLiquidationWarningSettings: vi.fn(),
}))
vi.mock("@/lib/toast/error-toast", () => ({
  dismissErrorToast: vi.fn(),
  showErrorToast: vi.fn(),
}))

import { settingRow } from "@/components/trade/setting-rows-for-tests"
import { LiquidationWarningRow } from "@/components/workers/liquidation-warning-settings"
import { TooltipProvider } from "@/components/ui/tooltip"
import { saveLiquidationWarningSettings } from "@/lib/api/trade/liquidation-warning-settings"
import type { LiquidationWarning } from "@/lib/trade/liquidation-warning"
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

/** The row with its small box open, keeping what it saves as the page does. */
async function open(start: LiquidationWarning) {
  function Page() {
    const [saved, setSaved] = useState(start)
    return <LiquidationWarningRow saved={saved} onSaved={setSaved} />
  }
  await act(async () =>
    root.render(
      <TooltipProvider>
        <Page />
      </TooltipProvider>
    )
  )
  await act(async () => settingRow("Liquidation warning").click())
}
const box = (name: string) => document.querySelector<HTMLInputElement>(`#liquidation-warning-${name}`)!
const reads = () => settingRow("Liquidation warning").getAttribute("aria-label")

describe("the liquidation warning", () => {
  it("draws blank as off, saves either distance and says them on its row", async () => {
    vi.mocked(saveLiquidationWarningSettings).mockResolvedValue({ usd: 5.1, pct: null })
    await open({ usd: null, pct: 50 })
    expect(reads()).toBe("Liquidation warning, 50 of 100")
    expect(box("usd").value).toBe("")
    expect(box("pct").value).toBe("50")
    expect(host.textContent).toContain("Leave both blank to switch it off")

    await act(async () => enter(box("usd"), "5.1"))
    await act(async () => enter(box("pct"), ""))
    await pressEnter(box("pct"))
    expect(saveLiquidationWarningSettings).toHaveBeenCalledExactlyOnceWith({ usd: 5.1, pct: null })
    expect(reads()).toBe("Liquidation warning, $5.1")
  })

  it("says both distances, or Off", async () => {
    await open({ usd: 1_000, pct: 5 })
    expect(reads()).toBe("Liquidation warning, $1,000 or 5 of 100")
    await act(async () => root.unmount())
    root = createRoot(host)
    await open({ usd: null, pct: null })
    expect(reads()).toBe("Liquidation warning, Off")
  })

  it("refuses more than 100 out of 100", async () => {
    await open({ usd: null, pct: null })
    await act(async () => enter(box("pct"), "101"))
    expect(box("pct").getAttribute("aria-invalid")).toBe("true")
    expect(showErrorToast).not.toHaveBeenCalled()
    await pressEnter(box("pct"))
    expect(saveLiquidationWarningSettings).not.toHaveBeenCalled()
    expect(showErrorToast).toHaveBeenCalledWith("Enter positive amounts. Out of 100 cannot be above 100.")
    expect(box("pct").value).toBe("101")
  })

  it("saves what was typed when the box is closed", async () => {
    vi.mocked(saveLiquidationWarningSettings).mockResolvedValue({ usd: 30, pct: null })
    await open({ usd: null, pct: null })
    await act(async () => box("usd").focus())
    await act(async () => enter(box("usd"), "30"))
    await act(async () => settingRow("Liquidation warning").click())
    expect(saveLiquidationWarningSettings).toHaveBeenCalledExactlyOnceWith({ usd: 30, pct: null })
    expect(reads()).toBe("Liquidation warning, $30")
  })

  it("saves a good distance beside a wrong one, which keeps its last saved number", async () => {
    vi.mocked(saveLiquidationWarningSettings).mockResolvedValue({
      usd: 20,
      pct: 50,
    })
    await open({ usd: 12, pct: 50 })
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
})
