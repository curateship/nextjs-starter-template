// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"
import GoalHeader from "@/components/trade/goal-header"
import GoalSettings from "@/components/trade/goal-settings"
import { TooltipProvider } from "@/components/ui/tooltip"
import { loadDailyGoal, saveGoalSetting } from "@/lib/api/trade/goal"
import { DEFAULT_GOAL } from "@/lib/trade/goal"
import { MADE_MONEY } from "@/lib/trade/money-tone"

vi.mock("@/lib/api/trade/goal", () => ({
  loadDailyGoal: vi.fn(),
  loadGoalWallets: vi.fn(async () => ({ walletsWorth: 24000 })),
  saveGoalSetting: vi.fn(async () => ({ saved: true })),
  getGoalSaveErrorMessage: () => "Not saved",
}))
vi.mock("@/components/trade/trade-settings-context", () => ({
  useTradeSettingsBootstrap: () => ({
    goal: { on: false, mode: "percent", percent: 0.1, dollars: 25 },
  }),
}))
vi.mock("@/app/page-title", () => ({ useTradePageTitle: () => {} }))
vi.mock("@/lib/trade/hide-pnl", () => ({ useHiddenPnlClass: () => undefined }))

// A failed refresh keeps the figures it last had rather than blanking the
// button to dashes (Tyler, 29 Sep 2026). The spoken name says the read failed,
// and the panel behind the button offers Try again.
it("colours $8/$24 as profit and keeps it when the next read fails", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.useFakeTimers()
  const host = document.createElement("div")
  document.body.append(host)
  const root = createRoot(host)
  vi.mocked(loadDailyGoal).mockResolvedValue({
    goal: { ...DEFAULT_GOAL, on: true },
    progress: {
      made: 8,
      target: 24,
      walletsWorth: 24000,
      openProfit: 0,
      missingVenues: [],
      unpricedFills: 0,
    },
  })
  try {
    await act(async () => root.render(<GoalHeader />))
    expect(host.querySelector("button span")?.textContent).toBe("$8/$24")
    for (const name of MADE_MONEY.split(" "))
      expect(host.querySelector("button span")?.classList.contains(name)).toBe(
        true
      )
    vi.mocked(loadDailyGoal).mockRejectedValue(new Error("Unavailable"))
    await act(async () => vi.advanceTimersByTimeAsync(15_000))
    expect(host.querySelector("button")?.getAttribute("aria-label")).toBe(
      "Today's goal could not be read"
    )
    expect(host.querySelector("button span")?.textContent).toBe("$8/$24")
    for (const name of MADE_MONEY.split(" "))
      expect(host.querySelector("button span")?.classList.contains(name)).toBe(
        true
      )
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.useRealTimers()
  }
})

it("sets the goal from the button, and Settings, Goals shows the same goal", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  vi.useFakeTimers()
  const host = document.createElement("div")
  document.body.append(host)
  const root = createRoot(host)
  const progress = {
    made: null,
    target: null,
    walletsWorth: null,
    openProfit: null,
    missingVenues: [],
    unpricedFills: 0,
  }
  vi.mocked(loadDailyGoal).mockResolvedValue({ goal: DEFAULT_GOAL, progress })
  const type = (input: HTMLInputElement, value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )!.set!.call(input, value)
      input.dispatchEvent(new InputEvent("input", { bubbles: true }))
    })
  try {
    await act(async () =>
      root.render(
        <TooltipProvider>
          <GoalHeader />
          <main>
            <GoalSettings />
          </main>
        </TooltipProvider>
      )
    )
    await act(async () =>
      host
        .querySelector<HTMLElement>('[aria-label="Set today\'s goal"]')!
        .click()
    )
    const box = document.querySelector('[data-slot="popover-content"]')!
    expect(box.textContent).toContain("Today that is $24.")
    await act(async () =>
      box.querySelector<HTMLElement>('[role="switch"]')!.click()
    )
    // Typed digit by digit, saved once.
    const amount = box.querySelector<HTMLInputElement>(
      'input[inputmode="decimal"]'
    )!
    await type(amount, "0")
    await type(amount, "0.2")
    const settings = host.querySelector("main")!
    expect(
      settings.querySelector("#goal-on")?.getAttribute("aria-checked")
    ).toBe("true")
    expect(
      settings.querySelector<HTMLInputElement>('input[inputmode="decimal"]')
        ?.value
    ).toBe("0.2")

    // An answer about the goal before the change is not put back over it.
    vi.mocked(loadDailyGoal).mockResolvedValue({
      goal: { ...DEFAULT_GOAL, on: true, percent: 0.2 },
      progress: { ...progress, made: 8, target: 48, walletsWorth: 24000 },
    })
    await act(async () => vi.advanceTimersByTimeAsync(600))
    expect(saveGoalSetting).toHaveBeenCalledOnce()
    expect(saveGoalSetting).toHaveBeenCalledWith({
      ...DEFAULT_GOAL,
      on: true,
      percent: 0.2,
    })
    expect(host.querySelector("button span")?.textContent).toBe("$8/$48")
    // The figures come in on top and the settings stay open under the hand.
    expect(box.textContent).toContain("Still to go")
    expect(document.body.contains(amount)).toBe(true)
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  }
})
