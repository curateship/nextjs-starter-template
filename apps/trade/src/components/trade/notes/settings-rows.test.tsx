// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"

import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { TradeSettingsRows } from "@/components/trade/notes/settings-rows"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { TradingRule } from "@/lib/trade/trading-rules"

vi.mock("@/components/shell/shell-layout", () => ({
  useShellRuntime: () => ({ reportSaveStatus: () => undefined }),
  useOptionalShellRuntime: () => null,
}))

Object.assign(globalThis, {
  IS_REACT_ACT_ENVIRONMENT: true,
  ResizeObserver: class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
})

const rule = (id: string, name: string): TradingRule => ({
  id,
  name,
  on: true,
  places: ["grid"],
  sides: "both",
  match: "all",
  then: "block",
  cards: [{ type: "gridsOnExchange", count: 5 }],
  notes: [],
})

/** What a rule's cog on the left panel, or Edit rule on the chart, asks the ⋮ for. */
it("opens the left ⋮ on the one rule whose cog was clicked", async () => {
  Element.prototype.scrollIntoView = () => undefined
  const host = document.body.appendChild(document.createElement("div"))
  const root = createRoot(host)
  const onAsked = vi.fn()
  await act(async () =>
    root.render(
      <TooltipProvider>
        <TabbedMenu
          flat
          open
          label="Trade settings"
          tabs={[
            {
              value: "settings",
              label: "Settings",
              content: (
                <TradeSettingsRows
                  admin={false}
                  tradingRules={{ rules: { list: [rule("one", "First rule"), rule("two", "Second rule")] }, onChange: vi.fn() }}
                  ask={{ view: "trading-rules", ruleId: "two" }}
                  onAsked={onAsked}
                />
              ),
            },
          ]}
        />
      </TooltipProvider>
    )
  )
  expect(onAsked).toHaveBeenCalledOnce()
  expect(document.body.textContent).toContain("Delete rule")
  expect([...document.querySelectorAll("input")].map((input) => input.value)).toContain("Second rule")
  expect(document.body.textContent).not.toContain("First rule")
  await act(async () => root.unmount())
  host.remove()
})
