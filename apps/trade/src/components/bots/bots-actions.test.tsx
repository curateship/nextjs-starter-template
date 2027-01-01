// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { beforeEach, afterEach, it, expect, vi } from "vitest"

import { backtestActions, botActions, BOT_STILL_ON } from "./bots-actions"
import type { RecordAction } from "@/components/shared/record-footer"
import { pauseFlow, stopFlow } from "@/lib/api/trade/flow-trading"
import { getRecipe, runRecipe } from "@/lib/api/trade/recipes"
import { showErrorToast } from "@/lib/toast/error-toast"
import type { FlowRunReport } from "@/lib/api/trade/flow-runs"

vi.mock("@/lib/api/trade/flow-trading", () => ({ pauseFlow: vi.fn(), stopFlow: vi.fn() }))
vi.mock("@/lib/api/trade/recipes", () => ({
  getRecipe: vi.fn(),
  runRecipe: vi.fn(),
  getRecipeErrorMessage: () => "Could not read the recipe.",
}))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn() }))

const head: FlowRunReport["head"] = {
  id: "old-run",
  automationId: "recipe",
  automationName: "Recipe",
  walletId: "wallet",
  walletLabel: "Practice",
  real: false,
  venue: "Hyperliquid",
  status: "running",
  paused: false,
  holding: false,
  capUsd: 100,
  coins: 1,
  working: 0,
  startedAt: 1,
  stoppedAt: 2,
  stoppedReason: null,
}
const calls = {
  onPaused: vi.fn(),
  onRefresh: vi.fn(async () => undefined),
  onRunAgain: vi.fn(),
  onOpenCanvas: vi.fn(),
  onDelete: vi.fn(async () => undefined),
}
/** As the page does it: says why one failed, and answers whether it went through. */
const run = async (work: () => Promise<boolean | void>) => {
  try {
    return (await work()) !== false
  } catch (error) {
    showErrorToast((error as Error).message)
    return false
  }
}
const actionsOf = (over: Partial<FlowRunReport["head"]> = {}) =>
  botActions({ head: { ...head, ...over }, busy: false, act: run, ...calls })
const named = (actions: RecordAction[], label: string) => actions.find((action) => action.label === label)!

let host: HTMLDivElement
let root: Root
const closed = vi.fn()
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  vi.clearAllMocks()
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})
async function ask(action: RecordAction) {
  await act(async () => root.render(<>{action.view!({ back: false, onLeave: vi.fn(), onClose: closed })}</>))
}
async function click(label: string) {
  const button = [...host.querySelectorAll("button")].find((one) => one.textContent === label)!
  expect(button).toBeTruthy()
  await act(async () => button.click())
}

it("draws a pause at once and puts it back when it is refused", async () => {
  vi.mocked(pauseFlow).mockRejectedValue(new Error("Refused"))
  await act(async () => named(actionsOf(), "Pause").act!())
  expect(pauseFlow).toHaveBeenCalledWith("recipe", true)
  expect(calls.onPaused.mock.calls).toEqual([[true], [false]])
  expect(showErrorToast).toHaveBeenCalledWith("Refused")
  expect(calls.onRefresh).not.toHaveBeenCalled()
})

it("offers Resume for a paused bot and reads it again after", async () => {
  vi.mocked(pauseFlow).mockResolvedValue({ summary: "Looking for coins again." })
  await act(async () => named(actionsOf({ paused: true }), "Resume").act!())
  expect(pauseFlow).toHaveBeenCalledWith("recipe", false)
  expect(calls.onRefresh).toHaveBeenCalledOnce()
})

it("stops only after the question is answered", async () => {
  vi.mocked(stopFlow).mockResolvedValue({} as Awaited<ReturnType<typeof stopFlow>>)
  await ask(named(actionsOf(), "Stop"))
  expect(host.textContent).toContain("Stop Recipe?")
  expect(stopFlow).not.toHaveBeenCalled()
  await click("Stop bot")
  expect(stopFlow).toHaveBeenCalledWith("recipe")
  expect(closed).toHaveBeenCalled()
})

it("runs again as the recipe is today, and stays open when the wallet is busy", async () => {
  vi.mocked(getRecipe).mockResolvedValue({
    updated_at: "2026-09-13T12:00:00Z",
  } as Awaited<ReturnType<typeof getRecipe>>)
  const busy = "Practice is already running another recipe."
  vi.mocked(runRecipe)
    .mockResolvedValueOnce({ started: false, mode: "trades", summary: busy })
    .mockResolvedValueOnce({ started: true, mode: "trades", summary: "Started", runId: "new-run" })
  await ask(named(actionsOf({ status: "stopped" }), "Run again"))
  expect(host.textContent).toContain("Starts the recipe as it is today, not as it was when this run began")
  expect(host.textContent).toContain("Recipe last changed")
  await click("Run again")
  expect(showErrorToast).toHaveBeenCalledWith(busy)
  expect(calls.onRunAgain).not.toHaveBeenCalled()
  expect(closed).not.toHaveBeenCalled()
  await click("Run again")
  expect(runRecipe).toHaveBeenLastCalledWith("recipe", expect.any(String), undefined, "old-run")
  expect(calls.onRunAgain).toHaveBeenCalledWith("new-run")
  expect(closed).toHaveBeenCalled()
})

it("can't be answered before the recipe is read, and says why it was not", async () => {
  let fail!: (reason: Error) => void
  vi.mocked(getRecipe).mockReturnValue(new Promise((_, reject) => (fail = reject)))
  await ask(named(actionsOf({ status: "stopped" }), "Run again"))
  await click("Run again")
  await act(async () => fail(new Error("offline")))
  expect(host.textContent).toContain("Could not read the recipe.")
  await click("Run again")
  expect(runRecipe).not.toHaveBeenCalled()
})

it("never deletes a bot still switched on, and names the one it deletes", async () => {
  expect(named(actionsOf(), "Delete").refusal).toBe(BOT_STILL_ON)
  expect(named(actionsOf({ status: "stopping" }), "Delete").refusal).toBe(BOT_STILL_ON)
  const stopped = named(actionsOf({ status: "stopped" }), "Delete")
  expect(stopped.refusal).toBeUndefined()
  await ask(stopped)
  expect(host.textContent).toContain("Delete Recipe?")
  await click("Delete")
  expect(calls.onDelete).toHaveBeenCalledOnce()
})

it("offers a backtest's Stop only while it runs", () => {
  const given = {
    run: { pinned: false, archived: false },
    name: "Dip",
    onOpenCanvas: vi.fn(),
    onPin: vi.fn(),
    onArchive: vi.fn(),
    onDelete: vi.fn(),
  }
  expect(backtestActions(given).map((action) => action.label)).toEqual(["Open canvas", "Pin to top", "Archive", "Delete"])
  expect(backtestActions({ ...given, stop: { busy: false, onStop: vi.fn() } })[0].label).toBe("Stop")
})
