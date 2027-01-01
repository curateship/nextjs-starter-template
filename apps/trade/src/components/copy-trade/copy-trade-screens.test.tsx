// @vitest-environment jsdom

import { act, type ReactNode } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { pickAnswer, settingRow } from "@/components/trade/setting-rows-for-tests"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { CopyListRow } from "@/lib/copy-trade/copies"
import { COPY_DEFAULTS } from "@/lib/copy-trade/copy-defaults"
import type { CopyTradeSearch } from "@/lib/copy-trade/copy-trade-search"
import { readListenState } from "@/lib/copy-trade/listen-state"
import { DEFAULT_TRADER_RULES } from "@/lib/copy-trade/rules"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const api = vi.hoisted(() => ({
  loadMyCopies: vi.fn(),
  loadTradesOfCopy: vi.fn(),
  stopCopy: vi.fn(),
  pauseCopy: vi.fn(),
  resumeCopy: vi.fn(),
  loadSettings: vi.fn(),
  saveListRules: vi.fn(),
  saveNewCopyChoices: vi.fn(),
  switchRealMoney: vi.fn(),
  switchListening: vi.fn(),
  loadListenState: vi.fn(),
}))
vi.mock("@/lib/api/trade/copy-trade", async (original) => ({
  ...(await original<typeof import("@/lib/api/trade/copy-trade")>()),
  ...api,
}))
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  useRouter: () => ({ invalidate: async () => undefined }),
  useBlocker: () => undefined,
}))
// The autosave reports to the header's save mark, which is not drawn here. A table
// reads its saved columns from the same place, and with none keeps every column.
vi.mock("@/components/shell/shell-layout", () => ({
  useShellRuntime: () => ({ reportSaveStatus: () => undefined }),
  useOptionalShellRuntime: () => null,
}))

const { CopyingSection } = await import("@/components/copy-trade/copying-section")
const { CopyTradeListening } = await import("@/components/copy-trade/copy-trade-listening")
const { CopyTradeSettingsRows } = await import("@/components/copy-trade/copy-trade-settings")
const { TabbedMenu } = await import("@/components/shared/notes/tabbed-menu")

const SETTINGS = {
  walletId: "w",
  dollarsPerTrade: 50,
  maxOpenUsd: 500,
  side: "both" as const,
  coins: null,
  coinsOut: [],
  maxLeverage: 10,
  priceAllowance: 0.005,
  minTraderUsd: null,
  lossLimitUsd: null,
}
const copy = (over: Partial<CopyListRow>): CopyListRow =>
  ({
    id: "one",
    address: `0x${"a".repeat(40)}`,
    name: "Amy",
    status: "active",
    why: null,
    walletLabel: "Main",
    money: "real",
    settings: SETTINGS,
    copied: 4,
    skipped: 2,
    made: 3.2,
    madeUsd: 16,
    trader: 4,
    laterMs: 3_000,
    priceAway: 0.0004,
    startedAt: Date.UTC(2026, 11, 1),
    today: 1,
    ...over,
  }) as CopyListRow

let host: HTMLDivElement
let root: Root
const go = vi.fn()

beforeEach(() => {
  vi.useFakeTimers()
  Object.assign(globalThis, {
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  })
  Element.prototype.scrollIntoView = () => undefined
  Element.prototype.scrollTo = () => undefined
  for (const one of Object.values(api)) one.mockReset()
  go.mockReset()
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.useRealTimers()
})

const draw = (node: ReactNode) => act(async () => root.render(<TooltipProvider>{node}</TooltipProvider>))
const click = (element: Element) =>
  act(async () => {
    element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))
    await vi.advanceTimersByTimeAsync(50)
  })
function button(label: string) {
  const found = [...document.body.querySelectorAll("button")].find(
    (one) => one.getAttribute("aria-label") === label || one.textContent?.trim() === label
  )
  if (!found) throw new Error(`No button called ${label}.`)
  return found
}

const section = (copies: CopyListRow[], search: CopyTradeSearch = { view: "copying" }) => {
  api.loadMyCopies.mockResolvedValue({ rows: copies, hearing: "hearing" })
  return draw(
    <CopyingSection
      copies={copies}
      hearing="hearing"
      search={search}
      headingEnd={null}
      frame={(view) => (
        <>
          {view.header}
          {view.middle}
          {view.windows}
        </>
      )}
      go={go}
    />
  )
}

describe("the Copying table", () => {
  it("opens a copy from its line, and puts it on the right from its cog", async () => {
    await section([copy({})])
    expect(host.textContent).toContain("+3.20%")
    expect(host.textContent).toContain("3 sec")
    await click(host.querySelector("tbody tr td")!)
    expect(go).toHaveBeenLastCalledWith(expect.objectContaining({ open: "one", full: true }), { push: true })
    await click(button("Show the copy of Amy on the right"))
    expect(go).toHaveBeenLastCalledWith(expect.objectContaining({ open: "one" }), { onRight: true })
  })

  it("offers Clear filters when nothing fits, and Show traders when there is no copy at all", async () => {
    await section([copy({})], { view: "copying", copies: "stopped" })
    expect(host.textContent).toContain("No copy fits.")
    await click(button("Clear filters"))
    expect(go).toHaveBeenLastCalledWith({ view: "copying", open: undefined })
    await section([])
    expect(host.textContent).toContain("You copy nobody yet.")
    expect(() => button("Stop all copies")).toThrow()
  })

  it("stops every running copy one by one, and names the one it could not", async () => {
    await section([copy({}), copy({ id: "two", name: "Ben" }), copy({ id: "three", name: "Cat", status: "stopped" })])
    api.stopCopy.mockImplementation(async (id: string) => {
      if (id === "two") throw new Error("COPY_INPUT:Hyperliquid did not answer.")
    })
    await click(button("Stop all copies"))
    expect(document.body.textContent).toContain("Stop all 2 copies")
    await click(button("Close them now"))
    expect(api.stopCopy.mock.calls).toEqual([
      ["one", true],
      ["two", true],
    ])
    expect(document.body.textContent).toContain("1 copy could not be stopped")
    expect(document.body.textContent).toContain("Ben")
    expect(document.body.textContent).toContain("Hyperliquid did not answer.")
  })

  it("pauses, resumes and stops the ticked copies, each only where it fits", async () => {
    const all = [copy({}), copy({ id: "two", name: "Ben", status: "paused" }), copy({ id: "three", name: "Cat" })]
    for (const one of [api.pauseCopy, api.resumeCopy, api.stopCopy]) one.mockResolvedValue(undefined)
    await section(all)
    await click(button("Mass select"))
    const tick = async (row: number) => click(host.querySelectorAll("tbody tr")[row].querySelector("[role=checkbox]")!)
    await tick(0)
    await tick(1)
    await tick(2)
    await click(button("3 selected"))
    await click(button("Pause 2"))
    expect(api.pauseCopy.mock.calls.flat().sort()).toEqual(["one", "three"])
    await click(button("3 selected"))
    await click(button("Resume 1"))
    expect(api.resumeCopy.mock.calls).toEqual([["two"]])
    await click(button("3 selected"))
    await click(button("Stop copying 3"))
    expect(api.stopCopy).not.toHaveBeenCalled()
    await click(button("Close them now"))
    expect(api.stopCopy.mock.calls.map(([id]) => id).sort()).toEqual(["one", "three", "two"])
  })
})

describe("the Settings of Copy trade's left ⋮", () => {
  const settings = async (row?: string, realMoney = false) => {
    api.loadSettings.mockResolvedValue({
      rules: DEFAULT_TRADER_RULES,
      copies: COPY_DEFAULTS,
      realMoney,
    })
    await draw(
      <TabbedMenu
        flat
        open
        label="Copy trade settings"
        tabs={[{ value: "settings", label: "Settings", content: <CopyTradeSettingsRows /> }]}
      />
    )
    if (row) await click([...document.querySelectorAll("button")].find((one) => one.textContent?.includes(row))!)
  }
  const type = (label: string, text: string) =>
    act(async () => {
      const name = [...document.querySelectorAll("label")].find((one) => one.textContent?.includes(label))
      const input = document.getElementById(name?.htmlFor ?? "") as HTMLInputElement
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text)
      input.dispatchEvent(new Event("input", { bubbles: true }))
      await vi.advanceTimersByTimeAsync(5_000)
    })

  it("saves the one number that changed, and nothing while it is out of range", async () => {
    await settings("The list")
    await type("Finished trades", "0")
    expect(document.body.textContent).toContain("A whole number from 1 to 10,000.")
    expect(api.saveListRules).not.toHaveBeenCalled()
    await type("Finished trades", "150")
    expect(api.saveListRules.mock.calls).toEqual([[{ tradesNeeded: 150 }]])
  })

  it("asks before real money goes on, and not before it goes off", async () => {
    await settings()
    await pickAnswer("Real-money copying", "On")
    expect(api.switchRealMoney).not.toHaveBeenCalled()
    await click(button("Switch on"))
    expect(api.switchRealMoney).toHaveBeenLastCalledWith(true)
    expect(settingRow("Real-money copying").getAttribute("aria-label")).toBe("Real-money copying, On")
    await pickAnswer("Real-money copying", "Off")
    expect(api.switchRealMoney).toHaveBeenLastCalledWith(false)
  })

  it("shows what is heard only while listening is on", async () => {
    const now = Date.now()
    const on = readListenState({ at: now, startedAt: now - 600_000, openSince: now - 600_000, trades: 6_000, coins: 177 })
    api.loadListenState.mockResolvedValue({ listen: true, state: on })
    await draw(<CopyTradeListening />)
    expect(document.body.textContent).toContain("About 10")
    api.loadListenState.mockResolvedValue({ listen: false, state: readListenState(null) })
    await pickAnswer("Listen to every coin", "Off")
    expect(api.switchListening).toHaveBeenLastCalledWith(false)
    expect(document.body.textContent).not.toContain("About 10")
  })
})
