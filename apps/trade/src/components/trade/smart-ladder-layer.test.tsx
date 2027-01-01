// @vitest-environment jsdom

import { act } from "react"
import { type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { ChartSurface } from "@/components/trade/price-chart"
import { ChartPriceAction } from "@/components/trade/chart-price-action"
import { TooltipProvider } from "@/components/ui/tooltip"
import { SmartLadderLayer } from "@/components/trade/smart-ladder-layer"
import type { ChartColors } from "@/lib/trade/chart-theme"
import type { SmartLadder } from "@/lib/trade/smart-plan"
import { createRoot, tipOf } from "@/components/trade/render-with-tooltips"

const colors: ChartColors = {
  text: "#777",
  grid: "#ddd",
  border: "#ddd",
  primary: "#00f",
  up: "#0a0",
  down: "#a00",
  warning: "#aa0",
  alert: "#70c",
  neutral: "#777",
  badgeText: "#fff",
  foreground: "theme-foreground",
  upSoft: "#afa",
  downSoft: "#faa",
}

const surface: ChartSurface = {
  width: 480,
  height: 240,
  axisWidth: 60,
  xOf: () => 0,
  xOfContainingBar: () => 0,
  timeAt: () => 0,
  barAt: () => 0,
  yOf: (price) => 200 - price,
  priceAt: (y) => 200 - y,
}

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

describe("DCA chart ladders", () => {
  it("draws and drags the last-rung stop, rejecting a drop above the last buy", async () => {
    const onMoveStop = vi.fn()
    await act(async () =>
      root.render(
        <SmartLadderLayer
          surface={surface}
          colors={colors}
          marketKey="market"
          ladders={[]}
          preview={{
            anchorPx: 110,
            rungs: [
              { px: 100, dollars: 250 },
              { px: 90, dollars: 500 },
            ],
            stopPct: 10,
            onMoveStop,
            onMove: vi.fn(),
            onResize: vi.fn(),
          }}
          tool={null}
          walletName={() => "Wallet"}
        />
      )
    )
    const line = host.querySelector<HTMLElement>("[data-dca-stop]")!
    expect(line.style.top).toBe("119px")
    expect(line.textContent).toContain("Stop loss · -$97.50")
    const button = host.querySelector(
      'button[aria-label="Move DCA stop loss"]'
    )!
    await act(async () => {
      button.dispatchEvent(
        new MouseEvent("pointerdown", {
          bubbles: true,
          button: 0,
          clientY: 119,
        })
      )
      window.dispatchEvent(
        new MouseEvent("pointerup", { bubbles: true, clientY: 125 })
      )
    })
    expect(onMoveStop).toHaveBeenCalledWith(75)
    onMoveStop.mockClear()
    await act(async () => {
      button.dispatchEvent(
        new MouseEvent("pointerdown", {
          bubbles: true,
          button: 0,
          clientY: 119,
        })
      )
      window.dispatchEvent(
        new MouseEvent("pointerup", { bubbles: true, clientY: 100 })
      )
    })
    expect(onMoveStop).not.toHaveBeenCalled()
    expect(line.style.top).toBe("119px")
  })

  it("holds a saved stop at the dropped price while saving and restores it after refusal", async () => {
    let finish!: (saved: boolean) => void
    const onReshape = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          finish = resolve
        })
    )
    const ladder = {
      id: "ladder",
      walletId: "wallet",
      marketKey: "market",
      kind: "dca",
      status: "active",
      flowRunId: null,
      plan: {
        anchorPx: 110,
        steppedDown: 0,
        reclaim: null,
        rungs: [100, 90].map((px) => ({
          px,
          sz: 1,
          status: "waiting",
          orderId: null,
          sellOrderId: null,
        })),
        exitRungs: [],
        takeProfit: null,
        stopLoss: { mode: "lastRung", pct: 10, base: null },
      },
    } as unknown as SmartLadder
    await act(async () =>
      root.render(
        <SmartLadderLayer
          surface={surface}
          colors={colors}
          marketKey="market"
          ladders={[ladder]}
          preview={null}
          tool={null}
          walletName={() => "Wallet"}
          onReshapeLadder={onReshape}
        />
      )
    )
    const button = host.querySelector(
      'button[aria-label="Move DCA stop loss"]'
    )!
    await act(async () => {
      button.dispatchEvent(
        new MouseEvent("pointerdown", {
          bubbles: true,
          button: 0,
          clientY: 119,
        })
      )
      window.dispatchEvent(
        new MouseEvent("pointerup", { bubbles: true, clientY: 125 })
      )
    })
    expect(onReshape).toHaveBeenCalledWith(ladder, { stopPx: 75 })
    expect(host.querySelector("[data-dca-stop]")?.textContent).toContain(
      "Stop loss · -$40.00"
    )
    expect(host.querySelector<HTMLElement>("[data-dca-stop]")?.style.top).toBe(
      "125px"
    )
    expect(
      Number.parseFloat(
        host.querySelector<HTMLElement>("[data-dca-ladder-summary]")!.style.top
      )
    ).toBeGreaterThan(125)
    await act(async () => finish(false))
    expect(host.querySelector("[data-dca-stop]")?.textContent).toContain(
      "Stop loss · -$28.00"
    )
    expect(host.querySelector<HTMLElement>("[data-dca-stop]")?.style.top).toBe(
      "119px"
    )
  })

  it("takes the stop off from the × on the stop line", async () => {
    const onReshape = vi.fn(async () => true)
    const ladder = {
      id: "ladder",
      walletId: "wallet",
      marketKey: "market",
      kind: "dca",
      status: "active",
      flowRunId: null,
      plan: {
        anchorPx: 110,
        steppedDown: 0,
        reclaim: null,
        rungs: [100, 90].map((px) => ({
          px,
          sz: 1,
          status: "waiting",
          orderId: null,
          sellOrderId: null,
        })),
        exitRungs: [],
        takeProfit: null,
        stopLoss: { mode: "lastRung", pct: 10, base: null },
      },
    } as unknown as SmartLadder
    await act(async () =>
      root.render(
        <SmartLadderLayer
          surface={surface}
          colors={colors}
          marketKey="market"
          ladders={[ladder]}
          preview={null}
          tool={null}
          walletName={() => "Wallet"}
          onReshapeLadder={onReshape}
        />
      )
    )

    const remove = host.querySelector<HTMLButtonElement>(
      'button[aria-label="Remove the DCA ladder\'s stop loss"]'
    )!
    await act(async () => remove.click())

    expect(onReshape).toHaveBeenCalledWith(ladder, { clearStop: true })
  })

  it("hides the stop's × on a ladder that carries no stop", async () => {
    const ladder = {
      id: "ladder",
      walletId: "wallet",
      marketKey: "market",
      kind: "dca",
      status: "active",
      flowRunId: null,
      plan: {
        anchorPx: 110,
        steppedDown: 0,
        reclaim: null,
        rungs: [100, 90].map((px) => ({
          px,
          sz: 1,
          status: "waiting",
          orderId: null,
          sellOrderId: null,
        })),
        exitRungs: [],
        takeProfit: null,
        stopLoss: null,
      },
    } as unknown as SmartLadder
    await act(async () =>
      root.render(
        <SmartLadderLayer
          surface={surface}
          colors={colors}
          marketKey="market"
          ladders={[ladder]}
          preview={null}
          tool={null}
          walletName={() => "Wallet"}
          onReshapeLadder={vi.fn(async () => true)}
        />
      )
    )

    expect(
      host.querySelector('button[aria-label="Remove the DCA ladder\'s stop loss"]')
    ).toBeNull()
  })

  it("draws the first-rung exit at the price the ladder hangs off", async () => {
    await act(async () =>
      root.render(
        <SmartLadderLayer
          surface={surface}
          colors={colors}
          marketKey="market"
          ladders={[]}
          preview={{
            anchorPx: 110,
            rungs: [
              { px: 100, dollars: 250 },
              { px: 90, dollars: 500 },
            ],
            firstRungExit: true,
            onMove: vi.fn(),
            onResize: vi.fn(),
          }}
          tool={null}
          walletName={() => "Wallet"}
        />
      )
    )
    const line = host.querySelector<HTMLElement>(
      "[data-dca-first-rung-exit]"
    )!
    expect(line.style.top).toBe("90px")
    expect(line.textContent).toBe("Sell everything above first rung")
    // Rung 1 alone: 2.5 coins bought at $100 sell at $110.
    expect(await tipOf(line.querySelector("span")!)).toContain("+$25.00")
  })

  it("draws the average exit where it lands if every rung buys", async () => {
    await act(async () =>
      root.render(
        <SmartLadderLayer
          surface={surface}
          colors={colors}
          marketKey="market"
          ladders={[]}
          preview={{
            anchorPx: 110,
            rungs: [
              { px: 100, dollars: 250 },
              { px: 50, dollars: 250 },
            ],
            averageExitPct: 10,
            onMove: vi.fn(),
            onResize: vi.fn(),
          }}
          tool={null}
          walletName={() => "Wallet"}
        />
      )
    )
    const line = host.querySelector<HTMLElement>("[data-dca-average-exit]")!
    // 2.5 + 5 = 7.5 coins for $500 is a $66.67 average; 10% above is $73.33.
    expect(parseFloat(line.style.top)).toBeCloseTo(200 - 220 / 3, 2)
    expect(line.textContent).toBe("Sell at average +10%")
    expect(await tipOf(line.querySelector("span")!)).toContain("+$50.00")
  })

  it("leaves a skipped rung out of a placed ladder's average exit", async () => {
    const ladder = {
      id: "ladder",
      walletId: "wallet",
      marketKey: "market",
      kind: "dca",
      status: "active",
      flowRunId: null,
      plan: {
        anchorPx: 110,
        steppedDown: 0,
        reclaim: null,
        rungs: [
          { px: 100, sz: 2.5, status: "waiting" },
          { px: 50, sz: 5, status: "waiting" },
          { px: 25, sz: 10, status: "skipped" },
        ].map((rung) => ({ ...rung, orderId: null, sellOrderId: null })),
        exitRungs: [],
        takeProfit: { mode: "average", pct: 10 },
        stopLoss: null,
      },
    } as unknown as SmartLadder
    await act(async () =>
      root.render(
        <SmartLadderLayer
          surface={surface}
          colors={colors}
          marketKey="market"
          ladders={[ladder]}
          preview={null}
          tool={null}
          walletName={() => "Wallet"}
        />
      )
    )
    const line = host.querySelector<HTMLElement>("[data-dca-average-exit]")!
    // The $25 rung is skipped, so the average stays $66.67 and the sell $73.33.
    expect(parseFloat(line.style.top)).toBeCloseTo(200 - 220 / 3, 2)
    expect(await tipOf(line.querySelector("span")!)).toContain("+$50.00")
  })

  it("shows order dollars instead of coin prices", async () => {
    await act(async () => {
      root.render(
        <SmartLadderLayer
          surface={surface}
          colors={colors}
          marketKey="market"
          ladders={[]}
          preview={{
            anchorPx: 110,
            rungs: [
              { px: 100, dollars: 250 },
              { px: 90, dollars: 500 },
            ],
            onMove: () => undefined,
            onResize: () => undefined,
          }}
          tool={null}
          walletName={() => "Wallet"}
        />
      )
    })

    expect(host.textContent).toContain("Rung 1 · $250")
    expect(host.textContent).toContain("Rung 2 · $500")
    expect(host.textContent).not.toContain("$100")
    expect(host.textContent).not.toContain("$90")
  })

  it("draws a rung sell at the resting order price", async () => {
    const ladder = {
      id: "ladder",
      walletId: "wallet",
      marketKey: "market",
      kind: "dca",
      status: "active",
      flowRunId: null,
      createdAt: 1,
      updatedAt: 1,
      plan: {
        anchorPx: 100,
        marketBuyFirst: true,
        rungs: [
          {
            px: 95,
            sz: 4,
            status: "filled",
            sellOrderId: "sell-1",
          },
        ],
        exitRungs: [],
        takeProfit: { mode: "prevRung", pct: null },
        stopLoss: null,
      },
    } as unknown as SmartLadder

    await act(async () => {
      root.render(
        <SmartLadderLayer
          surface={surface}
          colors={colors}
          marketKey="market"
          ladders={[ladder]}
          orders={[{ id: "sell-1", px: 105 }]}
          preview={null}
          tool={null}
          walletName={() => "Wallet"}
        />
      )
    })

    const sellTag = [...host.querySelectorAll<HTMLSpanElement>("span")].find(
      (element) => element.textContent === "Rung 1 sell · $420"
    )
    expect(sellTag?.parentElement?.style.top).toBe("95px")
    expect(sellTag?.style.color).toBe("rgb(170, 0, 0)")
    expect(sellTag?.style.borderColor).toBe("rgb(170, 0, 0)")
    expect(
      (sellTag?.previousElementSibling as HTMLElement).style.borderColor
    ).toBe("rgb(170, 0, 0)")
  })

  it("shows and drags the mirrored exits before placement", async () => {
    const onMoveExit = vi.fn()
    await act(async () => {
      root.render(
        <SmartLadderLayer
          surface={surface}
          colors={colors}
          marketKey="market"
          ladders={[]}
          preview={{
            anchorPx: 110,
            rungs: [
              { px: 100, dollars: 250 },
              { px: 90, dollars: 500 },
            ],
            exitGapPct: 0,
            onMove: () => undefined,
            onResize: () => undefined,
            onMoveExit,
          }}
          tool={null}
          walletName={() => "Wallet"}
        />
      )
    })

    expect(host.textContent).toContain("Exit rung 2 for profit at +$111.11")
    expect(host.textContent).toContain("Exit rung 1 for profit at +$52.50")
    for (const tag of host.querySelectorAll("span")) {
      if (!tag.textContent?.startsWith("Exit rung")) continue
      expect(tag.style.color).toBe("rgb(170, 0, 0)")
      expect(tag.style.borderColor).toBe("rgb(170, 0, 0)")
      expect(
        (tag.previousElementSibling as HTMLElement).style.borderColor
      ).toBe("rgb(170, 0, 0)")
    }
    const entry = [...host.querySelectorAll("span")].find((tag) =>
      tag.textContent?.startsWith("Rung 1 ·")
    )
    expect(entry?.style.color).toBe("rgb(0, 170, 0)")

    const move = host.querySelector<HTMLButtonElement>(
      'button[aria-label="Move the whole exit ladder from rung 2\'s exit"]'
    )
    await act(async () => {
      move?.dispatchEvent(
        new MouseEvent("pointerdown", {
          bubbles: true,
          button: 0,
          clientY: 80,
        })
      )
      window.dispatchEvent(
        new MouseEvent("pointerup", { bubbles: true, clientY: 70 })
      )
    })

    expect(onMoveExit).toHaveBeenCalledWith(0, 130)
  })

  it("moves the complete ladder from any rung and resizes from the deepest handle", async () => {
    const onMove = vi.fn()
    const onResize = vi.fn()
    await act(async () => {
      root.render(
        <SmartLadderLayer
          surface={surface}
          colors={colors}
          marketKey="market"
          ladders={[]}
          preview={{
            anchorPx: 110,
            rungs: [
              { px: 100, dollars: 250 },
              { px: 90, dollars: 500 },
            ],
            onMove,
            onResize,
          }}
          tool={null}
          walletName={() => "Wallet"}
        />
      )
    })

    const move = host.querySelector<HTMLButtonElement>(
      'button[aria-label="Move the whole DCA ladder from rung 1"]'
    )
    await act(async () => {
      move?.dispatchEvent(
        new MouseEvent("pointerdown", { bubbles: true, clientY: 100 })
      )
      window.dispatchEvent(
        new MouseEvent("pointerup", { bubbles: true, clientY: 80 })
      )
    })
    // Rung 1 moved from $100 to $120, so the $110 anchor moves by the same 1.2×.
    expect(onMove).toHaveBeenCalledWith(132)

    const resize = host.querySelector<HTMLButtonElement>(
      'button[aria-label="Expand or contract the DCA ladder"]'
    )
    await act(async () => {
      resize?.dispatchEvent(
        new MouseEvent("pointerdown", { bubbles: true, clientY: 110 })
      )
      window.dispatchEvent(
        new MouseEvent("pointerup", { bubbles: true, clientY: 120 })
      )
    })
    expect(onResize).toHaveBeenCalledWith(80)
  })

  it("leaves the ladder unchanged when its drag handle is only clicked", async () => {
    const onMove = vi.fn()
    const onResize = vi.fn()
    await act(async () => {
      root.render(
        <SmartLadderLayer
          surface={surface}
          colors={colors}
          marketKey="market"
          ladders={[]}
          preview={{
            anchorPx: 110,
            rungs: [
              { px: 100, dollars: 250 },
              { px: 90, dollars: 500 },
            ],
            onMove,
            onResize,
          }}
          tool={null}
          walletName={() => "Wallet"}
        />
      )
    })

    const move = host.querySelector<HTMLButtonElement>(
      'button[aria-label="Move the whole DCA ladder from rung 1"]'
    )
    await act(async () => {
      move?.dispatchEvent(
        new MouseEvent("pointerdown", { bubbles: true, clientY: 100 })
      )
      window.dispatchEvent(
        new MouseEvent("pointerup", { bubbles: true, clientY: 100 })
      )
    })

    expect(onMove).not.toHaveBeenCalled()
    expect(onResize).not.toHaveBeenCalled()
  })

  it("waits for a saved move before accepting another drag", async () => {
    let finish: (saved: boolean) => void = () => undefined
    const onMove = vi.fn(
      () => new Promise<boolean>((resolve) => (finish = resolve))
    )
    await act(async () => {
      root.render(
        <SmartLadderLayer
          surface={surface}
          colors={colors}
          marketKey="market"
          ladders={[]}
          preview={{
            anchorPx: 110,
            rungs: [{ px: 100, dollars: 250 }],
            onMove,
            onResize: () => undefined,
          }}
          tool={null}
          walletName={() => "Wallet"}
        />
      )
    })

    const move = () =>
      host.querySelector<HTMLButtonElement>(
        'button[aria-label="Move the whole DCA ladder from rung 1"]'
      )
    await act(async () => {
      move()?.dispatchEvent(
        new MouseEvent("pointerdown", { bubbles: true, clientY: 100 })
      )
      window.dispatchEvent(
        new MouseEvent("pointerup", { bubbles: true, clientY: 80 })
      )
    })
    await act(async () => {
      move()?.dispatchEvent(
        new MouseEvent("pointerdown", { bubbles: true, clientY: 80 })
      )
      window.dispatchEvent(
        new MouseEvent("pointerup", { bubbles: true, clientY: 60 })
      )
    })

    expect(onMove).toHaveBeenCalledOnce()
    await act(async () => finish(true))
  })

  it.each(["rung", "summary"])(
    "moves placed entries and exits together from the %s",
    async (handle) => {
      const reshape = vi.fn(async () => true)
      const ladder = {
        id: "ladder",
        walletId: "wallet",
        marketKey: "market",
        kind: "dca",
        status: "active",
        flowRunId: null,
        createdAt: 1,
        updatedAt: 1,
        plan: {
          anchorPx: 110,
          steppedDown: 0,
          reclaim: null,
          rungs: [
            {
              px: 100,
              sz: 2.5,
              budget: 250,
              status: "waiting",
              orderId: null,
              sellOrderId: null,
              dead: false,
              touched: false,
            },
            {
              px: 90,
              sz: 5,
              budget: 450,
              status: "waiting",
              orderId: null,
              sellOrderId: null,
              dead: false,
              touched: false,
            },
          ],
          exitRungs: [],
          takeProfit: { mode: "exitLadder", pct: null, exitGapPct: 0 },
          stopLoss: null,
        },
      } as unknown as SmartLadder

      await act(async () => {
        root.render(
          <SmartLadderLayer
            surface={surface}
            colors={colors}
            marketKey="market"
            ladders={[ladder]}
            preview={null}
            tool={null}
            walletName={() => "Wallet"}
            onReshapeLadder={reshape}
          />
        )
      })

      const move = host.querySelector<HTMLButtonElement>(
        handle === "rung"
          ? 'button[aria-label="Move the whole DCA ladder from rung 1"]'
          : 'button[aria-label="Move the whole DCA ladder from summary"]'
      )
      expect(move).not.toBeNull()
      const exitTops = () =>
        [
          ...host.querySelectorAll<HTMLButtonElement>(
            'button[aria-label^="Move the whole exit ladder"]'
          ),
        ].map((button) =>
          Number.parseFloat(button.closest("span")!.parentElement!.style.top)
        )
      const originalExits = exitTops()
      expect(originalExits).toHaveLength(2)
      const ladderBar = host.querySelector<HTMLElement>(
        "[data-dca-ladder-summary]"
      )
      const rungTops = () =>
        [
          ...host.querySelectorAll<HTMLButtonElement>(
            'button[aria-label^="Move the whole DCA ladder from rung"]'
          ),
        ].map((button) => button.closest("span")?.parentElement?.style.top)
      // The ladder-wide controls are a footer below the lowest rung. The summary
      // must not cover a priced rung or exit.
      expect(ladderBar?.style.top).toBe("138px")
      expect(rungTops()).toEqual(["100px", "110px"])
      expect(ladderBar?.querySelector(".border-t")).toBeNull()

      await act(async () => {
        move?.dispatchEvent(
          new MouseEvent("pointerdown", {
            bubbles: true,
            clientY: handle === "rung" ? 100 : 138,
          })
        )
        window.dispatchEvent(
          new MouseEvent("pointermove", {
            bubbles: true,
            clientY: handle === "rung" ? 80 : 118,
          })
        )
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => resolve())
        )
      })
      // Rung 1 moved from $100 to $120 and rung 2 moved to $108. The footer
      // follows the lowest rung in the same frame, before the server sees the
      // drop.
      expect(exitTops()).toEqual(
        originalExits.map((y) => 200 - (200 - y) * 1.2)
      )
      expect(ladderBar?.style.top).toBe("120px")
      expect(rungTops()).toEqual(["80px", "92px"])

      await act(async () => {
        window.dispatchEvent(
          new MouseEvent("pointerup", {
            bubbles: true,
            clientY: handle === "rung" ? 80 : 118,
          })
        )
      })

      expect(reshape).toHaveBeenCalledWith(ladder, { anchorPx: 132 })
      expect(
        host.querySelector(
          'button[aria-label="Expand or contract the DCA ladder"]'
        )
      ).not.toBeNull()
    }
  )

  it("draws waiting, armed, and sold exit-ladder levels distinctly", async () => {
    const ladder = {
      id: "ladder",
      walletId: "wallet",
      marketKey: "market",
      kind: "dca",
      status: "active",
      flowRunId: null,
      createdAt: 1,
      updatedAt: 1,
      plan: {
        anchorPx: 110,
        rungs: [
          { px: 100, sz: 2, status: "filled", sellOrderId: null },
          { px: 90, sz: 4, status: "filled", sellOrderId: null },
          { px: 81, sz: 6, status: "filled", sellOrderId: null },
        ],
        exitRungs: [
          { status: "waiting", orderId: "exit-1", armedSz: 6 },
          { status: "waiting", orderId: null, armedSz: 0 },
          { status: "sold", orderId: null, armedSz: 0 },
        ],
        takeProfit: { mode: "exitLadder", pct: null, exitGapPct: 0 },
        stopLoss: null,
      },
    } as unknown as SmartLadder

    await act(async () => {
      root.render(
        <SmartLadderLayer
          surface={surface}
          colors={colors}
          marketKey="market"
          ladders={[ladder]}
          preview={null}
          tool={null}
          readOnly
          walletName={() => "Wallet"}
        />
      )
    })

    expect(host.textContent).toContain("Exit rung 3 for profit at +$174.00")
    expect(host.textContent).toContain("Exit rung 2 for profit at +$124.00")
    expect(host.textContent).not.toContain("Exit rung 1")
    const armed = [...host.querySelectorAll("span")].find((element) =>
      element.textContent?.startsWith("Exit rung 3 for profit at")
    )?.previousElementSibling
    const waiting = [...host.querySelectorAll("span")].find((element) =>
      element.textContent?.startsWith("Exit rung 2 for profit at")
    )?.previousElementSibling
    expect(armed?.className).not.toContain("border-dashed")
    expect(waiting?.className).toContain("border-dashed")
    for (const line of [armed, waiting]) {
      expect((line as HTMLElement).style.borderColor).toBe("rgb(170, 0, 0)")
      const tag = line?.nextElementSibling as HTMLElement
      expect(tag.style.color).toBe("rgb(170, 0, 0)")
      expect(tag.style.borderColor).toBe("rgb(170, 0, 0)")
    }
  })

  it("drags every placed exit from any exit label", async () => {
    let finish: (saved: boolean) => void = () => undefined
    const reshape = vi.fn(
      () => new Promise<boolean>((resolve) => (finish = resolve))
    )
    const ladder = {
      id: "ladder",
      walletId: "wallet",
      marketKey: "market",
      kind: "dca",
      status: "active",
      flowRunId: null,
      createdAt: 1,
      updatedAt: 1,
      plan: {
        anchorPx: 110,
        rungs: [
          { px: 100, sz: 2, status: "filled", sellOrderId: null },
          { px: 90, sz: 4, status: "filled", sellOrderId: null },
        ],
        exitRungs: [
          { status: "waiting", orderId: "exit-1", armedSz: 4 },
          { status: "waiting", orderId: null, armedSz: 0 },
        ],
        takeProfit: { mode: "exitLadder", pct: null, exitGapPct: 0 },
        stopLoss: null,
      },
    } as unknown as SmartLadder

    await act(async () => {
      root.render(
        <SmartLadderLayer
          surface={surface}
          colors={colors}
          marketKey="market"
          ladders={[ladder]}
          preview={null}
          tool={null}
          walletName={() => "Wallet"}
          onReshapeLadder={reshape}
        />
      )
    })

    const move = host.querySelector<HTMLButtonElement>(
      'button[aria-label="Move the whole exit ladder from rung 2\'s exit"]'
    )
    await act(async () => {
      move?.dispatchEvent(
        new MouseEvent("pointerdown", {
          bubbles: true,
          button: 0,
          clientY: 80,
        })
      )
      window.dispatchEvent(
        new MouseEvent("pointerup", { bubbles: true, clientY: 70 })
      )
    })

    expect(reshape).toHaveBeenCalledWith(ladder, {
      exitIndex: 0,
      exitPx: 130,
    })

    await act(async () => {
      move?.dispatchEvent(
        new MouseEvent("pointerdown", {
          bubbles: true,
          button: 0,
          clientY: 70,
        })
      )
      window.dispatchEvent(
        new MouseEvent("pointerup", { bubbles: true, clientY: 60 })
      )
    })
    expect(reshape).toHaveBeenCalledTimes(1)

    await act(async () => {
      move?.dispatchEvent(
        new MouseEvent("pointerdown", {
          bubbles: true,
          button: 2,
          clientY: 80,
        })
      )
    })
    expect(reshape).toHaveBeenCalledTimes(1)
    await act(async () => finish(true))
  })
})


it("hides the price shortcut over DCA rung controls and restores it clear of them", async () => {
  host.dataset.slot = "chart-ready"
  await act(async () => root.render(
    <TooltipProvider>
      <SmartLadderLayer surface={surface} colors={colors} marketKey="market"
        ladders={[]} tool={null} walletName={() => "Wallet"}
        preview={{ anchorPx: 110, rungs: [{ px: 100, dollars: 250 }],
          stopPct: 10, onMove: vi.fn(), onResize: vi.fn(), onMoveStop: vi.fn() }} />
      <ChartPriceAction surface={surface} onOpen={vi.fn()} />
    </TooltipProvider>
  ))
  const bar = host.querySelector('[aria-label="Move the whole DCA ladder from rung 1"]')!.parentElement!
  vi.spyOn(bar, "getBoundingClientRect").mockReturnValue(new DOMRect(300, 88, 180, 24))
  const move = async (clientY: number) => act(async () => {
    host.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: 50, clientY }))
    await new Promise((resolve) => requestAnimationFrame(resolve))
  })
  const shortcut = () => host.querySelector('[aria-label="Actions at cursor price"]')
  await move(140)
  expect(shortcut()).not.toBeNull()
  await move(100)
  expect(shortcut()).toBeNull()
  await move(140)
  expect(shortcut()).not.toBeNull()
})

describe("moving a DCA ladder with the arrow keys", () => {
  const handle = (label: string) =>
    host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!
  async function key(label: string, name: string) {
    const event = new KeyboardEvent("keydown", {
      key: name,
      bubbles: true,
      cancelable: true,
    })
    handle(label).focus()
    await act(async () => void handle(label).dispatchEvent(event))
    return event.defaultPrevented
  }
  const MOVE = "Move the whole DCA ladder from rung 1"
  const RESIZE = "Expand or contract the DCA ladder"
  const STOP = "Move DCA stop loss"
  const SUMMARY = "Move the whole DCA ladder from summary"
  const EXIT = "Move the whole exit ladder from rung 2's exit"

  // One screen pixel is one dollar here, so a key moves a line by $8.
  async function drawPreview(tool: string | null = null) {
    const moves = {
      onMove: vi.fn(),
      onResize: vi.fn(),
      onMoveStop: vi.fn(),
      onMoveExit: vi.fn(),
    }
    await act(async () =>
      root.render(
        <SmartLadderLayer
          surface={surface}
          colors={colors}
          marketKey="market"
          ladders={[]}
          preview={{
            anchorPx: 110,
            rungs: [
              { px: 100, dollars: 250 },
              { px: 90, dollars: 500 },
            ],
            stopPct: 10,
            exitGapPct: 0,
            ...moves,
          }}
          tool={tool}
          walletName={() => "Wallet"}
        />
      )
    )
    return moves
  }

  it("moves each handle one step up or down, through the same path as a drag", async () => {
    const moves = await drawPreview()
    expect(await key(MOVE, "ArrowUp")).toBe(true)
    expect(moves.onMove.mock.lastCall?.[0]).toBeCloseTo(118.8, 9)
    await key(MOVE, "ArrowDown")
    expect(moves.onMove.mock.lastCall?.[0]).toBeCloseTo(101.2, 9)

    await key(RESIZE, "ArrowUp")
    expect(moves.onResize).toHaveBeenLastCalledWith(98)
    await key(RESIZE, "ArrowDown")
    expect(moves.onResize).toHaveBeenLastCalledWith(82)

    await key(STOP, "ArrowUp")
    expect(moves.onMoveStop).toHaveBeenLastCalledWith(89)
    await key(STOP, "ArrowDown")
    expect(moves.onMoveStop).toHaveBeenLastCalledWith(73)

    await key(EXIT, "ArrowUp")
    expect(moves.onMoveExit).toHaveBeenLastCalledWith(0, 118)
  })

  it("leaves other keys alone, and every key while a paint tool is held", async () => {
    const moves = await drawPreview()
    for (const name of ["Escape", "Enter", "ArrowLeft", "Tab"])
      expect(await key(MOVE, name)).toBe(false)
    expect(moves.onMove).not.toHaveBeenCalled()

    const held = await drawPreview("trend")
    expect(await key(MOVE, "ArrowUp")).toBe(false)
    expect(held.onMove).not.toHaveBeenCalled()
  })

  function placed(patch: object = {}) {
    return {
      id: "ladder",
      walletId: "wallet",
      marketKey: "market",
      kind: "dca",
      status: "active",
      flowRunId: null,
      createdAt: 1,
      updatedAt: 1,
      plan: {
        anchorPx: 110,
        steppedDown: 0,
        reclaim: null,
        rungs: [100, 90].map((px) => ({
          px,
          sz: 1,
          status: "waiting",
          orderId: null,
          sellOrderId: null,
        })),
        exitRungs: [],
        takeProfit: null,
        // The stop sits at $84.60, so one step up would put it over the last buy.
        stopLoss: { mode: "lastRung", pct: 6, base: null },
        ...patch,
      },
    } as unknown as SmartLadder
  }
  async function drawPlaced(
    ladder: SmartLadder,
    reshape: (ladder: SmartLadder, change: object) => Promise<boolean>,
    readOnly = false
  ) {
    await act(async () =>
      root.render(
        <SmartLadderLayer
          surface={surface}
          colors={colors}
          marketKey="market"
          ladders={[ladder]}
          preview={null}
          tool={null}
          readOnly={readOnly}
          walletName={() => "Wallet"}
          onReshapeLadder={reshape}
        />
      )
    )
  }

  it("sends one move at a time for a placed ladder and keeps the keyboard on the handle", async () => {
    let finish!: (saved: boolean) => void
    const reshape = vi.fn(
      () => new Promise<boolean>((resolve) => (finish = resolve))
    )
    const ladder = placed()
    await drawPlaced(ladder, reshape)

    await key(SUMMARY, "ArrowUp")
    expect(reshape).toHaveBeenCalledExactlyOnceWith(ladder, {
      anchorPx: expect.closeTo(118.8, 9),
    })
    // A held key repeats while the exchange is still answering.
    expect(await key(SUMMARY, "ArrowUp")).toBe(true)
    await key(MOVE, "ArrowDown")
    expect(reshape).toHaveBeenCalledOnce()

    handle(SUMMARY).focus()
    await act(async () => finish(false))
    expect(document.activeElement).toBe(handle(SUMMARY))
    await key(SUMMARY, "ArrowDown")
    expect(reshape).toHaveBeenCalledTimes(2)
    await act(async () => finish(true))
  })

  it("sends nothing for a price the ladder cannot take, and stays ready", async () => {
    const reshape = vi.fn(async () => true)
    await drawPlaced(placed(), reshape)
    await key(STOP, "ArrowUp")
    expect(reshape).not.toHaveBeenCalled()
    await key(STOP, "ArrowDown")
    expect(reshape).toHaveBeenCalledOnce()
  })

  it("moves the exits of a ladder that has bought, one at a time, and none when it is read only", async () => {
    let finish!: (saved: boolean) => void
    const reshape = vi.fn(
      () => new Promise<boolean>((resolve) => (finish = resolve))
    )
    const ladder = placed({
      rungs: [100, 90].map((px) => ({
        px,
        sz: 2,
        status: "filled",
        sellOrderId: null,
      })),
      exitRungs: [
        { status: "waiting", orderId: "exit-1", armedSz: 2 },
        { status: "waiting", orderId: null, armedSz: 0 },
      ],
      takeProfit: { mode: "exitLadder", pct: null, exitGapPct: 0 },
      stopLoss: null,
    })
    await drawPlaced(ladder, reshape)
    await key(EXIT, "ArrowUp")
    await key(EXIT, "ArrowUp")
    expect(reshape).toHaveBeenCalledExactlyOnceWith(ladder, {
      exitIndex: 0,
      exitPx: 118,
    })
    await act(async () => finish(true))

    await drawPlaced(ladder, reshape, true)
    expect(handle(EXIT)).toBeNull()
    await drawPlaced(placed(), reshape, true)
    expect(handle(MOVE)).toBeNull()
    expect(handle(SUMMARY)).toBeNull()
  })
})
