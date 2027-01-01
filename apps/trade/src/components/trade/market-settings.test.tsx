// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const invalidate = vi.hoisted(() => vi.fn())
const status = vi.hoisted(() => vi.fn())
vi.mock("@tanstack/react-router", () => ({
  useRouter: () => ({ invalidate }),
}))
vi.mock("@/components/shell/shell-layout", () => ({
  useShellRuntime: () => ({ reportSaveStatus: status }),
}))
vi.mock("@/lib/api/trade/market-settings", () => ({
  getMarketSettingsLoadErrorMessage: vi.fn(() => "Could not load"),
  getMarketSettingsSaveErrorMessage: vi.fn(() => "Could not save"),
  loadMarketSettings: vi.fn(),
  saveMarketSettings: vi.fn(),
}))
vi.mock("@/lib/toast/error-toast", () => ({
  dismissErrorToast: vi.fn(),
  showErrorToast: vi.fn(),
  useErrorToast: vi.fn(),
}))

import { MinimumVolumeRow } from "@/components/trade/market-settings"
import { settingRow } from "@/components/trade/setting-rows-for-tests"
import { MinimumVolume } from "@/components/trade/minimum-volume"
import { TooltipProvider } from "@/components/ui/tooltip"
import {
  loadMarketSettings,
  saveMarketSettings,
} from "@/lib/api/trade/market-settings"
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
  vi.useRealTimers()
  vi.clearAllMocks()
})

describe("market settings", () => {
  it("reads the number on its row, offers another go when it can't, and says the new one once saved", async () => {
    vi.mocked(loadMarketSettings)
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ minimumVolumeUsd: 1_000_000 })
    await act(async () =>
      root.render(
        <TooltipProvider>
          <MinimumVolumeRow />
        </TooltipProvider>
      )
    )
    const row = () => settingRow("Minimum volume")
    expect(row().getAttribute("aria-label")).toBe("Minimum volume, Try again")
    await act(async () => row().click())
    expect(row().getAttribute("aria-label")).toBe("Minimum volume, $1.00m")
    await act(async () => row().click())
    const typed = document.querySelector<HTMLInputElement>("#minimum-market-volume")!
    expect(typed.value).toBe("1000000")
    vi.mocked(saveMarketSettings).mockResolvedValue({ minimumVolumeUsd: 0 })
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(typed, "0")
      typed.dispatchEvent(new InputEvent("input", { bubbles: true }))
    })
    await act(async () => typed.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))
    expect(saveMarketSettings).toHaveBeenCalledExactlyOnceWith(0)
    expect(row().getAttribute("aria-label")).toBe("Minimum volume, None")
  })

  const box = () =>
    host.querySelector<HTMLInputElement>("#minimum-market-volume")!
  async function draw(minimumMarketVolumeUsd = 1_000_000) {
    await act(async () =>
      root.render(
        <TooltipProvider>
          <MinimumVolume saved={minimumMarketVolumeUsd} />
        </TooltipProvider>
      )
    )
  }
  async function type(value: string) {
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )!.set!.call(box(), value)
      box().dispatchEvent(new InputEvent("input", { bubbles: true }))
    })
  }
  const enter = () =>
    act(async () => {
      box().dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true })
      )
    })
  const leaveBox = () =>
    act(async () => {
      box().focus()
      box().blur()
    })
  const wait = (ms: number) =>
    act(async () => void (await vi.advanceTimersByTimeAsync(ms)))

  it("saves by itself 700ms after the last edit, with no button", async () => {
    vi.useFakeTimers()
    vi.mocked(saveMarketSettings).mockResolvedValue({ minimumVolumeUsd: 0 })
    await draw()
    expect(host.querySelector("button[type=submit]")).toBeNull()
    expect(host.textContent).not.toContain("Save changes")

    await type("5")
    await wait(600)
    await type("5000000")
    await wait(699)
    expect(saveMarketSettings).not.toHaveBeenCalled()
    await wait(1)
    expect(saveMarketSettings).toHaveBeenCalledExactlyOnceWith(5_000_000)
    expect(status).toHaveBeenLastCalledWith("saved")
    // The market lists follow at once, and the box keeps what was typed.
    expect(invalidate).toHaveBeenCalledOnce()
    expect(box().value).toBe("5000000")
  })

  it("saves at once on Enter and on leaving the box, and never the same number twice", async () => {
    vi.useFakeTimers()
    vi.mocked(saveMarketSettings).mockResolvedValue({ minimumVolumeUsd: 0 })
    await draw()
    await leaveBox()
    await enter()
    expect(saveMarketSettings).not.toHaveBeenCalled()

    await type("2000000")
    await enter()
    expect(saveMarketSettings).toHaveBeenLastCalledWith(2_000_000)
    await leaveBox()
    await wait(1000)
    expect(saveMarketSettings).toHaveBeenCalledOnce()

    await type("")
    await leaveBox()
    expect(saveMarketSettings).toHaveBeenLastCalledWith(0)
    expect(box().value).toBe("0")
  })

  it("marks a wrong number, never sends it, and drops the edit before it", async () => {
    vi.useFakeTimers()
    await draw()
    await type("7")
    await type("-7")
    expect(box().getAttribute("aria-invalid")).toBe("true")
    await wait(1000)
    await enter()
    expect(saveMarketSettings).not.toHaveBeenCalled()
    expect(showErrorToast).toHaveBeenCalledWith(
      "Enter a dollar amount of zero or more."
    )
    expect(box().value).toBe("-7")
  })

  it("holds a newer number until the first save answers, so the last one stays", async () => {
    const answers: (() => void)[] = []
    vi.mocked(saveMarketSettings).mockImplementation(
      () =>
        new Promise((resolve) =>
          answers.push(() => resolve({ minimumVolumeUsd: 0 }))
        )
    )
    await draw()
    for (const value of ["5", "50", "500"]) {
      await type(value)
      await enter()
    }
    expect(vi.mocked(saveMarketSettings).mock.calls).toEqual([[5]])
    await act(async () => answers[0]())
    // One save at a time, each sending the number as it stands when its turn
    // comes: 50 was typed over before then, so it is never sent.
    expect(vi.mocked(saveMarketSettings).mock.calls).toEqual([[5], [500]])
    await act(async () => answers[1]())
    expect(vi.mocked(saveMarketSettings).mock.calls).toEqual([[5], [500]])
  })

  it("never puts an older number back when a wrong one follows a save on its way", async () => {
    vi.useFakeTimers()
    let answer = () => {}
    vi.mocked(saveMarketSettings).mockImplementation(
      () =>
        new Promise((resolve) => {
          answer = () => resolve({ minimumVolumeUsd: 7 })
        })
    )
    await draw()
    await type("7")
    await enter()
    await type("-7")
    await act(async () => answer())
    await wait(1000)
    expect(saveMarketSettings).toHaveBeenCalledExactlyOnceWith(7)
  })

  it("keeps the number after a refusal, says why, and Enter tries again", async () => {
    vi.mocked(saveMarketSettings)
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ minimumVolumeUsd: 9 })
    await draw()
    await type("9")
    await enter()
    expect(showErrorToast).toHaveBeenCalledWith("Could not save")
    expect(status).toHaveBeenLastCalledWith("idle")
    expect(box().value).toBe("9")
    await enter()
    expect(saveMarketSettings).toHaveBeenCalledTimes(2)
  })

  it("sends an edit still waiting when the tab is left", async () => {
    vi.useFakeTimers()
    vi.mocked(saveMarketSettings).mockResolvedValue({ minimumVolumeUsd: 3 })
    await draw()
    await type("3")
    await act(async () => root.render(null))
    expect(saveMarketSettings).toHaveBeenCalledExactlyOnceWith(3)
  })

  it("takes a newer number from the account only while nothing has been typed", async () => {
    await draw(1)
    await draw(2)
    expect(box().value).toBe("2")
    // The number it opened with is a change now, so it is sent.
    vi.mocked(saveMarketSettings).mockResolvedValue({ minimumVolumeUsd: 1 })
    await type("1")
    await enter()
    expect(saveMarketSettings).toHaveBeenCalledExactlyOnceWith(1)
    await type("30")
    await draw(4)
    expect(box().value).toBe("30")
  })
})
