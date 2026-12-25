// @vitest-environment jsdom

import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

vi.mock("@/components/bots/bots-record", () => ({
  OpenRunPanel: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  RecordMenu: () => null,
}))
// The money chart over the list draws nothing without a real size.
vi.mock("@/components/ui/chart", () => ({ ChartContainer: () => null }))

import { TradeDetailsPanel } from "@/components/trade/details/trade-details-panel"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { LiveTrade } from "@/lib/trade/live-trades"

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
