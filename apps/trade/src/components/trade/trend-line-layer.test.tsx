// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { ChartSurface } from "@/components/trade/price-chart"
import { TrendLineLayer } from "@/components/trade/trend-line-layer"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { CandleBar } from "@/lib/protocols/contracts"
import type { Drawing } from "@/lib/trade/drawings"
import { readTrendLineSettings } from "@/lib/trade/indicators/trend-lines"
import type { ChartTrendLines } from "@/lib/trade/trend-line-chart"

/**
 * One pixel is one candle of 1,000 ms sideways, and one unit of price up. The
 * newest closed candle is at 300, so there are 100 pixels of dashes after it.
 */
const STEP = 1_000
const surfaceOf = (inverted = false): ChartSurface => ({
  width: 400,
  height: 300,
  axisWidth: 60,
  xOf: (time) => time / STEP,
  xOfContainingBar: (time) => time / STEP,
  timeAt: (x) => x * STEP,
  barAt: (time) => time / STEP,
  yOf: (price) => (inverted ? price : 300 - price),
  priceAt: (y) => (inverted ? y : 300 - y),
})

const candles: CandleBar[] = Array.from({ length: 301 }, (_, index) => ({
  openTime: index * STEP,
  open: 100,
  high: 101,
  low: 99,
  close: 100,
  volume: 1,
}))

const at = (x: number, price: number) => ({ time: x * STEP, price })
const LINES: ChartTrendLines = {
  through: 300 * STEP,
  size: 2,
  lines: [
    {
      pair: "recent",
      side: "top",
      line: {
        from: at(100, 200),
        to: at(200, 180),
        touches: [at(100, 200), at(200, 180)],
        score: 2,
      },
      brokenAt: null,
      keptAs: null,
      canSwap: true,
    },
    {
      pair: "recent",
      side: "bottom",
      line: {
        from: at(120, 60),
        to: at(220, 70),
        touches: [at(120, 60), at(220, 70)],
        score: 1,
      },
      brokenAt: null,
      keptAs: null,
      canSwap: false,
    },
  ],
  record: { count: 20, keptGoing: 7 },
}

const mine = (from: ReturnType<typeof at>, to: ReturnType<typeof at>): Drawing =>
  ({
    id: "mine",
    shape: { kind: "trendline", from, to, extendRight: true },
    alert: null,
  }) as Drawing

let host: HTMLDivElement
let canvas: HTMLCanvasElement
let root: Root
const onKeep = vi.fn(async () => {})
const onSwap = vi.fn(async () => {})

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
  host.dataset.slot = "chart-ready"
  canvas = document.createElement("canvas")
  const layer = document.createElement("div")
  host.append(canvas, layer)
  document.body.appendChild(host)
  root = createRoot(layer)
  onKeep.mockClear()
  onSwap.mockClear()
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

async function draw({
  params = {},
  lines = LINES,
  drawings = [],
  drawingsVisible = true,
  inverted = false,
}: {
  params?: Record<string, unknown>
  lines?: ChartTrendLines
  drawings?: Drawing[]
  drawingsVisible?: boolean
  inverted?: boolean
} = {}) {
  await act(async () =>
    root.render(
      <TooltipProvider>
        <TrendLineLayer
          surface={surfaceOf(inverted)}
          candles={candles}
          lines={lines}
          settings={readTrendLineSettings(params)}
          drawings={drawings}
          drawingsVisible={drawingsVisible}
          interval="1h"
          zone="UTC"
          symbol="BTC"
          wide
          priceNow={() => 100}
          onKeep={onKeep}
          onSwap={onSwap}
        />
      </TooltipProvider>
    )
  )
}

const lineOf = (id: string) => host.querySelector(`[data-trend-line="${id}"]`)
const pointsOf = (element: Element | null | undefined) =>
  (element?.getAttribute("points") ?? "").split(" ")

async function press(
  target: Element,
  from: [number, number],
  to = from,
  { pointerType = "mouse", held = 0 } = {}
) {
  await act(async () => {
    for (const [type, [clientX, clientY], when] of [
      ["pointerdown", from, 1_000],
      ["pointerup", to, 1_000 + held],
    ] as const) {
      const event = new MouseEvent(type, {
        bubbles: true,
        button: 0,
        clientX,
        clientY,
      })
      Object.defineProperties(event, {
        pointerType: { value: pointerType },
        isPrimary: { value: true },
        timeStamp: { value: when },
      })
      target.dispatchEvent(event)
    }
  })
}

const button = (name: string) =>
  [...document.querySelectorAll("button")].find(
    (one) => one.textContent === name
  )

describe("the trend line layer", () => {
  it("draws a line to the newest candle, then dashes to the edge", async () => {
    await draw()
    const top = lineOf("recent-top")
    expect(pointsOf(top)[0]).toBe("100,100")
    expect(pointsOf(top).at(-1)).toBe("300,140")
    expect(top?.getAttribute("stroke-dasharray")).toBeNull()

    const dashes = top?.nextElementSibling
    expect(pointsOf(dashes)[0]).toBe("300,140")
    expect(dashes?.getAttribute("stroke-dasharray")).toBe("4 4")
    expect(Number(pointsOf(dashes).at(-1)?.split(",")[0])).toBeGreaterThan(400)
    expect(top?.parentElement?.querySelectorAll("circle")).toHaveLength(2)
  })

  it("colors a top line red and a bottom line teal, upside down too", async () => {
    for (const inverted of [false, true]) {
      await draw({ inverted })
      expect(lineOf("recent-top")?.parentElement?.getAttribute("class")).toBe(
        "text-destructive"
      )
      expect(
        lineOf("recent-bottom")?.parentElement?.getAttribute("class")
      ).toContain("text-teal-600")
    }
    await draw({ params: { topColor: "#123456" } })
    expect(
      (lineOf("recent-top")?.parentElement as Element & ElementCSSInlineStyle)
        .style.color
    ).toBe("rgb(18, 52, 86)")
  })

  it("shades between the recent pair until the lines meet", async () => {
    await draw()
    const across = pointsOf(host.querySelector("[data-trend-tint]")).map(
      (point) => Number(point.split(",")[0])
    )
    expect(Math.min(...across)).toBe(120)
    await draw({ params: { shade: false } })
    expect(host.querySelector("[data-trend-tint]")).toBeNull()
  })

  it("keeps a broken line, without the shade, and says when it broke", async () => {
    const [top, bottom] = LINES.lines
    await draw({
      lines: { ...LINES, lines: [{ ...top, brokenAt: 290 * STEP }, bottom] },
    })
    expect(lineOf("recent-top")).not.toBeNull()
    expect(host.querySelector("[data-trend-tint]")).toBeNull()
    await press(canvas, [150, 115])
    expect(document.body.textContent).toContain("Broke")
  })

  it("makes way for a line the person drew, and only that one", async () => {
    const same = mine(at(100, 200), at(200, 180))
    await draw({ drawings: [same] })
    expect(lineOf("recent-top")).toBeNull()
    expect(lineOf("recent-bottom")).not.toBeNull()
    // Their line stands in for the code's, so the tint stays.
    expect(host.querySelector("[data-trend-tint]")).not.toBeNull()

    await draw({ drawings: [same], params: { skipMine: false } })
    expect(lineOf("recent-top")).not.toBeNull()
  })

  it("keeps a kept side empty wherever the person drags the line", async () => {
    const lines = {
      ...LINES,
      lines: LINES.lines.map((one) =>
        one.side === "top" ? { ...one, keptAs: "mine" } : one
      ),
    }
    await draw({ lines, drawings: [mine(at(100, 290), at(200, 290))] })
    expect(lineOf("recent-top")).toBeNull()
    expect(host.querySelector("[data-trend-tint]")).toBeNull()
    // Deleted while the pair is still there: the code's line comes back.
    await draw({ lines, drawings: [] })
    expect(lineOf("recent-top")).not.toBeNull()
  })

  it("opens a line on a click, and says why it is there", async () => {
    await draw()
    await press(canvas, [150, 115])
    const text = document.body.textContent
    expect(text).toContain("Top line, 1h, recent")
    expect(text).toContain("Touches2")
    expect(text).toContain(
      "Last 20 breaks on BTC 1h: 7 moved as far as the gap between the lines before coming back."
    )

    await act(async () => button("Swap")?.click())
    expect(onSwap).toHaveBeenCalledWith({
      pair: "recent",
      side: "top",
      key: `top:${100 * STEP}:${200 * STEP}`,
    })
    await act(async () => button("Keep")?.click())
    expect(onKeep).toHaveBeenCalledTimes(1)
  })

  it("leaves a pan, a held finger and a press on something else alone", async () => {
    await draw()
    const title = () => document.body.textContent?.includes("Top line, 1h")
    await press(canvas, [150, 115], [180, 115])
    expect(title()).toBe(false)
    await press(canvas, [150, 115], undefined, {
      pointerType: "touch",
      held: 600,
    })
    expect(title()).toBe(false)
    await press(host, [150, 110])
    expect(title()).toBe(false)
    await press(canvas, [150, 160])
    expect(title()).toBe(false)
    await press(canvas, [150, 115], undefined, {
      pointerType: "touch",
      held: 80,
    })
    expect(title()).toBe(true)
  })

  it("opens from the keyboard, with nothing left to swap to", async () => {
    await draw({ drawingsVisible: false })
    await act(async () =>
      lineOf("recent-bottom")?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true })
      )
    )
    expect(document.body.textContent).toContain("Bottom line, 1h, recent")
    expect(document.body.textContent).toContain("No other line fits here.")
    expect(button("Swap")).toBeUndefined()
    // A kept line would vanish while drawings are hidden.
    expect(button("Keep")?.disabled).toBe(true)
  })

  it("closes the window when its line is gone", async () => {
    await draw()
    await press(canvas, [150, 115])
    await draw({ lines: { ...LINES, lines: LINES.lines.slice(1) } })
    expect(document.body.textContent).not.toContain("Top line, 1h")
  })
})
