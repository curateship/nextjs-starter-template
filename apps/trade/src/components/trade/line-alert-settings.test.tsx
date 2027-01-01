// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({
  load: vi.fn<() => Promise<boolean>>(),
  save: vi.fn<(paused: boolean) => Promise<boolean>>(),
}))
const toasts = vi.hoisted(() => ({ success: vi.fn(), warning: vi.fn() }))
const errors = vi.hoisted(() => ({ show: vi.fn() }))

vi.mock("@/lib/api/trade/line-alert-settings", () => ({
  getLineAlertsPausedLoadErrorMessage: vi.fn(() => "Could not load"),
  getLineAlertsPausedSaveErrorMessage: vi.fn(() => "Could not save"),
  loadLineAlertsPausedSetting: api.load,
  saveLineAlertsPausedSetting: api.save,
}))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: errors.show }))
vi.mock("sonner", () => ({ toast: toasts }))

import { LineAlertRow } from "@/components/trade/line-alert-settings"
import { pickAnswer, settingRow } from "@/components/trade/setting-rows-for-tests"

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

const reads = () => settingRow("Line alerts").getAttribute("aria-label")

describe("the master switch for line alerts", () => {
  it("reads on for an account that is not paused, and pauses on one pick", async () => {
    api.load.mockResolvedValue(false)
    api.save.mockResolvedValue(true)
    await act(async () => root.render(<LineAlertRow />))
    expect(reads()).toBe("Line alerts, On")

    await pickAnswer("Line alerts", "Off")
    expect(api.save).toHaveBeenCalledWith(true)
    expect(reads()).toBe("Line alerts, Off")
    // The row is the answer; nothing pops up (Tyler, 10 Nov 2026).
    expect(toasts.success).not.toHaveBeenCalled()
  })

  it("reads off for a paused account and switches the alerts back on", async () => {
    api.load.mockResolvedValue(true)
    api.save.mockResolvedValue(false)
    await act(async () => root.render(<LineAlertRow />))
    expect(reads()).toBe("Line alerts, Off")

    await pickAnswer("Line alerts", "On")
    expect(api.save).toHaveBeenCalledWith(false)
    expect(reads()).toBe("Line alerts, On")
    expect(toasts.success).not.toHaveBeenCalled()
  })

  it("puts the answer back and says why when the save is refused", async () => {
    api.load.mockResolvedValue(false)
    api.save.mockRejectedValue(new Error("nope"))
    await act(async () => root.render(<LineAlertRow />))

    await pickAnswer("Line alerts", "Off")
    expect(reads()).toBe("Line alerts, On")
    expect(errors.show).toHaveBeenCalledWith("Could not save")
  })

  it("offers another go when the setting cannot be read", async () => {
    api.load.mockRejectedValueOnce(new Error("nope"))
    await act(async () => root.render(<LineAlertRow />))
    expect(reads()).toBe("Line alerts, Try again")
    expect(errors.show).toHaveBeenCalledWith("Could not load")

    api.load.mockResolvedValue(true)
    await act(async () => {
      settingRow("Line alerts").click()
    })
    expect(reads()).toBe("Line alerts, Off")
  })
})
