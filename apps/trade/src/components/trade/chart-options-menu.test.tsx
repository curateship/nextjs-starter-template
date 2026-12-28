// @vitest-environment jsdom

import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ChartOptionsMenu } from "@/components/trade/chart-options-menu"
import type { ChartOptionsControl } from "@/components/trade/use-chart-options"
import { TooltipProvider } from "@/components/ui/tooltip"
import {
  DEFAULT_CHART_OPTIONS,
  type ChartOptions,
} from "@/lib/trade/chart-options"

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true
  Object.defineProperties(HTMLElement.prototype, {
    hasPointerCapture: { configurable: true, value: () => false },
    setPointerCapture: { configurable: true, value: () => {} },
    releasePointerCapture: { configurable: true, value: () => {} },
    scrollIntoView: { configurable: true, value: () => {} },
  })
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  delete (HTMLElement.prototype as { hasPointerCapture?: unknown })
    .hasPointerCapture
  delete (HTMLElement.prototype as { setPointerCapture?: unknown })
    .setPointerCapture
  delete (HTMLElement.prototype as { releasePointerCapture?: unknown })
    .releasePointerCapture
  delete (HTMLElement.prototype as { scrollIntoView?: unknown }).scrollIntoView
  vi.restoreAllMocks()
})

describe("the chart type choice", () => {
  it("offers candles, line and Heikin-Ashi and applies the choice at once", async () => {
    const replace = vi.fn()

    function Menu() {
      const [options, setOptions] = React.useState(DEFAULT_CHART_OPTIONS)
      const control = {
        options,
        replace: (next: ChartOptions) => {
          replace(next)
          setOptions(next)
        },
      } as ChartOptionsControl
      return (
        <TooltipProvider>
          <ChartOptionsMenu control={control} />
        </TooltipProvider>
      )
    }

    await act(async () => root.render(<Menu />))
    await act(async () => {
      const trigger = host.querySelector<HTMLElement>(
        'button[aria-label="View options"]'
      )
      trigger?.dispatchEvent(
        new MouseEvent("pointerdown", { bubbles: true, button: 0 })
      )
      trigger?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })

    const type = document.body.querySelector<HTMLElement>("#chart-option-type")
    expect(type?.getAttribute("role")).toBe("combobox")
    await act(async () => {
      type?.dispatchEvent(
        new MouseEvent("pointerdown", { bubbles: true, button: 0 })
      )
      type?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
      await Promise.resolve()
    })

    const choices = Array.from(
      document.body.querySelectorAll<HTMLElement>("[role=option]")
    )
    expect(choices.map((choice) => choice.textContent?.trim())).toEqual([
      "Candles",
      "Line",
      "Heikin-Ashi",
    ])

    await act(async () => choices[1]?.click())
    expect(replace).toHaveBeenLastCalledWith({
      ...DEFAULT_CHART_OPTIONS,
      chartType: "line",
    })
    expect(type?.textContent).toContain("Line")
  })
})

describe("View options after Hide on empty was removed", () => {
  it("no longer offers a switch for the order panels", async () => {
    function Menu() {
      const [options, setOptions] = React.useState(DEFAULT_CHART_OPTIONS)
      const control = {
        options,
        replace: (next: ChartOptions) => setOptions(next),
      } as ChartOptionsControl
      return (
        <TooltipProvider>
          <ChartOptionsMenu control={control} />
        </TooltipProvider>
      )
    }

    await act(async () => root.render(<Menu />))
    await act(async () => {
      const trigger = host.querySelector<HTMLElement>(
        'button[aria-label="View options"]'
      )
      trigger?.dispatchEvent(
        new MouseEvent("pointerdown", { bubbles: true, button: 0 })
      )
      trigger?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })

    expect(document.body.textContent).toContain("Timezone")
    expect(document.body.textContent).not.toContain("Hide on empty")
  })
})

describe("the Trend lines switch", () => {
  const control = {
    options: DEFAULT_CHART_OPTIONS,
    replace: vi.fn(),
  } as unknown as ChartOptionsControl

  async function openMenu(
    trendLines?: React.ComponentProps<typeof ChartOptionsMenu>["trendLines"]
  ) {
    await act(async () =>
      root.render(
        <TooltipProvider>
          <ChartOptionsMenu control={control} trendLines={trendLines} />
        </TooltipProvider>
      )
    )
    await act(async () =>
      host
        .querySelector<HTMLElement>('button[aria-label="View options"]')
        ?.click()
    )
  }
  const row = () =>
    document.body.querySelector<HTMLElement>("#chart-option-trend-lines")

  it("is there only when the chart has trend lines", async () => {
    await openMenu()
    expect(document.body.querySelector("#chart-option-grid")).not.toBeNull()
    expect(row()).toBeNull()
  })

  it("switches the indicator, and a reset leaves it alone", async () => {
    const onToggle = vi.fn()
    await openMenu({ on: true, onToggle })
    expect(row()?.getAttribute("aria-checked")).toBe("true")
    const reset = Array.from(document.body.querySelectorAll("button")).find(
      (button) => button.textContent === "Reset to defaults"
    )
    await act(async () => reset?.click())
    expect(onToggle).not.toHaveBeenCalled()
    await act(async () => row()?.click())
    expect(onToggle).toHaveBeenCalledExactlyOnceWith(false)
  })
})
