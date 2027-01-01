// @vitest-environment jsdom

import { act, type ReactNode } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"
import { defaultTradeGridSettings } from "@/lib/recipes/trade-grid"

// Only the header is looked at, so the chart under it is not drawn.
vi.mock("@/components/trade/price-chart", () => ({ PriceChart: () => null }))
vi.mock("@/components/trade/paint/use-drawings", () => ({ useChartDrawings: () => ({}) }))
vi.mock("@/components/trade/use-chart-vwap", () => ({ useRunVwap: () => null }))

const { BacktestChartPanel } = await import("@/components/backtest/backtest-chart-panel")
const { FlowRunChartPanel } = await import("@/components/flow-run/flow-run-chart-panel")

const spec = { strategy: { kind: "emaGrid", settings: defaultTradeGridSettings(), interval: "4h" }, interval: "4h" }
const shared = {
  spec, coins: [], openCoin: null, coinLabel: null, bars: [], marks: [], ladders: [], vwap: null, fills: [], trades: [],
  focusTrade: null, leverage: 1, graphSeries: null, runTrades: null, window: "all", onWindow: () => {}, view: "chart",
  onView: () => {}, readView: () => null, onViewChange: () => {}, interval: "4h", loading: false, error: null, live: false,
  walletLabel: "Practice", headerEnd: null, onRetry: () => {},
}

it.each([
  ["Back to the backtests", BacktestChartPanel],
  ["Back to the bots", FlowRunChartPanel],
])("%s: an arrow before the tabs", async (label, Panel) => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const back = vi.fn()
  const Shown = Panel as unknown as (props: Record<string, unknown>) => ReactNode
  const host = document.body.appendChild(document.createElement("div"))
  const root = createRoot(host)
  await act(async () => root.render(<TooltipProvider><Shown {...shared} onBack={back} /></TooltipProvider>))
  const arrow = host.querySelector<HTMLElement>(`[aria-label="${label}"]`)
  const tab = host.querySelector('[role="tab"]')
  if (!arrow || !tab) throw new Error("The header has no arrow or no tabs.")
  expect(arrow.compareDocumentPosition(tab) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  await act(async () => arrow.click())
  expect(back).toHaveBeenCalledTimes(1)
  await act(async () => root.unmount())
  host.remove()
})
