// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/api/trade/workers", () => ({
  changeRealMoneySwitch: vi.fn(),
  changeWorkerSwitch: vi.fn(),
  getWorkersErrorMessage: vi.fn(() => "Could not reach the engine"),
  loadWorkers: vi.fn(),
  restartWorker: vi.fn(),
}))
vi.mock("@/lib/api/trade/quick-order", () => ({
  saveRememberedOrderStyle: vi.fn(),
}))
vi.mock("@/lib/api/trade/trading-engine-settings", () => ({
  loadTradingEngineSettingsPage: vi.fn(),
  getTradingEngineSettingsErrorMessage: () => "Could not read the engine",
}))
vi.mock("@/lib/toast/error-toast", () => ({
  showErrorToast: vi.fn(),
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }))
vi.mock("@/components/workers/liquidation-warning-settings", () => ({
  LiquidationWarningRow: () => null,
}))
vi.mock("@/components/workers/aster-margin-settings", () => ({
  AsterMarginRows: () => null,
}))

import { pickAnswer, settingRow } from "@/components/trade/setting-rows-for-tests"
import { TradingEngineView } from "@/components/workers/workers-settings"
import { TooltipProvider } from "@/components/ui/tooltip"
import {
  changeRealMoneySwitch,
  changeWorkerSwitch,
  loadWorkers,
} from "@/lib/api/trade/workers"
import { saveRememberedOrderStyle } from "@/lib/api/trade/quick-order"
import { loadTradingEngineSettingsPage } from "@/lib/api/trade/trading-engine-settings"
import type { WorkersDashboard } from "@/lib/trade/workers"

/** Opens the view on what the engine says. */
async function open(data: WorkersDashboard) {
  vi.mocked(loadWorkers).mockResolvedValue(data)
  vi.mocked(loadTradingEngineSettingsPage).mockResolvedValue({
    workers: data,
    liquidationWarning: { usd: null, pct: null },
    asterMargins: [],
    orderStyle: "rest",
  })
  await act(async () =>
    root.render(
      <TooltipProvider>
        <TradingEngineView onLeave={() => {}} />
      </TooltipProvider>
    )
  )
}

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
  vi.useRealTimers()
})

const reads = (label: string) => settingRow(label).getAttribute("aria-label")
const button = (label: string) =>
  [...document.querySelectorAll("button")].find((one) => one.textContent === label)
const openStatus = () => act(async () => settingRow("Status").click())

const worker = (over: Partial<WorkersDashboard["workers"][number]> = {}): WorkersDashboard["workers"][number] => ({
  kind: "ladders",
  label: "Trading engine",
  description: "Works ladders",
  state: "running",
  enabled: true,
  paused: false,
  restartRequested: false,
  online: true,
  copies: 1,
  role: "leader",
  startedAt: "2026-09-05T10:00:00.000Z",
  lastSeenAt: "2026-09-05T12:00:00.000Z",
  activity: "Working",
  latestError: null,
  latestErrorAt: null,
  host: "engine",
  figures: [],
  ...over,
})
const dashboard = (
  over: Parameters<typeof worker>[0] = {},
  realMoney = { masterAllowed: true, enabled: false }
): WorkersDashboard => ({
  checkedAt: "2026-09-05T12:00:00.000Z",
  canControl: true,
  realMoney,
  workers: [worker(over)],
})

describe("how the engine stands", () => {
  it("says so in red on its own row, with what it means in the row's box", async () => {
    await open(dashboard({ state: "offline", lastSeenAt: null, startedAt: null }))
    expect(reads("Status")).toBe("Status, Not running")
    expect(host.querySelector(".bg-destructive")).not.toBeNull()
    expect(host.textContent).not.toContain("The engine has never run.")
    await openStatus()
    expect(document.body.textContent).toContain("No rung will buy and no stop will fire until the engine starts.")
  })

  it("needs a look while a price feed is down, and names it", async () => {
    await open(dashboard({ figures: [{ label: "Prices", value: "Hyperliquid: live · Aster: reconnecting" }] }))
    expect(reads("Status")).toBe("Status, Running, needs a look")
    await openStatus()
    expect(document.body.textContent).toContain("Aster prices are not live.")
  })

  it("never asks for a look at an engine that was switched off", async () => {
    await open(dashboard({ state: "off", enabled: false, latestError: "Connection refused", latestErrorAt: "2026-09-05T11:59:00.000Z" }))
    expect(reads("Status")).toBe("Status, Switched off")
  })

  it("dismisses one error but shows the same words on a later failure", async () => {
    vi.useFakeTimers()
    const failing = { latestError: "Connection refused", latestErrorAt: "2026-09-05T11:59:00.000Z" }
    await open(dashboard(failing))
    await openStatus()
    expect(document.body.textContent).toContain("Last error: Connection refused")
    await act(async () => button("Dismiss")!.click())
    expect(document.body.textContent).not.toContain("Last error")
    await act(async () => void (await vi.advanceTimersByTimeAsync(5_000)))
    expect(reads("Status")).toBe("Status, Running")
    vi.mocked(loadWorkers).mockResolvedValue(dashboard({ ...failing, latestErrorAt: "2026-09-05T12:01:00.000Z" }))
    await act(async () => void (await vi.advanceTimersByTimeAsync(5_000)))
    expect(reads("Status")).toBe("Status, Running, needs a look")
  })

  it("keeps the build and the price feeds under Details", async () => {
    await open(
      dashboard({
        figures: [
          { label: "Build", value: "built 2026-09-04 12:55 UTC (abc1234)" },
          { label: "Prices", value: "Not reported" },
        ],
      })
    )
    // The build the copy runs, so a container left on an old build is read
    // here rather than guessed at.
    expect(host.textContent).toContain("built 2026-09-04 12:55 UTC (abc1234)")
    expect(host.textContent?.match(/Not reported/g)).toHaveLength(1)
  })
})

describe("the risky switches ask first", () => {
  it("asks before switching the engine off, and Cancel changes nothing", async () => {
    await open(dashboard())
    await pickAnswer("Engine", "Off")
    expect(document.body.textContent).toContain("Switch the engine off?")
    expect(changeWorkerSwitch).not.toHaveBeenCalled()
    // Neither answer has the keyboard, so a stray Enter switches nothing off.
    for (const answer of ["Cancel", "Switch off"]) expect(document.activeElement).not.toBe(button(answer))
    await act(async () => button("Cancel")!.click())
    expect(changeWorkerSwitch).not.toHaveBeenCalled()
    expect(reads("Engine")).toBe("Engine, On")
    expect(document.body.textContent).not.toContain("Switch the engine off?")
  })

  it("pauses trading only once the question is confirmed", async () => {
    await open(dashboard())
    vi.mocked(changeWorkerSwitch).mockResolvedValue(dashboard({ paused: true, state: "paused" }))
    await pickAnswer("Trading", "Off")
    expect(changeWorkerSwitch).not.toHaveBeenCalled()
    await act(async () => button("Pause trading")!.click())
    expect(changeWorkerSwitch).toHaveBeenCalledWith({ kind: "ladders", change: { paused: true } })
    expect(document.body.textContent).not.toContain("Pause trading?")
    expect(reads("Trading")).toBe("Trading, Off")
  })

  it("switches trading back on without asking", async () => {
    await open(dashboard({ paused: true }))
    vi.mocked(changeWorkerSwitch).mockResolvedValue(dashboard())
    await pickAnswer("Trading", "On")
    expect(changeWorkerSwitch).toHaveBeenCalledWith({ kind: "ladders", change: { paused: false } })
    expect(button("Cancel")).toBeUndefined()
  })

  it("asks before real money goes on, never before it goes off", async () => {
    await open(dashboard())
    vi.mocked(changeRealMoneySwitch).mockResolvedValue(dashboard({}, { masterAllowed: true, enabled: true }))
    await pickAnswer("Real money", "On")
    expect(changeRealMoneySwitch).not.toHaveBeenCalled()
    await act(async () => button("Switch on")!.click())
    expect(changeRealMoneySwitch).toHaveBeenCalledWith(true)
    await pickAnswer("Real money", "Off")
    expect(changeRealMoneySwitch).toHaveBeenLastCalledWith(false)
    expect(button("Cancel")).toBeUndefined()
  })

  it("offers no answer while the server has locked real money off", async () => {
    await open(dashboard({}, { masterAllowed: false, enabled: false }))
    expect(host.textContent).toContain("Locked off")
    expect(() => settingRow("Real money")).toThrow()
  })

  it("saves how a plain order waits", async () => {
    await open(dashboard())
    vi.mocked(saveRememberedOrderStyle).mockResolvedValue(undefined as never)
    await pickAnswer("Plain orders", "Watched by the engine")
    expect(saveRememberedOrderStyle).toHaveBeenCalledWith("watch")
    expect(reads("Plain orders")).toBe("Plain orders, Watched")
  })
})
