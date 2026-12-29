// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { ChartSurface } from "@/components/trade/price-chart"
import {
  VwapLevelLayer,
  type ShownVwapLevel,
} from "@/components/trade/vwap-level-layer"
import { TooltipProvider } from "@/components/ui/tooltip"

const surface: ChartSurface = {
  width: 400,
  height: 300,
  axisWidth: 60,
  xOf: (time) => time,
  xOfContainingBar: (time) => time,
  timeAt: (x) => x,
  barAt: (time) => time,
  yOf: (price) => 300 - price,
  priceAt: (y) => 300 - y,
}

const yesterday: ShownVwapLevel = {
  id: "day:1",
  label: "Yesterday",
  names: ["VWAP 24 Dec"],
  ids: ["day:1"],
  price: 110,
  from: 100,
  color: "#123456",
}

let host: HTMLDivElement
let root: Root
const onKeep = vi.fn()

beforeEach(() => {
  Object.assign(globalThis, {
    IS_REACT_ACT_ENVIRONMENT: true,
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  })
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
  onKeep.mockClear()
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

const draw = (levels: ShownVwapLevel[]) =>
  act(async () =>
    root.render(
      <TooltipProvider>
        <VwapLevelLayer
          surface={surface}
          levels={levels}
          drawingsVisible
          wide
          priceNow={() => 100}
          onKeep={onKeep}
        />
      </TooltipProvider>
    )
  )

const levelOf = (id: string) => host.querySelector(`[data-vwap-level="${id}"]`)
const open = (id: string) =>
  act(async () => {
    levelOf(id)!.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true })
    )
  })
const button = (name: string) =>
  [...document.querySelectorAll("button")].find((one) => one.textContent === name)

describe("the past VWAP levels", () => {
  it("runs from the next period to the edge of the chart", async () => {
    await draw([yesterday])
    const line = levelOf("day:1")!
    expect([line.getAttribute("x1"), line.getAttribute("x2")]).toEqual(["100", "400"])
    expect(line.getAttribute("y1")).toBe("190")
  })

  it("says how far price is, and keeps the level as a named line", async () => {
    await draw([yesterday])
    await open("day:1")
    expect(document.body.textContent).toContain("VWAP 24 Dec")
    expect(document.body.textContent).toContain("10.00% above the price")
    await act(async () => button("Keep")!.click())
    expect(onKeep).toHaveBeenCalledWith({
      kind: "level",
      price: 110,
      name: "VWAP 24 Dec",
      vwap: ["day:1"],
    })
    expect(button("Keep")).toBeUndefined()
  })

  it("keeps every level of a joined line, and closes when price takes it", async () => {
    const joined = {
      ...yesterday,
      id: "day:1 week:1",
      names: ["VWAP 24 Dec", "Week VWAP 15 Dec"],
      ids: ["day:1", "week:1"],
    }
    await draw([joined])
    await open(joined.id)
    await act(async () => button("Keep")!.click())
    expect(onKeep.mock.calls[0][0].vwap).toEqual(["day:1", "week:1"])
    await open(joined.id)
    expect(button("Keep")).toBeDefined()
    await draw([])
    expect(button("Keep")).toBeUndefined()
  })
})
