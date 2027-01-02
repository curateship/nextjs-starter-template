// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/api/trade/smart-orders", () => ({
  loadSmartGridParams: vi.fn(),
}))

vi.mock("@/lib/api/trade/drawings", () => ({
  loadDrawings: vi.fn(async () => ({ drawings: [] })),
}))

vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn() }))

vi.mock("@/lib/layout/wide-screen", () => ({
  useWideScreen: () => true,
}))

import {
  GridOrderDialog,
  type GridPreview,
} from "@/components/trade/grid-order-dialog"
import { TooltipProvider } from "@/components/ui/tooltip"
import { loadDrawings } from "@/lib/api/trade/drawings"
import { loadSmartGridParams } from "@/lib/api/trade/smart-orders"
import type { MarketRow } from "@/lib/protocols/contracts"
import { showErrorToast } from "@/lib/toast/error-toast"
import type { Drawing } from "@/lib/trade/drawings"
import { defaultGridParams, type GridParams } from "@/lib/trade/grid"

Object.assign(globalThis, {
  ResizeObserver: class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
})

const market: MarketRow = {
  key: "hyperliquid:mainnet:BTC",
  marketId: "BTC",
  symbol: "BTC",
  quoteAsset: "USDC",
  subExchange: null,
  category: "crypto",
  sizeDecimals: 3,
  priceTick: null,
  minOrderValueUsd: null,
  maxLeverage: 50,
  isolatedOnly: false,
  iconUrl: null,
  price: 100,
  change24h: 0,
  volume24hUsd: 1_000_000,
  fundingHourly: 0,
  openInterestUsd: 1_000_000,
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
  vi.clearAllMocks()
})

describe("the grid window's saved settings", () => {
  const renderDialog = async (
    onPlace: React.ComponentProps<
      typeof GridOrderDialog
    >["onPlace"] = async () => false,
    onPreview: React.ComponentProps<typeof GridOrderDialog>["onPreview"] = () =>
      undefined,
    positionLeverage: number | null = null,
    otherGridsNeed = 0
  ) => {
    await act(async () => {
      root.render(
        <TooltipProvider>
          <GridOrderDialog
            state={{ px: 80, x: 20, y: 20 }}
            market={market}
            equity={1_000}
            free={800}
            takerFeeRate={0.00045}
            busy={false}
            positionLeverage={positionLeverage}
            otherGridsNeed={otherGridsNeed}
            onPreview={onPreview}
            onPlace={onPlace}
            onClose={() => undefined}
          />
        </TooltipProvider>
      )
    })
  }

  const openAdvanced = async () => {
    const button = host.querySelector<HTMLButtonElement>(
      'button[aria-label="Show Advanced settings"]'
    )
    await act(async () => button?.click())
  }

  it("starts with every field typable, and merges the saved settings when they land", async () => {
    let finishRead: (value: { params: GridParams | null }) => void = () =>
      undefined
    const read = new Promise<{ params: GridParams | null }>((resolve) => {
      finishRead = resolve
    })
    vi.mocked(loadSmartGridParams).mockReturnValue(read)

    await renderDialog()

    const rangeChoice = host.querySelector<HTMLButtonElement>("#grid-anchor")
    expect(rangeChoice?.disabled).toBe(false)

    await act(async () => {
      finishRead({ params: { ...defaultGridParams(), levels: 17 } })
      await read
    })

    const levels = host.querySelector<HTMLInputElement>("#grid-levels")
    expect(levels?.value).toBe("17")
  })

  it("never overwrites a field somebody has already typed into", async () => {
    let finishRead: (value: { params: GridParams | null }) => void = () =>
      undefined
    const read = new Promise<{ params: GridParams | null }>((resolve) => {
      finishRead = resolve
    })
    vi.mocked(loadSmartGridParams).mockReturnValue(read)

    await renderDialog()

    const levels = host.querySelector<HTMLInputElement>("#grid-levels")
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )?.set
      set?.call(levels, "9")
      levels?.dispatchEvent(new Event("input", { bubbles: true }))
    })
    expect(levels?.value).toBe("9")

    await act(async () => {
      finishRead({ params: { ...defaultGridParams(), levels: 17 } })
      await read
    })

    expect(levels?.value).toBe("9")
  })

  it("warns that an evenly split grid pairs out at a loss, and stops warning once the far rungs are bigger", async () => {
    vi.mocked(loadSmartGridParams).mockResolvedValue({ params: null })
    await renderDialog()
    await openAdvanced()

    const pairOut = host.querySelector<HTMLButtonElement>("#grid-pair-out")
    expect(pairOut).not.toBeNull()
    // Nothing is said until the switch is on.
    expect(host.textContent).not.toContain("Worst pair as drawn")

    await act(async () => pairOut?.click())
    // An even split is the default, and an even split cannot pay for itself.
    expect(host.textContent).toContain("Worst pair as drawn")
    expect(host.textContent).toContain("loses")
    expect(host.textContent).toContain("Put more of the money on the far rungs")

    // Hand-set rungs with the weight at the far end turn it round. Rows read
    // the top of the range first, so the last row is the deepest buy.
    const setValue = (input: HTMLInputElement | null, value: string) => {
      const set = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )?.set
      set?.call(input, value)
      input?.dispatchEvent(new Event("input", { bubbles: true }))
    }
    await act(async () => {
      setValue(host.querySelector<HTMLInputElement>("#grid-levels"), "4")
    })
    await act(async () => {
      host.querySelector<HTMLButtonElement>("#grid-rungs")?.click()
    })
    await act(async () => {
      const weights = ["5", "10", "20", "65"]
      host
        .querySelectorAll<HTMLInputElement>('input[id^="grid-rung-"]')
        .forEach((row, index) => setValue(row, weights[index]))
    })

    expect(host.textContent).toContain("Worst pair as drawn: makes")
    expect(host.textContent).not.toContain(
      "Put more of the money on the far rungs"
    )
  })

  it("does not repeat the Follow down tooltip under its checkbox", async () => {
    vi.mocked(loadSmartGridParams).mockResolvedValue({ params: null })
    await renderDialog()
    await openAdvanced()

    await act(async () => {
      host.querySelector<HTMLButtonElement>("#grid-follow-down")?.click()
    })

    expect(host.textContent).not.toContain("This keeps buying as price falls")
  })

  it("keeps follow settings inside Advanced without a folded summary", async () => {
    vi.mocked(loadSmartGridParams).mockResolvedValue({ params: null })
    await renderDialog()
    await openAdvanced()

    await act(async () => {
      host.querySelector<HTMLButtonElement>("#grid-follow")?.click()
      host.querySelector<HTMLButtonElement>("#grid-follow-down")?.click()
    })

    expect(host.textContent).not.toContain("Follows up + down")
    expect(host.textContent).not.toContain("Follows up")
    expect(host.textContent).not.toContain("Follows down")
  })

  /** The two boxes at the top of the Range card. Exactly one is always on. */
  const directionBox = (which: "long" | "short") =>
    host.querySelector<HTMLButtonElement>(`#grid-direction-${which}`)

  const sellTheRallies = async () => {
    await act(async () => directionBox("short")?.click())
  }

  it("offers both ways round, and buying is the one it opens on", async () => {
    vi.mocked(loadSmartGridParams).mockResolvedValue({ params: null })
    await renderDialog()

    expect(directionBox("long")).not.toBeNull()
    expect(directionBox("short")).not.toBeNull()
    expect(host.textContent).toContain("Long")
    expect(host.textContent).toContain("Short")
    // Buying is the one it opens on, and exactly one is ever ticked.
    expect(directionBox("long")?.getAttribute("data-state")).toBe("checked")
    expect(directionBox("short")?.getAttribute("data-state")).toBe("unchecked")
    expect(host.textContent).toContain("Sits past the range by")
    expect(host.textContent).toContain("Stop under the base")
    // The level stop is a plain checkbox row, not a card of its own: no fold
    // chevron, and its two boxes only exist while it is ticked.
    expect(
      host.querySelector('button[aria-label="Show Stop under the base"]')
    ).toBeNull()
    expect(host.querySelector("#base-stop-under")).toBeNull()
    await act(async () =>
      host.querySelector<HTMLButtonElement>("#base-stop-on")?.click()
    )
    expect(host.querySelector("#base-stop-under")).not.toBeNull()
  })

  it("never leaves the grid with no direction at all", async () => {
    vi.mocked(loadSmartGridParams).mockResolvedValue({ params: null })
    await renderDialog()

    // Clicking the box that is already on is a no-op, not an untick.
    await act(async () => directionBox("long")?.click())
    expect(directionBox("long")?.getAttribute("data-state")).toBe("checked")
    expect(host.textContent).toMatch(/Place \d+ buys/)

    // And picking one always releases the other.
    await sellTheRallies()
    expect(directionBox("long")?.getAttribute("data-state")).toBe("unchecked")
    expect(directionBox("short")?.getAttribute("data-state")).toBe("checked")

    await act(async () => directionBox("long")?.click())
    expect(directionBox("long")?.getAttribute("data-state")).toBe("checked")
    expect(directionBox("short")?.getAttribute("data-state")).toBe("unchecked")
  })

  it("rewrites the Range, Stop loss and End grid wording for a selling grid", async () => {
    vi.mocked(loadSmartGridParams).mockResolvedValue({ params: null })
    await renderDialog()

    await sellTheRallies()

    // The stop moves above the range: its summary reads as a rise.
    expect(host.textContent).toContain("+2%")
    // And the 4h level the stop can ride is a ceiling, not a floor.
    expect(host.textContent).toContain("Stop above resistance")
    expect(host.textContent).not.toContain("Stop under the base")
    // And the button says what it will actually do, in Tyler's word for it.
    const place = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent?.includes("Place")
    )
    expect(place?.textContent).toContain("shorts")
  })

  it("turns the window red the moment the grid is a short", async () => {
    vi.mocked(loadSmartGridParams).mockResolvedValue({ params: null })
    await renderDialog()

    const title = [...host.querySelectorAll<HTMLSpanElement>("span")].find(
      (span) => span.textContent === "Grid"
    )
    const placeButton = () =>
      [...host.querySelectorAll<HTMLButtonElement>("button")].find((button) =>
        button.textContent?.includes("Place")
      )
    // A buying grid is green, like every made-money figure.
    expect(title?.className).toContain("emerald")
    expect(placeButton()?.className).toContain("emerald")

    await sellTheRallies()
    expect(title?.className).toContain("destructive")
    // The green must go completely — a merged dark-mode leftover flipped a
    // red title back to green on a dark screen.
    expect(title?.className).not.toContain("emerald")
    expect(placeButton()?.className).toContain("destructive")
  }, 15_000)

  it("stays open on its own and closes from its own ×", async () => {
    vi.mocked(loadSmartGridParams).mockResolvedValue({ params: null })
    await renderDialog()

    // No backdrop: the chart underneath stays live for dragging the rungs.
    expect(host.querySelector(".fixed.inset-0")).toBeNull()
    // The way out is the header's own ×.
    expect(
      host.querySelector('button[aria-label="Close the window"]')
    ).not.toBeNull()
    // The header says the free cash — Tyler asked for it back — but never
    // the wallet's name.
    expect(host.textContent).toContain("$800.00 free")
  }, 15_000)

  it("hands the chart draggable edges, a whole-grid grip and the money on every rung", async () => {
    vi.mocked(loadSmartGridParams).mockResolvedValue({ params: null })
    let last: GridPreview | null = null
    await renderDialog(undefined, (preview) => {
      last = preview
    })

    const preview = last as GridPreview | null
    expect(preview).not.toBeNull()
    // The ends and both exits can be dragged before anything is placed…
    const upper = preview?.lines.find((one) => one.kind === "upper")
    const stop = preview?.lines.find((one) => one.kind === "stopLoss")
    expect(upper?.grip).toBe(true)
    expect(stop?.grip).toBe(true)
    expect(preview?.onMoveLine).toBeTypeOf("function")
    expect(preview?.onMoveGrid).toBeTypeOf("function")
    // …every rung says what it puts in…
    const level = preview?.lines.find((one) => one.kind === "level")
    expect(level?.usd ?? 0).toBeGreaterThan(0)
    // …and the stop says what firing it would cost.
    expect(stop?.label).toMatch(/^SL -\$/)
  }, 15_000)

  it("moves both ends together when the whole-grid grip is dragged", async () => {
    vi.mocked(loadSmartGridParams).mockResolvedValue({ params: null })
    const onPlace = vi.fn(async () => false)
    let last: GridPreview | null = null
    await renderDialog(onPlace, (preview) => {
      last = preview
    })

    // On a buying grid the range's top is the unnamed winning edge; UPPER
    // PRICE sits a step inside it, on rung 1's own price.
    let preview = last as GridPreview | null
    const topBefore = preview?.lines.find((one) => one.kind === "edge")?.px
    const upperBefore = preview?.lines.find((one) => one.kind === "upper")?.px
    const lowerBefore = preview?.lines.find((one) => one.kind === "lower")?.px
    expect(topBefore).toBeTypeOf("number")
    expect(upperBefore).toBeTypeOf("number")
    expect(lowerBefore).toBeTypeOf("number")
    expect(upperBefore ?? 0).toBeLessThan(topBefore ?? 0)

    await act(async () =>
      preview?.onMoveGrid?.({
        topPx: (topBefore ?? 0) * 1.1,
        bottomPx: (lowerBefore ?? 0) * 1.1,
      })
    )

    preview = last as GridPreview | null
    const topAfter = preview?.lines.find((one) => one.kind === "edge")?.px
    const upperAfter = preview?.lines.find((one) => one.kind === "upper")?.px
    const lowerAfter = preview?.lines.find((one) => one.kind === "lower")?.px
    expect(topAfter).toBeCloseTo((topBefore ?? 0) * 1.1, 9)
    expect(upperAfter).toBeCloseTo((upperBefore ?? 0) * 1.1, 9)
    expect(lowerAfter).toBeCloseTo((lowerBefore ?? 0) * 1.1, 9)
    expect(host.textContent).toContain("The range is where you dragged it")

    const place = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent?.includes("Place")
    )
    await act(async () => place?.click())
    expect(onPlace).toHaveBeenCalledWith(
      expect.objectContaining({
        topPx: topAfter,
        bottomPx: lowerAfter,
      })
    )
  }, 15_000)

  it("puts UPPER PRICE on rung 1 and lands rung 1 where its label is dropped", async () => {
    // Tyler, 3 Sep 2026: the upper and lower names sit on the first and last
    // rung's own prices. Dropping UPPER PRICE must therefore put RUNG 1 under
    // the hand, with the range's edge solved a step past it.
    vi.mocked(loadSmartGridParams).mockResolvedValue({
      params: { ...defaultGridParams(), levels: 4 },
    })
    let last: GridPreview | null = null
    await renderDialog(undefined, (preview) => {
      last = preview
    })
    await act(async () => Promise.resolve())

    let preview = last as GridPreview | null
    // 4 levels 2% apart around $100 is two steps each way, $96.12 to $104.04,
    // with rung 1 one step over the price at $102.
    expect(preview?.lines.find((one) => one.kind === "edge")?.px).toBeCloseTo(
      104.04,
      9
    )
    expect(preview?.lines.find((one) => one.kind === "upper")?.px).toBeCloseTo(
      102,
      9
    )
    expect(preview?.lines.find((one) => one.kind === "lower")?.px).toBeCloseTo(
      100 / 1.0404,
      9
    )

    await act(async () => preview?.onMoveLine?.("upper", 110))
    preview = last as GridPreview | null
    // Rung 1 at 110 with the bottom held at 96.12: three gaps of 4.6%, so the
    // top is one more 4.6% step up at $115.06.
    expect(preview?.lines.find((one) => one.kind === "upper")?.px).toBeCloseTo(
      110,
      6
    )
    expect(preview?.lines.find((one) => one.kind === "edge")?.px).toBeCloseTo(
      115.0598,
      3
    )
    expect(preview?.lines.find((one) => one.kind === "lower")?.px).toBeCloseTo(
      100 / 1.0404,
      9
    )
  }, 15_000)

  it("works the range's depth out from the gap between rungs", async () => {
    // Tyler, 3 Sep 2026: one box, the percent between rungs. 4 rungs 2%
    // apart around a $100 price is two steps each way: $96.12 to $104.04.
    vi.mocked(loadSmartGridParams).mockResolvedValue({
      params: { ...defaultGridParams(), levels: 4, rungGapPct: 2 },
    })
    const onPlace = vi.fn(async () => false)
    let last: GridPreview | null = null
    await renderDialog(onPlace, (preview) => {
      last = preview
    })
    await act(async () => Promise.resolve())

    expect(host.querySelector("#grid-levels-by")).toBeNull()
    expect(host.querySelector("#grid-click-depth")).toBeNull()
    expect(host.querySelector<HTMLInputElement>("#grid-gap")?.value).toBe("2")
    expect(host.textContent).toContain("Around the price−3.88% / +4.04%")
    let preview = last as GridPreview | null
    expect(preview?.lines.find((one) => one.kind === "edge")?.px).toBeCloseTo(
      104.04,
      9
    )
    expect(preview?.lines.find((one) => one.kind === "lower")?.px).toBeCloseTo(
      100 / 1.0404,
      9
    )

    // A bigger gap makes a bigger range. The rung count does not move.
    const gap = host.querySelector<HTMLInputElement>("#grid-gap")
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )?.set
      set?.call(gap, "4")
      gap?.dispatchEvent(new Event("input", { bubbles: true }))
    })
    preview = last as GridPreview | null
    expect(preview?.levelCount).toBe(4)
    expect(preview?.lines.find((one) => one.kind === "lower")?.px).toBeCloseTo(
      100 / 1.0816,
      9
    )
    expect(host.textContent).toContain(
      "Around the price−7.54% / +8.16%"
    )

    const place = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent?.includes("Place")
    )
    await act(async () => place?.click())
    expect(onPlace).toHaveBeenCalledWith(
      expect.objectContaining({
        bottomPx: expect.closeTo(100 / 1.0816, 6),
        topPx: expect.closeTo(108.16, 6),
        params: expect.objectContaining({
          levels: 4,
          rungGapPct: 4,
          abovePct: expect.closeTo(8.16, 6),
          rangePct: expect.closeTo(7.5444, 3),
          takeProfitPct: 4,
          stopLoss: expect.objectContaining({ underPct: 4 }),
        }),
      })
    )
  }, 15_000)

  it("hangs the rungs under a click one gap apart", async () => {
    // 3 rungs 4.75% apart under a $80 click: the click is rung 1, so the
    // deepest rung is two steps below it, 80 / 1.0475 / 1.0475 = $72.91, and
    // the range's top sits one more step above the click.
    vi.mocked(loadSmartGridParams).mockResolvedValue({
      params: {
        ...defaultGridParams(),
        anchor: "click",
        levels: 3,
        rungGapPct: 4.75,
      },
    })
    let last: GridPreview | null = null
    await renderDialog(undefined, (preview) => {
      last = preview
    })
    await act(async () => Promise.resolve())
    expect(host.textContent).toContain("Reaches below your click8.86%")
    const preview = last as GridPreview | null
    expect(preview?.lines.find((one) => one.kind === "upper")?.px).toBeCloseTo(
      80,
      6
    )
    expect(preview?.lines.find((one) => one.kind === "lower")?.px).toBeCloseTo(
      80 / 1.0475 ** 2,
      6
    )
    expect(preview?.lines.find((one) => one.kind === "edge")?.px).toBeCloseTo(
      83.8,
      6
    )
  }, 15_000)

  it("moves only the dragged edge of a click-hung range", async () => {
    // Tyler's rule: dragging an edge moves THAT edge, one for one. The
    // click-hung range cannot say that in its one depth field, so the drop
    // becomes a hand-set range in plain prices, and the window says so.
    vi.mocked(loadSmartGridParams).mockResolvedValue({
      params: { ...defaultGridParams(), anchor: "click" },
    })
    let last: GridPreview | null = null
    await renderDialog(undefined, (preview) => {
      last = preview
    })
    await act(async () => Promise.resolve())

    let preview = last as GridPreview | null
    const upper = preview?.lines.find((one) => one.kind === "upper")
    const lowerBefore = preview?.lines.find((one) => one.kind === "lower")
    expect(upper?.grip).toBe(true)
    expect(lowerBefore?.grip).toBe(true)

    const dropPx = (upper?.px ?? 0) * 1.04
    await act(async () => preview?.onMoveLine?.("upper", dropPx))

    preview = last as GridPreview | null
    const upperAfter = preview?.lines.find((one) => one.kind === "upper")
    const lowerAfter = preview?.lines.find((one) => one.kind === "lower")
    // The dragged edge lands where it was dropped; the other does not move.
    expect(upperAfter?.px).toBeCloseTo(dropPx, 9)
    expect(lowerAfter?.px).toBeCloseTo(lowerBefore?.px ?? 0, 9)
    // The window says the range is hand-set now.
    expect(host.textContent).toContain("The range is where you dragged it")

    // Typing a depth takes the range back from the drag.
    const depth = host.querySelector<HTMLInputElement>("#grid-gap")
    expect(depth).not.toBeNull()
    await act(async () => {
      // Through the native setter, or React's controlled input ignores it.
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )?.set?.call(depth, "12")
      depth!.dispatchEvent(new Event("input", { bubbles: true }))
    })
    expect(host.textContent).not.toContain("The range is where you dragged it")
  }, 15_000)

  it("sends the chosen direction with the grid", async () => {
    vi.mocked(loadSmartGridParams).mockResolvedValue({ params: null })
    const onPlace = vi.fn(async () => false)
    await renderDialog(onPlace)

    await sellTheRallies()
    const place = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent?.includes("Place")
    )
    await act(async () => place?.click())

    expect(onPlace).toHaveBeenCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({ direction: "short" }),
      })
    )
  })

  it("places a watched grid without reserving its levels from today's free cash", async () => {
    // The window no longer even hears about free cash — it sizes from the
    // account's worth alone, which is this test's whole point.
    vi.mocked(loadSmartGridParams).mockResolvedValue({ params: null })
    const onPlace = vi.fn(async () => true)
    await renderDialog(onPlace)

    const place = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent?.startsWith("Place")
    )
    await act(async () => place?.click())

    expect(host.textContent).not.toContain("nothing would fit")
    expect(onPlace).toHaveBeenCalledOnce()
  })

  it("warns, and still places, when the wallet's grids promise more than it has free", async () => {
    vi.mocked(loadSmartGridParams).mockResolvedValue({ params: null })
    const onPlace = vi.fn(async () => true)
    await renderDialog(onPlace, undefined, null, 790)

    expect(host.textContent).toContain(
      "Your grids on this wallet would need"
    )
    expect(host.textContent).toContain("and it has $800.00 free")
    const place = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent?.startsWith("Place")
    )
    await act(async () => place?.click())
    expect(onPlace).toHaveBeenCalledOnce()
  })

  it("says nothing about money when the wallet's grids fit in what is free", async () => {
    vi.mocked(loadSmartGridParams).mockResolvedValue({ params: null })
    await renderDialog(undefined, undefined, null, 0)
    expect(host.textContent).not.toContain("Your grids on this wallet")
  })

  it("asks how far ABOVE a click a selling grid reaches", async () => {
    vi.mocked(loadSmartGridParams).mockResolvedValue({
      params: { ...defaultGridParams(), anchor: "click" },
    })
    await renderDialog()
    await act(async () => Promise.resolve())

    expect(host.textContent).toContain("Reaches below your click")
    await sellTheRallies()
    expect(host.textContent).toContain("Reaches above your click")
    expect(host.textContent).not.toContain("Reaches below your click")
  })

  it("sends the reverse-when-stopped switch with the grid", async () => {
    vi.mocked(loadSmartGridParams).mockResolvedValue({ params: null })
    const onPlace = vi.fn(async () => false)
    await renderDialog(onPlace)

    const box = host.querySelector<HTMLButtonElement>("#grid-reverse-on")
    expect(box).not.toBeNull()
    // Off by default: an automatic flip is opted into, never inherited.
    expect(box?.getAttribute("data-state")).toBe("unchecked")
    await act(async () => box?.click())

    const place = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent?.includes("Place")
    )
    await act(async () => place?.click())

    expect(onPlace).toHaveBeenCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({ reverseWhenStopped: true }),
      })
    )
  })

  it("keeps leverage in the Range card and sends it with the grid", async () => {
    vi.mocked(loadSmartGridParams).mockResolvedValue({ params: null })
    const onPlace = vi.fn(async () => false)
    await renderDialog(onPlace)

    // Beside Share of account, without opening Advanced settings.
    const leverage = host.querySelector<HTMLElement>("#grid-leverage")
    expect(leverage).not.toBeNull()
    expect(
      leverage!.compareDocumentPosition(host.querySelector("#grid-pot")!) &
        Node.DOCUMENT_POSITION_PRECEDING
    ).toBeTruthy()
    expect(
      host.querySelector('button[aria-label="Show Advanced settings"]')
    ).not.toBeNull()
    expect(leverage?.getAttribute("role")).toBe("slider")
    expect(leverage?.getAttribute("aria-label")).toBe("Leverage")
    expect(leverage?.getAttribute("aria-valuenow")).toBe("1")
    for (let step = 0; step < 2; step++) {
      await act(async () => {
        leverage?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })
        )
      })
    }
    expect(leverage?.getAttribute("aria-valuenow")).toBe("3")

    const place = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent?.includes("Place")
    )
    await act(async () => place?.click())

    expect(onPlace).toHaveBeenCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({ leverage: 3 }),
      })
    )
  })

  it("uses the leverage already fixed by a held position", async () => {
    vi.mocked(loadSmartGridParams).mockResolvedValue({ params: null })
    await renderDialog(undefined, undefined, 2)

    const leverage = host.querySelector<HTMLElement>("#grid-leverage")
    expect(leverage?.getAttribute("aria-valuenow")).toBe("2")
    expect(leverage?.hasAttribute("data-disabled")).toBe(true)
  })

  it("keeps End grid on when the grid follows price up", async () => {
    vi.mocked(loadSmartGridParams).mockResolvedValue({ params: null })
    const onPlace = vi.fn(async () => false)
    await renderDialog(onPlace)
    await openAdvanced()

    await act(async () => {
      host.querySelector<HTMLButtonElement>("#grid-follow")?.click()
    })

    expect(host.textContent).toContain("End grid")
    expect(
      host
        .querySelector<HTMLButtonElement>("#grid-tp-on")
        ?.getAttribute("aria-checked")
    ).toBe("true")

    const place = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent?.includes("Place")
    )
    await act(async () => place?.click())

    expect(onPlace).toHaveBeenCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({
          follow: true,
          takeProfitPct: expect.any(Number),
        }),
      })
    )
  })

  it("draws End grid above today's price when the clicked range is below it", async () => {
    vi.mocked(loadSmartGridParams).mockResolvedValue({
      params: { ...defaultGridParams(), anchor: "click", rungGapPct: 5 },
    })
    const onPreview = vi.fn((_preview: GridPreview | null) => undefined)

    await renderDialog(async () => false, onPreview)
    await act(async () => Promise.resolve())

    const previews = onPreview.mock.calls
      .map(([preview]) => preview)
      .filter((preview) => preview !== null)
    const endGrid = previews
      .at(-1)
      ?.lines.find((line) => line.kind === "takeProfit")

    // One gap, 5%, above today's $100 price: the range hangs under the click.
    expect(endGrid?.px).toBeCloseTo(105, 9)
  })

  it("keeps the repeated price details out of the window", async () => {
    vi.mocked(loadSmartGridParams).mockResolvedValue({ params: null })
    await renderDialog()

    expect(host.textContent).not.toContain("Price now")
    expect(host.textContent).not.toContain("Top buy, where you clicked")
    expect(host.textContent).not.toContain("Step between levels")
  })

  it("puts the account share in Range and has no split dropdown", async () => {
    vi.mocked(loadSmartGridParams).mockResolvedValue({ params: null })
    await renderDialog()

    const rangeCard = host
      .querySelector("#grid-pot")
      ?.parentElement?.closest<HTMLDivElement>("div.rounded-lg")
    expect(rangeCard?.textContent).toContain("Range")
    expect(rangeCard?.textContent).toContain("Share of account %")
    expect(host.textContent).not.toContain("Money")
    expect(host.textContent).not.toContain("Split between levels")
    expect(host.textContent).not.toContain("Double at every level down")
    expect(host.querySelector("#grid-sizing")).toBeNull()
  })

  it("places evenly even when saved settings still say double", async () => {
    vi.mocked(loadSmartGridParams).mockResolvedValue({
      params: { ...defaultGridParams(), sizing: "double" },
    })
    const onPlace = vi.fn(async () => false)
    await renderDialog(onPlace)
    await act(async () => Promise.resolve())

    const place = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent?.includes("Place")
    )
    await act(async () => place?.click())

    expect(onPlace).toHaveBeenCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({ sizing: "even" }),
      })
    )
  })

  // Tyler, 22 Sep 2026: the Stop loss card gets its own on/off box, so a grid
  // can be placed with no stop at all. Before this every placed grid carried
  // one and the window had no way to say otherwise.
  it("opens with the stop on and places one", async () => {
    vi.mocked(loadSmartGridParams).mockResolvedValue({ params: null })
    const onPlace = vi.fn(async () => false)
    await renderDialog(onPlace)
    await act(async () => Promise.resolve())

    expect(host.querySelector("#grid-sl-on")?.getAttribute("data-state")).toBe(
      "checked"
    )
    expect(host.textContent).toContain("Sits past the range by")

    const place = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent?.includes("Place")
    )
    await act(async () => place?.click())

    expect(onPlace).toHaveBeenCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({
          stopLoss: expect.objectContaining({ underPct: expect.any(Number) }),
        }),
      })
    )
  })

  it("keeps End grid in Advanced settings as a tick box tied to the gap", async () => {
    // Tyler, 3 Sep 2026: no card and no percent of its own. End grid sits
    // one gap past the range and is switched on or off from Advanced.
    vi.mocked(loadSmartGridParams).mockResolvedValue({ params: null })
    const onPlace = vi.fn(async () => false)
    await renderDialog(onPlace)
    expect(host.querySelector("#grid-tp-on")).toBeNull()
    expect(host.querySelector("#grid-tp-pct")).toBeNull()
    await openAdvanced()
    const box = host.querySelector<HTMLButtonElement>("#grid-tp-on")
    expect(box?.getAttribute("data-state")).toBe("checked")
    expect(host.textContent).toMatch(
      /Ends past (the range|today's price) by\+2%/
    )
    await act(async () => box?.click())
    expect(host.textContent).not.toMatch(
      /Ends past (the range|today's price) by/
    )

    const place = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent?.includes("Place")
    )
    await act(async () => place?.click())
    expect(onPlace).toHaveBeenCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({
          takeProfitPct: null,
          stopLoss: expect.objectContaining({ underPct: 2 }),
        }),
      })
    )
  })

  describe("the Rungs card", () => {
    const typeInto = async (input: HTMLInputElement | null, value: string) => {
      await act(async () => {
        const set = Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          "value"
        )?.set
        set?.call(input, value)
        input?.dispatchEvent(new Event("input", { bubbles: true }))
      })
    }

    const rungBoxes = () =>
      [...host.querySelectorAll<HTMLInputElement>("input")].filter((one) =>
        one.id.startsWith("grid-rung-")
      )

    const switchOn = async () => {
      await act(async () => {
        host.querySelector<HTMLButtonElement>("#grid-rungs")?.click()
      })
    }

    const pickDirection = async (which: "long" | "short") => {
      await act(async () => {
        host
          .querySelector<HTMLButtonElement>(`#grid-direction-${which}`)
          ?.click()
      })
    }

    it("switching Long to Short turns the rows over", async () => {
      // Tyler, 29 Aug 2026: "if long was 1, 2, 3, 4, 5 then short is
      // 5, 4, 3, 2, 1". The rows stay sorted top of the range first, so
      // keeping each rung's share means the values move to the other end.
      vi.mocked(loadSmartGridParams).mockResolvedValue({
        params: { ...defaultGridParams(), levels: 4 },
      })
      await renderDialog()
      await act(async () => Promise.resolve())
      await switchOn()

      await typeInto(rungBoxes()[0], "10")
      await typeInto(rungBoxes()[1], "20")
      await typeInto(rungBoxes()[2], "30")
      await typeInto(rungBoxes()[3], "40")

      await pickDirection("short")
      expect(rungBoxes().map((one) => one.value)).toEqual([
        "40",
        "30",
        "20",
        "10",
      ])

      await pickDirection("long")
      expect(rungBoxes().map((one) => one.value)).toEqual([
        "10",
        "20",
        "30",
        "40",
      ])
    })

    it("opens saved Short rungs with the biggest amount at the top", async () => {
      vi.mocked(loadSmartGridParams).mockResolvedValue({
        params: {
          ...defaultGridParams(),
          direction: "short",
          levels: 5,
          manualSizing: true,
          manualRungPcts: [10, 15, 20, 25, 30],
        },
      })
      const onPlace = vi.fn(async () => false)
      await renderDialog(onPlace)
      await act(async () => Promise.resolve())

      expect(rungBoxes().map((one) => one.value)).toEqual([
        "30",
        "25",
        "20",
        "15",
        "10",
      ])

      const place = [
        ...host.querySelectorAll<HTMLButtonElement>("button"),
      ].find((button) => button.textContent?.includes("Place"))
      await act(async () => place?.click())
      expect(onPlace).toHaveBeenCalledWith(
        expect.objectContaining({
          params: expect.objectContaining({
            direction: "short",
            manualRungPcts: [30, 25, 20, 15, 10],
          }),
        })
      )
    })

    it("keeps remembered weights and still uses the complete pot", async () => {
      vi.mocked(loadSmartGridParams).mockResolvedValue({
        params: {
          ...defaultGridParams(),
          levels: 3,
          manualSizing: true,
          manualRungPcts: [10, 15, 20],
        },
      })
      await renderDialog()
      await act(async () => Promise.resolve())

      expect(rungBoxes().map((one) => Number(one.value))).toEqual([10, 15, 20])
      expect(host.textContent).toContain("Grid uses100% · $")
    })

    it("sends the mirror after the direction is switched", async () => {
      // The rows are held against prices, so what is sent is what is on
      // screen. Switching the direction turns the rows over, which is what
      // makes the two grids mirror on the chart.
      vi.mocked(loadSmartGridParams).mockResolvedValue({
        params: { ...defaultGridParams(), levels: 4 },
      })
      const sent: number[][] = []
      const onPlace = vi.fn(
        async (input: { params: { manualRungPcts: number[] | null } }) => {
          if (input.params.manualRungPcts)
            sent.push(input.params.manualRungPcts)
          return false
        }
      )
      await renderDialog(
        onPlace as unknown as React.ComponentProps<
          typeof GridOrderDialog
        >["onPlace"]
      )
      await act(async () => Promise.resolve())
      await switchOn()

      await typeInto(rungBoxes()[0], "10")
      await typeInto(rungBoxes()[1], "20")
      await typeInto(rungBoxes()[2], "30")
      await typeInto(rungBoxes()[3], "40")

      const place = () =>
        [...host.querySelectorAll<HTMLButtonElement>("button")].find((button) =>
          button.textContent?.includes("Place")
        )
      await act(async () => place()?.click())
      await pickDirection("short")
      await act(async () => place()?.click())

      expect(sent).toEqual([
        [10, 20, 30, 40],
        [40, 30, 20, 10],
      ])
    })

    it("accepts weights with any positive total and uses the complete grid pot", async () => {
      vi.mocked(loadSmartGridParams).mockResolvedValue({
        params: { ...defaultGridParams(), levels: 4 },
      })
      const onPlace = vi.fn(async () => false)
      await renderDialog(onPlace)
      await act(async () => Promise.resolve())
      await switchOn()

      await typeInto(rungBoxes()[0], "10")
      await typeInto(rungBoxes()[1], "20")
      await typeInto(rungBoxes()[2], "30")
      await typeInto(rungBoxes()[3], "20")

      expect(host.textContent).toContain("Grid uses100% · $")

      const place = [
        ...host.querySelectorAll<HTMLButtonElement>("button"),
      ].find((button) => button.textContent?.includes("Place"))
      await act(async () => place?.click())
      expect(onPlace).toHaveBeenCalledWith(
        expect.objectContaining({
          params: expect.objectContaining({
            manualRungPcts: [10, 20, 30, 20],
          }),
        })
      )
    })

    it("leaves existing weights alone when the rung count changes", async () => {
      vi.mocked(loadSmartGridParams).mockResolvedValue({
        params: { ...defaultGridParams(), levels: 3 },
      })
      await renderDialog()
      await act(async () => Promise.resolve())
      await switchOn()

      await typeInto(rungBoxes()[0], "10")
      await typeInto(rungBoxes()[1], "20")
      await typeInto(rungBoxes()[2], "70")

      const add = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
        (button) => button.textContent?.includes("Add rung")
      )
      await act(async () => add?.click())
      expect(rungBoxes().map((one) => one.value)).toEqual([
        "10",
        "20",
        "70",
        "70",
      ])

      const remove = host.querySelector<HTMLButtonElement>(
        'button[aria-label="Remove rung 4"]'
      )
      await act(async () => remove?.click())
      expect(rungBoxes().map((one) => one.value)).toEqual(["10", "20", "70"])
    })

    it("updates a rung's dollar amount while always using the complete pot", async () => {
      vi.mocked(loadSmartGridParams).mockResolvedValue({
        params: { ...defaultGridParams(), levels: 3 },
      })
      await renderDialog()
      await act(async () => Promise.resolve())
      await switchOn()

      const firstRow = () => rungBoxes()[0]?.closest("div")?.parentElement
      const before = firstRow()?.textContent
      await typeInto(rungBoxes()[0], "20")

      expect(firstRow()?.textContent).not.toBe(before)
      expect(host.textContent).toContain("Grid uses100% · $")
    })

    it("shows each rung as a share and its money, without the price", async () => {
      // The row reads like the DCA ladder's: the typed weight, then the dollars.
      // The prices live on the chart.
      vi.mocked(loadSmartGridParams).mockResolvedValue({
        params: { ...defaultGridParams(), levels: 4 },
      })
      await renderDialog()
      await act(async () => Promise.resolve())
      await switchOn()

      const row = rungBoxes()[0]?.closest("div")?.parentElement
      expect(row?.textContent).toContain("$")
      expect(row?.textContent).not.toContain("%")
      expect(row?.textContent).not.toMatch(/\$[\d,.]+ · \$/)
    })
  })

  it("opens with the box unticked when the last grid had no stop, and places none", async () => {
    vi.mocked(loadSmartGridParams).mockResolvedValue({
      params: { ...defaultGridParams(), stopLoss: null },
    })
    const onPlace = vi.fn(async () => false)
    await renderDialog(onPlace)
    await act(async () => Promise.resolve())

    const box = host.querySelector<HTMLButtonElement>("#grid-sl-on")
    expect(box?.getAttribute("data-state")).toBe("unchecked")
    // An unticked card cannot be opened, so its settings are off screen.
    expect(host.textContent).not.toContain("Sits past the range by")

    const place = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent?.includes("Place")
    )
    await act(async () => place?.click())

    expect(onPlace).toHaveBeenCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({ stopLoss: null }),
      })
    )

    // Ticking it back on brings the stop, and its distance, back.
    await act(async () => box?.click())
    expect(host.textContent).toContain("Sits past the range by")
    await act(async () => place?.click())
    expect(onPlace).toHaveBeenLastCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({
          stopLoss: expect.objectContaining({ underPct: expect.any(Number) }),
        }),
      })
    )
  })

  // These save unusual settings, which the window remembers from one test to
  // the next, so they sit below every test that opens on the defaults.
  it("puts the typed percent between every rung, whatever spread was saved", async () => {
    // Tyler, 28 Dec 2026: 12 rungs 15% apart measured 62% between two of them,
    // because the saved spread was "the same dollars apart".
    vi.mocked(loadSmartGridParams).mockResolvedValue({
      params: {
        ...defaultGridParams(),
        levels: 12,
        rungGapPct: 15,
        spacing: "even",
      },
    })
    const onPlace = vi.fn(async () => false)
    let last: GridPreview | null = null
    await renderDialog(onPlace, (preview) => {
      last = preview
    })
    await openAdvanced()
    expect(host.textContent).not.toContain("Levels spread")

    const preview = last as GridPreview | null
    const rungs = (preview?.lines ?? [])
      .filter((one) => ["upper", "level", "lower"].includes(one.kind))
      .map((one) => one.px)
      .sort((a, b) => a - b)
    expect(rungs).toHaveLength(12)
    for (let index = 1; index < rungs.length; index += 1) {
      expect(rungs[index] / rungs[index - 1]).toBeCloseTo(1.15, 9)
    }
    // Six steps each way: 1 / 1.15^6 is 43.23, and 1.15^6 is 231.31.
    expect(host.textContent).toContain(
      "Around the price−56.77% / +131.31%"
    )

    const place = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent?.includes("Place")
    )
    await act(async () => place?.click())
    expect(onPlace).toHaveBeenCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({ spacing: "compounding" }),
      })
    )
  }, 15_000)

  it("counts the gap upward under a click too, so it measures the same", async () => {
    // Tyler, 28 Dec 2026: 15 means 15 measured up the chart, wherever the range
    // hangs from. The next rung under the $80 click is 80 / 1.15.
    vi.mocked(loadSmartGridParams).mockResolvedValue({
      params: {
        ...defaultGridParams(),
        anchor: "click",
        levels: 6,
        rungGapPct: 15,
      },
    })
    let last: GridPreview | null = null
    await renderDialog(undefined, (preview) => {
      last = preview
    })
    await act(async () => Promise.resolve())
    const rungs = ((last as GridPreview | null)?.lines ?? [])
      .filter((one) => ["upper", "level", "lower"].includes(one.kind))
      .map((one) => one.px)
      .sort((a, b) => b - a)
    expect(rungs).toHaveLength(6)
    expect(rungs[0]).toBeCloseTo(80, 9)
    for (let index = 1; index < rungs.length; index += 1) {
      expect(rungs[index - 1] / rungs[index]).toBeCloseTo(1.15, 9)
    }
  }, 15_000)

  it("says when a typed gap reaches too far to place", async () => {
    vi.mocked(loadSmartGridParams).mockResolvedValue({
      params: { ...defaultGridParams(), levels: 20, rungGapPct: 40 },
    })
    const onPlace = vi.fn(async () => false)
    await renderDialog(onPlace)
    await act(async () => Promise.resolve())
    const place = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent?.includes("Place")
    )
    await act(async () => place?.click())
    expect(onPlace).not.toHaveBeenCalled()
    expect(host.textContent).toContain(
      "20 rungs 40% apart reach too far from the price."
    )
  }, 15_000)

  describe("the gap box after the range is dragged", () => {
    let last: GridPreview | null = null
    const type = async (selector: string, value: string) => {
      const box = host.querySelector<HTMLInputElement>(selector)
      await act(async () => {
        // Through the native setter, or React's controlled input ignores it.
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          "value"
        )?.set?.call(box, value)
        box?.dispatchEvent(new Event("input", { bubbles: true }))
      })
    }
    const gapBox = () => host.querySelector<HTMLInputElement>("#grid-gap")?.value
    const linePx = (kind: string) =>
      last?.lines.find((one) => one.kind === kind)?.px ?? 0
    const open = async (over: Partial<ReturnType<typeof defaultGridParams>>) => {
      vi.mocked(loadSmartGridParams).mockResolvedValue({
        params: { ...defaultGridParams(), ...over },
      })
      const onPlace = vi.fn(async () => false)
      await renderDialog(onPlace, (preview) => {
        last = preview
      })
      await act(async () => Promise.resolve())
      return onPlace
    }
    const moveWhole = (factor: number) =>
      act(async () =>
        last?.onMoveGrid?.({
          // A buying grid's top is its unnamed winning edge, a step over rung 1.
          topPx: linePx("edge") * factor,
          bottomPx: linePx("lower") * factor,
        })
      )

    it("keeps the typed gap when the whole grid is moved", async () => {
      for (const anchor of ["click", "price"] as const) {
        await open({ levels: 5, rungGapPct: 16, anchor })
        expect(gapBox()).toBe("16")
        await moveWhole(1.5)
        expect(host.textContent).toContain("The range is where you dragged it")
        expect(gapBox()).toBe("16")
        await moveWhole(0.4)
        expect(gapBox()).toBe("16")
        expect(host.textContent).toContain("Sits past the range by−16%")
        await act(async () => root.render(null))
      }
    }, 30_000)

    it("shows the new gap when one edge is dragged, and both exits use it", async () => {
      const onPlace = await open({
        levels: 5,
        rungGapPct: 2,
        anchor: "click",
      })
      // The top edge holds at 80 x 1.02 = $81.60 and the bottom goes to $64.
      // Five even steps up between them are 4.98% each.
      await act(async () => last?.onMoveLine?.("lower", linePx("upper") * 0.8))
      expect(gapBox()).toBe("4.98")
      expect(host.textContent).toContain("Sits past the range by−4.98%")
      expect(host.textContent).not.toContain("Reaches below your click")

      const place = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
        (button) => button.textContent?.includes("Place")
      )
      await act(async () => place?.click())
      expect(onPlace).toHaveBeenCalledWith(
        expect.objectContaining({
          params: expect.objectContaining({
            rungGapPct: 4.98,
            takeProfitPct: 4.98,
            stopLoss: expect.objectContaining({ underPct: 4.98 }),
          }),
        })
      )
    }, 15_000)

    it("follows the level count after a drag, and typing takes the range back", async () => {
      await open({ levels: 4, rungGapPct: 2, anchor: "price" })
      await moveWhole(1.2)
      expect(gapBox()).toBe("2")
      // The dragged range stays put, so half the rungs sit two old steps apart:
      // 1.02 x 1.02 is 4.04%.
      await type("#grid-levels", "2")
      expect(gapBox()).toBe("4.04")
      await type("#grid-gap", "3")
      expect(gapBox()).toBe("3")
      expect(host.textContent).not.toContain("The range is where you dragged it")
    }, 15_000)

    it("keeps the preview when a dragged gap is wider than a stop may sit", async () => {
      await open({ levels: 2, rungGapPct: 2, anchor: "click" })
      await act(async () => last?.onMoveLine?.("lower", linePx("upper") * 0.15))
      expect(last?.lines.length ?? 0).toBeGreaterThan(0)
      expect(host.textContent).toContain("Sits past the range by−50%")
    }, 15_000)
  })
})

describe("dragging End grid or the stop before placing", () => {
  it("gives that line its own distance until the gap is typed again", async () => {
    vi.mocked(loadSmartGridParams).mockResolvedValue({
      params: { ...defaultGridParams(), levels: 4, rungGapPct: 2 },
    })
    const onPlace = vi.fn(async () => false)
    let last: GridPreview | null = null
    await act(async () => {
      root.render(
        <TooltipProvider>
          <GridOrderDialog
            state={{ px: 80, x: 20, y: 20 }}
            market={market}
            equity={1_000}
            free={800}
            takerFeeRate={0.00045}
            busy={false}
            onPreview={(preview) => {
              last = preview
            }}
            onPlace={onPlace}
            onClose={() => undefined}
          />
        </TooltipProvider>
      )
    })
    await act(async () => Promise.resolve())
    // Range $96.12 to $104.04 around $100. The stop is 2% under the bottom;
    // drag it to 5% under.
    const bottomPx = 100 / 1.0404
    let preview = last as GridPreview | null
    expect(
      preview?.lines.find((one) => one.kind === "stopLoss")?.px
    ).toBeCloseTo(bottomPx * 0.98, 6)
    await act(async () => preview?.onMoveLine?.("stopLoss", bottomPx * 0.95))
    preview = last as GridPreview | null
    expect(
      preview?.lines.find((one) => one.kind === "stopLoss")?.px
    ).toBeCloseTo(bottomPx * 0.95, 6)
    expect(host.textContent).toContain("Sits past the range by−5%")
    // End grid is untouched: still one gap above $104.04.
    expect(
      preview?.lines.find((one) => one.kind === "takeProfit")?.px
    ).toBeCloseTo(104.04 * 1.02, 6)

    const place = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent?.includes("Place")
    )
    await act(async () => place?.click())
    expect(onPlace).toHaveBeenCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({
          takeProfitPct: 2,
          stopLoss: expect.objectContaining({ underPct: 5 }),
        }),
      })
    )

    // Typing the gap again takes the stop back to the gap.
    const gap = host.querySelector<HTMLInputElement>("#grid-gap")
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )?.set
      set?.call(gap, "3")
      gap?.dispatchEvent(new Event("input", { bubbles: true }))
    })
    expect(host.textContent).toContain("Sits past the range by−3%")
  }, 15_000)
})

describe("the grid window says what is wrong and what it costs", () => {
  const place = vi.fn(async (_input: unknown) => false)
  const preview = vi.fn((_preview: GridPreview | null) => undefined)

  const open = async (
    params: GridParams | null = null,
    drawings: readonly Drawing[] = []
  ) => {
    vi.mocked(loadSmartGridParams).mockResolvedValue({ params })
    vi.mocked(loadDrawings).mockResolvedValue({ drawings: [...drawings] })
    await act(async () => {
      root.render(
        <TooltipProvider>
          <GridOrderDialog
            state={{ px: 80, x: 20, y: 20 }}
            market={market}
            equity={1_000}
            free={800}
            takerFeeRate={0.00045}
            busy={false}
            drawings={drawings}
            onPreview={preview}
            onPlace={place}
            onClose={() => undefined}
          />
        </TooltipProvider>
      )
    })
    await act(async () =>
      host
        .querySelector<HTMLButtonElement>(
          'button[aria-label="Show Advanced settings"]'
        )
        ?.click()
    )
  }
  const box = (id: string) => host.querySelector<HTMLButtonElement>(`#${id}`)!
  const click = (id: string) => act(async () => box(id).click())
  const pressPlace = () =>
    act(async () =>
      [...host.querySelectorAll<HTMLButtonElement>("button")]
        .find((button) => button.textContent?.startsWith("Place"))
        ?.click()
    )
  const type = async (id: string, value: string) => {
    const input = host.querySelector<HTMLInputElement>(`#${id}`)!
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )?.set?.call(input, value)
      input.dispatchEvent(new Event("input", { bubbles: true }))
    })
  }

  it.each([
    ["grid-pot", "abc", "Share of account % has to be a number above zero"],
    ["grid-pot", "150", "Share of account % has to be a number above zero"],
    ["grid-vol-pct", "abc", "Liquidity guard % has to be between 0 and 5."],
    ["grid-vol-pct", "6", "Liquidity guard % has to be between 0 and 5."],
    ["grid-levels", "abc", "Rungs has to be a whole number between 2 and 20."],
    ["grid-levels", "50", "Rungs has to be a whole number between 2 and 20."],
    ["base-stop-under", "abc", "Percent under the base has to be between"],
    ["base-stop-reclaim", "", "Buy back after (days) has to be between"],
  ])("names %s when it holds %j", async (id, value, message) => {
    await open()
    if (id.startsWith("base-stop")) await click("base-stop-on")
    await type(id, value)
    await pressPlace()
    expect(place).not.toHaveBeenCalled()
    expect(showErrorToast).toHaveBeenCalledWith(
      expect.stringContaining(message)
    )
    expect(host.querySelector("#grid-refusal")?.textContent).toContain(message)
    if (value !== "") {
      expect(box(id).getAttribute("aria-invalid")).toBe("true")
    }
  })

  it("takes Reverse off with End grid and never ticks it again by itself", async () => {
    await open()
    await click("grid-reverse-on")
    expect(box("grid-reverse-on").getAttribute("data-state")).toBe("checked")

    await click("grid-tp-on")
    expect(box("grid-reverse-on").getAttribute("data-state")).toBe("unchecked")
    expect(box("grid-reverse-on").disabled).toBe(true)
    await pressPlace()
    expect(place).toHaveBeenLastCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({ reverseWhenStopped: false }),
      })
    )

    await click("grid-tp-on")
    expect(box("grid-reverse-on").disabled).toBe(false)
    expect(box("grid-reverse-on").getAttribute("data-state")).toBe("unchecked")
  })

  it("does not open on a remembered Reverse that has no End grid", async () => {
    await open({
      ...defaultGridParams(),
      takeProfitPct: null,
      reverseWhenStopped: true,
    })
    expect(box("grid-reverse-on").getAttribute("data-state")).toBe("unchecked")
    await pressPlace()
    expect(place).toHaveBeenLastCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({ reverseWhenStopped: false }),
      })
    )
  })

  it("says the stop's loss in the same dollars as the chart", async () => {
    await open({ ...defaultGridParams(), takeProfitPct: 2, potPct: 50 })
    const shown = () =>
      host.textContent?.match(
        /If every rung fills and the stop fires: (\S+), before fees\./
      )?.[1]
    const onChart = () =>
      preview.mock.lastCall?.[0]?.lines.find((line) => line.kind === "stopLoss")
        ?.label
    const first = shown()
    expect(first).toMatch(/^-\$/)
    expect(onChart()).toBe(`SL ${first}`)

    await type("grid-gap", "4")
    expect(shown()).not.toBe(first)
    expect(onChart()).toBe(`SL ${shown()}`)
  })

  it.each(["long", "short"] as const)(
    "calls a rung a rung everywhere on a %s grid",
    async (direction) => {
      await open({ ...defaultGridParams(), direction, pairOut: true })
      await click("base-stop-on")
      expect(host.textContent).not.toMatch(/\b(levels?|slices?)\b/i)
      await type("grid-pot", "0.01")
      await pressPlace()
      expect(showErrorToast).toHaveBeenLastCalledWith(
        expect.stringMatching(/^Rung \d+ is too small/)
      )
    }
  )

  it("says in one line that a paired grid can be closed with its ladder", async () => {
    vi.mocked(loadSmartGridParams).mockResolvedValue({ params: null })
    await act(async () => {
      root.render(
        <TooltipProvider>
          <GridOrderDialog
            state={{ px: 80, x: 20, y: 20 }}
            market={market}
            equity={1_000}
            free={800}
            takerFeeRate={0.00045}
            busy={false}
            pairedWithLadder
            onPreview={preview}
            onPlace={place}
            onClose={() => undefined}
          />
        </TooltipProvider>
      )
    })
    const notice = host.querySelector("[data-paired-notice]")!
    expect(notice.querySelector("p")?.textContent).toBe(
      "The exchange can close this and the ladder."
    )
    await act(async () => notice.querySelector("button")?.click())
    expect(
      document.querySelector('[data-slot="info-tip"]')?.textContent
    ).toContain("The grid's stop must sit above the ladder's first buy.")
  })

  it("names the base boxes by their selling-grid labels", async () => {
    await open({ ...defaultGridParams(), direction: "short", takeProfitPct: 2 })
    await click("base-stop-on")
    await type("base-stop-under", "abc")
    await pressPlace()
    expect(showErrorToast).toHaveBeenLastCalledWith(
      expect.stringContaining("Percent above resistance has to be between")
    )
  })

  it("refuses a stop dragged too far, but not once a line alert replaces it", async () => {
    await open(defaultGridParams(), [
      {
        id: "b55a07b5-596b-4428-9377-205b402a7567",
        shape: { kind: "level", price: 70, name: "My floor" },
        alert: { armedAt: 1_000, firedAt: null, direction: "below", buffer: 2 },
      } as Drawing,
    ])
    await act(async () =>
      preview.mock.lastCall?.[0]?.onMoveLine?.("stopLoss", 10)
    )
    await pressPlace()
    expect(place).not.toHaveBeenCalled()
    expect(showErrorToast).toHaveBeenLastCalledWith(
      "The stop can sit no more than 50% past the range. Type the gap again to bring it back."
    )
    const line = [
      ...host.querySelectorAll<HTMLLabelElement>("label"),
    ].find((label) => label.textContent?.includes("Use line alert"))!
    await act(async () => document.getElementById(line.htmlFor)?.click())
    await pressPlace()
    expect(place).toHaveBeenCalledTimes(1)
  })

  it("hides the stops a line alert replaces, and brings them back", async () => {
    await open(defaultGridParams(), [
      {
        id: "b55a07b5-596b-4428-9377-205b402a7567",
        shape: { kind: "level", price: 70, name: "My floor" },
        alert: { armedAt: 1_000, firedAt: null, direction: "below", buffer: 2 },
      } as Drawing,
    ])
    await click("base-stop-on")
    await type("base-stop-under", "abc")
    const line = [
      ...host.querySelectorAll<HTMLLabelElement>("label"),
    ].find((label) => label.textContent?.includes("Use line alert"))!
    await act(async () => document.getElementById(line.htmlFor)?.click())

    expect(host.textContent).toContain("My floor")
    expect(host.textContent).not.toContain("Sits past the range by")
    expect(host.textContent).not.toContain("If every rung fills")
    expect(box("base-stop-under")).toBeNull()
    // The box it hid was unusable, and a hidden box must not refuse the grid.
    await pressPlace()
    expect(place).toHaveBeenCalledWith(
      expect.objectContaining({
        lineStop: expect.objectContaining({ armedAt: 1_000 }),
      })
    )

    await act(async () => document.getElementById(line.htmlFor)?.click())
    expect(host.textContent).toContain("Sits past the range by")
    expect((box("base-stop-under") as unknown as HTMLInputElement).value).toBe(
      "abc"
    )
  })
})
