// @vitest-environment jsdom

import { act, type ReactNode } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { pickAnswer, settingRow } from "@/components/trade/setting-rows-for-tests"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { CopyListRow } from "@/lib/copy-trade/copies"
import type { CopyTradeSearch } from "@/lib/copy-trade/copy-trade-search"
import { readListenState } from "@/lib/copy-trade/listen-state"
import { COPY_RULES, type CopyRuleSet } from "@/lib/copy-trade/rule-sets"
import { DEFAULT_TRADER_RULES } from "@/lib/copy-trade/rules"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const api = vi.hoisted(() => ({
  loadMyCopies: vi.fn(),
  loadTradesOfCopy: vi.fn(),
  stopCopy: vi.fn(),
  goRealFrom: vi.fn(),
  pauseCopy: vi.fn(),
  resumeCopy: vi.fn(),
  loadSettings: vi.fn(),
  saveListRules: vi.fn(),
  saveBudget: vi.fn(),
  loadTradeRules: vi.fn(),
  saveRuleSetAs: vi.fn(),
  startCopiesWith: vi.fn(),
  removeRuleSet: vi.fn(),
  loadCopyChoices: vi.fn(),
  startCopyOf: vi.fn(),
  switchRealMoney: vi.fn(),
  switchListening: vi.fn(),
  loadListenState: vi.fn(),
  loadTradesOf: vi.fn(),
  loadDownloadsOf: vi.fn(),
  saveTraderNotes: vi.fn(),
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

const { CopyPanel } = await import("@/components/copy-trade/copy-panel")
const { CopyingSection } = await import("@/components/copy-trade/copying-section")
const { CopyTradeListening } = await import("@/components/copy-trade/copy-trade-listening")
const { CopyTradeSettingsRows } = await import("@/components/copy-trade/copy-trade-settings")
const { TradeRulesBand } = await import("@/components/copy-trade/trade-rules-settings")
const { CopyTraderView } = await import("@/components/copy-trade/copy-dropdown")
const { TraderTrades, TradePages, useTraderTrades } = await import("@/components/copy-trade/trader-trades")
const { TraderMonths } = await import("@/components/copy-trade/trader-cards")
const { useDownloads } = await import("@/components/copy-trade/use-downloads")
const { DownloadCell } = await import("@/components/copy-trade/download-cell")
const { TabbedMenu } = await import("@/components/shared/notes/tabbed-menu")

const SETTINGS = {
  walletId: "w",
  ...COPY_RULES,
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
    unpriced: [],
    stillSells: false,
    days: [],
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
      budgetUsd: 900,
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

  it("changes the most money in all copies on its own row, and takes an empty box as no limit", async () => {
    await settings()
    expect(settingRow("Most money in all copies").getAttribute("aria-label")).toBe("Most money in all copies, $900")
    await click(settingRow("Most money in all copies"))
    await type("Most money in all copies", "5")
    expect(api.saveBudget).not.toHaveBeenCalled()
    await type("Most money in all copies", "")
    expect(api.saveBudget.mock.calls).toEqual([[null]])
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

const SETS: CopyRuleSet[] = [
  { id: "first", name: "My rules", isDefault: true, rules: COPY_RULES },
  { id: "careful", name: "Careful", isDefault: false, rules: { ...COPY_RULES, dollarsPerTrade: 25, adds: "again" } },
]
const typeIn = (input: HTMLInputElement, text: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text)
    input.dispatchEvent(new Event("input", { bubbles: true }))
    await vi.advanceTimersByTimeAsync(5_000)
  })
const boxOf = (label: string) => {
  const name = [...document.querySelectorAll("label")].find((one) => one.textContent?.includes(label))
  return document.getElementById(name?.htmlFor ?? "") as HTMLInputElement
}

describe("Trade rules in the left ⋮", () => {
  const open = async (name: string) => {
    api.loadTradeRules.mockResolvedValue(SETS)
    api.saveRuleSetAs.mockImplementation(async (id: string, change: object) => ({ ...SETS.find((set) => set.id === id)!, ...change }))
    await draw(
      <TabbedMenu
        flat
        open
        label="Copy trade settings"
        tabs={[{ value: "settings", label: "Settings", content: <TradeRulesBand /> }]}
      />
    )
    if (!document.body.textContent?.includes("New set")) await click(button("Trade rules"))
    await click([...document.querySelectorAll("button")].find((one) => one.textContent?.includes(name))!)
  }

  it("saves a set's own numbers as they are typed, and sends no half-typed coin", async () => {
    await open("Careful")
    await typeIn(boxOf("Size of each trade"), "40")
    expect(api.saveRuleSetAs.mock.calls).toEqual([["careful", { rules: { ...SETS[1].rules, dollarsPerTrade: 40 } }]])
    api.saveRuleSetAs.mockClear()
    await typeIn(boxOf("Size of each trade"), "4")
    expect(document.body.textContent).toContain("Dollars per trade must be between $10 and $100,000.")
    expect(api.saveRuleSetAs).not.toHaveBeenCalled()
  })

  it("keeps the set new copies start with from being deleted", async () => {
    await open("My rules")
    expect(document.body.textContent).toContain("New copies and Try with practice money start with this set.")
    expect(document.body.textContent).not.toContain("Delete set")
  })

  it("asks before a set is deleted", async () => {
    api.removeRuleSet.mockResolvedValue([SETS[0]])
    await open("Careful")
    await click(button("Delete set"))
    expect(api.removeRuleSet).not.toHaveBeenCalled()
    await click(button("Delete set"))
    expect(api.removeRuleSet).toHaveBeenCalledWith("careful")
  })
})

describe("Go real", () => {
  const settings = { ...SETTINGS, coinsOut: null }
  const practice = copy({ money: "practice", walletLabel: "Copy practice", settings })
  const wallets = [
    { id: "w", label: "Copy practice", money: "practice", refusal: null },
    { id: "off", label: "Old", money: "real", refusal: "This wallet is switched off." },
    { id: "main", label: "Main", money: "real", refusal: null },
  ]
  const onOpenCopy = vi.fn()
  const openForm = async (from: CopyListRow, more: object = {}) => {
    onOpenCopy.mockReset()
    api.loadCopyChoices.mockResolvedValue({ wallets, sets: SETS, consented: true, hearing: "hearing", linked: 0, ...more })
    await draw(
      <CopyPanel
        copy={from}
        hearing="hearing"
        onChanged={async () => undefined}
        onOpenTrader={() => undefined}
        onOpenCopy={onOpenCopy}
        day={undefined}
        onPickDay={() => undefined}
      />
    )
    await click(button("Go real"))
  }

  it("fills the form with the practice copy's own choices and the first real wallet that can take it", async () => {
    await openForm(practice)
    expect(boxOf("Size of each trade").value).toBe("50")
    expect(document.body.textContent).toContain("What Amy already holds is not bought.")
    expect(document.body.textContent).toContain("Your practice copy stops once this one has started")
    api.goRealFrom.mockResolvedValue({ id: "new", practiceStopped: true })
    await click(button("Start with real money"))
    expect(api.goRealFrom).toHaveBeenCalledWith("one", { ...settings, walletId: "main" })
    expect(onOpenCopy).toHaveBeenCalledWith("new")
  })

  it("starts nothing while real-money copying is off, and says where to switch it on", async () => {
    const off = "Real-money copying is off. You switch it on in Copy trade's left ⋮."
    await openForm(practice, { wallets: [{ ...wallets[2], refusal: off }] })
    expect(document.body.textContent).toContain(off)
    await click(button("Start with real money"))
    expect(api.goRealFrom).not.toHaveBeenCalled()
  })

  it("is there for a stopped practice copy, and never for a real one", async () => {
    await openForm(copy({ money: "practice", status: "stopped" }))
    expect(document.body.textContent).not.toContain("Your practice copy stops")
    await draw(
      <CopyPanel copy={copy({})} hearing="hearing" onChanged={async () => undefined} onOpenTrader={() => undefined} onOpenCopy={onOpenCopy} day={undefined} onPickDay={() => undefined} />
    )
    expect(() => button("Go real")).toThrow()
  })
})

describe("the Copy form", () => {
  it("opens on the default set, and starts the copy with every choice in it", async () => {
    api.loadCopyChoices.mockResolvedValue({
      wallets: [{ id: "w", label: "Practice", money: "practice", refusal: null }],
      sets: SETS,
      consented: true,
      hearing: "hearing",
      linked: 0,
    })
    await draw(
      <TabbedMenu
        flat
        open
        label="Copy"
        tabs={[
          {
            value: "copy",
            label: "Copy",
            content: (
              <CopyTraderView
                dropdown={{ back: false, onLeave: () => undefined, onClose: () => undefined }}
                address={`0x${"a".repeat(40)}`}
                name="Amy"
                onStarted={async () => undefined}
              />
            ),
          },
        ]}
      />
    )
    expect(boxOf("Size of each trade").value).toBe("200")
    await click(button("Start copying"))
    expect(api.startCopyOf).toHaveBeenCalledWith(`0x${"a".repeat(40)}`, { walletId: "w", ...COPY_RULES })
  })
})

describe("an opened trader's trades", () => {
  it("lists a trade too small to count, in grey and with the reason", async () => {
    const trade = (id: string, usd: number) => ({
      id, marketId: "SOL", direction: "long" as const, openedAt: 1, closedAt: 2, usd, pnl: 5,
    })
    const trades = [trade("big", 100), trade("small", 99)]
    const list = { ready: true, error: null, retry: vi.fn(), trades, order: { sort: "closed", dir: "desc" }, toggleSort: vi.fn(), page: 1, pageSize: 50, total: 2, totalPages: 1 }
    await draw(
      <TraderTrades
        list={list as unknown as Parameters<typeof TraderTrades>[0]["list"]}
        reading="read"
        onReadAgain={vi.fn()}
        smallestUsd={100}
        openTradeId={undefined}
        onOpenTrade={vi.fn()}
      />
    )
    const [big, small] = [...document.querySelectorAll("tr[data-list-row]")]
    expect(big.textContent).not.toContain("Not counted")
    expect(small.textContent).toContain("Not counted, under $100")
    expect(small.querySelector(".text-positive, .bg-positive")).toBeNull()
  })

  it("comes in pages, and another day starts at the first one", async () => {
    const asked = api.loadTradesOf
    asked.mockImplementation(async (_: string, { page, day }: { page: number; day?: string }) => ({
      trades: [{ id: `${day ?? "every"}-${page}`, marketId: "SOL", direction: "long", openedAt: 1, closedAt: 2, usd: 200, pnl: 5, buys: 1, sells: 1 }],
      total: 120,
      page,
    }))
    function Shown({ day }: { day?: string }) {
      const list = useTraderTrades("0xa", 0, day)
      return (
        <>
          <p>{list.trades.map((trade) => trade.id).join()}</p>
          <TradePages list={list} />
        </>
      )
    }
    await draw(<Shown />)
    expect(document.body.textContent).toContain("every-1")
    expect(document.body.textContent).toContain("1-50 of 120")
    expect(document.body.textContent).not.toContain("Load more")
    await click(button("Go to next page"))
    await click(button("Go to next page"))
    expect(document.body.textContent).toContain("every-3")
    expect(button("Go to next page").disabled).toBe(true)
    await draw(<Shown day="2026-09-24" />)
    expect(document.body.textContent).toContain("2026-09-24-1")
    expect(asked).toHaveBeenLastCalledWith("0xa", { sort: "closed", dir: "desc", page: 1, pageSize: 50, day: "2026-09-24" })
  })
})

describe("a trader's calendar", () => {
  const trader = {
    address: "0xa",
    days: [
      { day: "2026-07-23", pnl: 5, percent: 1, trades: 1, won: 1 },
      { day: "2026-09-24", pnl: -3, percent: -1, trades: 2, won: 0 },
    ],
  } as unknown as Parameters<typeof TraderMonths>[0]["trader"]

  it("lists a day's trades on a click, all of them on a second, and goes back to the first month", async () => {
    const pick = vi.fn()
    await draw(<TraderMonths trader={trader} day="2026-09-24" onPickDay={pick} />)
    const day = (key: string) => document.querySelector<HTMLElement>(`[aria-label^="${key}"]`)
    expect(document.body.textContent).toContain("September 2026")
    expect(day("2026-09-24")?.getAttribute("aria-pressed")).toBe("true")
    await click(day("2026-09-24") as HTMLButtonElement)
    expect(pick).toHaveBeenLastCalledWith(undefined)
    // A day without trades has nothing to list.
    expect(day("2026-09-25")?.tagName).toBe("DIV")
    await click(button("Earlier month"))
    await click(button("Earlier month"))
    expect(document.body.textContent).toContain("July 2026")
    expect(button("Earlier month").disabled).toBe(true)
    await click(day("2026-07-23") as HTMLButtonElement)
    expect(pick).toHaveBeenLastCalledWith("2026-07-23")
  })
})

describe("a copy's Months", () => {
  const days = [{ day: "2026-09-23", made: -0.1, trades: 1 }, { day: "2026-09-24", made: 2.5, trades: 2 }]
  const panel = (over: Partial<CopyListRow>, day?: string) => (
    <CopyPanel copy={copy(over)} hearing="hearing" onChanged={async () => undefined} onOpenTrader={() => undefined} onOpenCopy={() => undefined} day={day} onPickDay={pick} />
  )
  const pick = vi.fn()

  it("says each day in percent, and picks and lets go of one", async () => {
    await draw(panel({ days }, "2026-09-24"))
    const tile = document.querySelector<HTMLButtonElement>('[aria-label^="2026-09-24"]')
    expect(tile?.getAttribute("aria-label")).toBe("2026-09-24: +2.50% across 2 trades.")
    expect(document.body.textContent).toContain("+2.40% across 3 trades")
    await click(tile as HTMLButtonElement)
    expect(pick).toHaveBeenLastCalledWith(undefined)
    await click(document.querySelector('[aria-label^="2026-09-23"]') as HTMLButtonElement)
    expect(pick).toHaveBeenLastCalledWith("2026-09-23")
  })

  it("is not there before the first finished trade", async () => {
    await draw(panel({ days: [] }))
    expect(document.body.textContent).not.toContain("Months")
  })
})

describe("the Status column", () => {
  it("counts up while a trader downloads, then reads the list again", async () => {
    const rows = [{ address: "0xa", download: { state: "waiting" } }, { address: "0xb", download: { state: "totals", at: 1 } }] as unknown as Parameters<typeof useDownloads>[0]
    const finished = vi.fn()
    function Shown() {
      const statusOf = useDownloads(rows, finished)
      return rows.map((row) => <DownloadCell key={row.address} download={statusOf(row)} />)
    }
    const labels = () => [...document.querySelectorAll("[data-tone]")].map((one) => one.textContent)
    await draw(<Shown />)
    expect(labels()).toEqual(["Waiting", "Totals only"])
    const later = (answer: object) => act(async () => {
      api.loadDownloadsOf.mockResolvedValue(answer)
      await vi.advanceTimersByTimeAsync(3_000)
    })
    await later({ "0xa": { state: "downloading", fills: 4_000, backTo: 1 }, "0xelse": { state: "downloading", fills: 1, backTo: 1 } })
    expect(api.loadDownloadsOf).toHaveBeenLastCalledWith(["0xa"])
    expect(labels()).toEqual(["Downloading 4,000", "Totals only"])
    expect(finished).not.toHaveBeenCalled()
    await later({ "0xa": { state: "downloaded", at: 2 } })
    expect(labels()).toEqual(["Downloaded", "Totals only"])
    expect(finished).toHaveBeenCalledTimes(1)
  })
})
