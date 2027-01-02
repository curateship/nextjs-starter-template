// @vitest-environment jsdom

import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

// The money chart over the list draws nothing without a real size.
vi.mock("@/components/ui/chart", () => ({ ChartContainer: () => null }))

import { TradeDetailsPanel } from "@/components/trade/details/trade-details-panel"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { LiveTrade } from "@/lib/trade/live-trades"
import type { TradePosition } from "@/lib/trade/paper"

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

const BTC = "hyperliquid:mainnet:BTC"

async function draw(trades: number) {
  await act(async () =>
    root.render(
      <TooltipProvider>
        <TradeDetailsPanel
          subject={{ kind: "coin", marketKey: BTC }}
          data={{
            markets: new Map(),
            positions: [],
            trades: Array.from(
              { length: trades },
              (_, index) =>
                ({
                  id: `trade-${index}`,
                  marketKey: BTC,
                  direction: "long",
                  closedAt: 1_700_000_000_000 + index * 60_000,
                  pnl: index,
                }) as LiveTrade
            ),
            fills: [],
            positionFills: [],
            smartOrders: [],
            walletName: () => "Practice",
            busy: false,
            settled: true,
          }}
          actions={
            {
              onOpenTrade: () => {},
            } as unknown as React.ComponentProps<
              typeof TradeDetailsPanel
            >["actions"]
          }
        />
      </TooltipProvider>
    )
  )
}
const rows = () => host.querySelectorAll("li").length
const button = (words: string) =>
  [...host.querySelectorAll("button")].find(
    (one) => one.textContent?.trim() === words
  )

it("shows the newest fifty earlier trades, then all of them, then fifty again", async () => {
  await draw(73)
  expect(rows()).toBe(50)
  expect(host.querySelector("li")?.textContent).toContain("+$72.00")

  await act(async () => button("Show all 73")!.click())
  expect(rows()).toBe(73)
  await act(async () => button("Show fewer")!.click())
  expect(rows()).toBe(50)
})

it("offers no button when all the earlier trades already show", async () => {
  await draw(50)
  expect(rows()).toBe(50)
  expect(button("Show all 50")).toBeUndefined()
})

it("turns the dot orange for an open trade with no stop, and never for a coin held outright", async () => {
  const position = (over: object) =>
    ({
      id: "held",
      walletId: "practice",
      marketKey: BTC,
      szi: 1,
      entryPx: 100,
      leverage: 1,
      maxLeverage: 10,
      targets: [],
      tpPx: null,
      slPx: null,
      feesPaid: 0,
      updatedAt: 1,
      ...over,
    }) as TradePosition
  const dotOf = async (over: object, settled = true) => {
    await act(async () =>
      root.render(
        <TooltipProvider>
          <TradeDetailsPanel
            subject={{ kind: "position", position: position(over) }}
            data={{
              markets: new Map(),
              positions: [],
              trades: [],
              fills: [],
              positionFills: [],
              smartOrders: [],
              walletName: () => "Practice",
              busy: false,
              settled,
            }}
            actions={{} as unknown as React.ComponentProps<typeof TradeDetailsPanel>["actions"]}
          />
        </TooltipProvider>
      )
    )
    return host.querySelector('[data-slot="record-status"]')?.getAttribute("aria-label")
  }
  expect(await dotOf({})).toBe("Status: Open, needs a look")
  expect(await dotOf({ slPx: 90 })).toBe("Status: Open")
  expect(await dotOf({ owned: { entryKnown: true, priced: true } })).toBe("Status: Open")
  // Half a read has not looked for a stop yet.
  expect(await dotOf({}, false)).toBe("Status: Open")
  // Tyler, 11 Nov 2026: "[Close trade] [Close all trades]", and Close trade is the filled one.
  const footer = [...host.querySelectorAll("[data-record-footer] button[aria-label]")].filter((one) =>
    one.getAttribute("aria-label")!.startsWith("Close")
  )
  expect(footer.map((one) => [one.getAttribute("aria-label"), one.getAttribute("data-variant")])).toEqual([
    ["Close trade", "default"],
    ["Close all trades", "outline"],
  ])
})

it("is two blocks, each with its own tabs, and the same panel on a coin with nothing held has one list", async () => {
  await draw(2)
  const blocks = () => [...host.querySelectorAll('[data-slot="record-tabs-row"]')].map((row) => [...row.querySelectorAll('[role="tab"]')].map((tab) => tab.textContent))
  expect(blocks()).toEqual([])
  expect(host.textContent).toContain("Earlier BTC trades")

  const fill = { fillId: "one", at: 1_700_000_000_000, side: "buy", px: 100, sz: 1, fee: 0, walletId: "practice", marketKey: BTC }
  const trade = {
    id: "done", walletId: "practice", marketKey: BTC, direction: "long", openedAt: 1, closedAt: 2, heldMs: 1, pnl: 5, returnPct: 1,
    entryPx: 100, exitPx: 105, sz: 1, amountUsd: 100, stopPx: null, overrode: ["No stop"], fills: [fill],
  } as unknown as LiveTrade
  await act(async () =>
    root.render(
      <TooltipProvider>
        <TradeDetailsPanel
          subject={{ kind: "trade", trade }}
          data={{ markets: new Map(), positions: [], trades: [trade], fills: [], positionFills: [], smartOrders: [], walletName: () => "Practice", busy: false, settled: true }}
          actions={{} as unknown as React.ComponentProps<typeof TradeDetailsPanel>["actions"]}
        />
      </TooltipProvider>
    )
  )
  expect(blocks()).toEqual([
    ["General", "Summary", "Rules you skipped1"],
    ["Buys and sells1", "Earlier0"],
  ])
})
