// @vitest-environment jsdom
import { act, useState } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"

vi.mock("@/lib/api/trade/indicators", () => ({
  getChartIndicatorsErrorMessage: () => "Could not load",
  loadIndicatorSettings: vi.fn(),
}))

import TradeSignalsFields from "@/components/recipes/trade-signals-panel"
import { TooltipProvider } from "@/components/ui/tooltip"
import { loadIndicatorSettings } from "@/lib/api/trade/indicators"
import type { AutomationNode } from "@/lib/automations/graph"
import {
  tradeSignalsNode,
  tradeSignalsSettingsSchema,
} from "@/lib/recipes/trade-signals"
import { defaultIndicatorSettings } from "@/lib/trade/indicators/registry"
import { VWAP } from "@/lib/trade/indicators/vwap"

it("starts VWAP off, lists only what trades, and copies the chart's settings in", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const chart = defaultIndicatorSettings()
  chart[VWAP] = {
    ...chart[VWAP],
    on: true,
    params: { ...chart[VWAP].params, arrowLine: "week", secondClose: false },
  }
  vi.mocked(loadIndicatorSettings).mockResolvedValue({ indicators: chart })

  const settings = tradeSignalsSettingsSchema.parse(
    tradeSignalsNode.createSettings()
  )
  settings.indicators[VWAP].open = true
  let node: AutomationNode = {
    id: "signals-1",
    kind: tradeSignalsNode.kind,
    x: 0,
    y: 0,
    settings,
  }
  function Panel() {
    const [current, setCurrent] = useState(node)
    return (
      <TooltipProvider>
        <TradeSignalsFields
          node={current}
          graph={{ nodes: [current], edges: [], viewport: { x: 0, y: 0, zoom: 1 } }}
          onChange={(next) => {
            node = next
            setCurrent(next)
          }}
        />
      </TooltipProvider>
    )
  }
  const host = document.body.appendChild(document.createElement("div"))
  const root = createRoot(host)
  await act(async () => root.render(<Panel />))
  const vwap = () =>
    tradeSignalsSettingsSchema.parse(node.settings).indicators[VWAP]

  expect(vwap().on).toBe(false)
  expect(host.textContent).toContain("Wait for a second close")
  expect(host.textContent).not.toContain("Shade between the bands")

  const copy = [...host.querySelectorAll("button")].find((one) =>
    one.textContent?.startsWith("Copy my chart")
  )
  await act(async () => copy?.click())
  expect(vwap().params).toMatchObject({ arrowLine: "week", secondClose: false })
  // Copying settings never switches a trade signal on.
  expect(vwap().on).toBe(false)

  await act(async () => root.unmount())
  host.remove()
})
