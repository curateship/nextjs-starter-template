// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/trade/ladder-base-cache", () => ({
  ladderBase: vi.fn(async () => ({ basePx: 100 })),
}))

vi.mock("@/lib/api/trade/smart-orders", () => ({
  loadSmartDcaParams: vi.fn(async () => ({ params: null })),
  loadSmartGridParams: vi.fn(async () => ({ params: null })),
}))

vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn() }))

import {
  SmartOrderDialog,
  type DcaPreview,
} from "@/components/trade/smart-order-dialog"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { MarketRow } from "@/lib/protocols/contracts"
import { defaultDcaParams, resizedDcaDeviations } from "@/lib/trade/dca"
import { ladderBase } from "@/lib/trade/ladder-base-cache"
import { rememberDcaPrefs } from "@/lib/trade/smart-prefs-cache"
import { showErrorToast } from "@/lib/toast/error-toast"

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
  price: 120,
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
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    value: 1200,
  })
  Object.defineProperty(window, "innerHeight", {
    configurable: true,
    value: 900,
  })
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.clearAllMocks()
  rememberDcaPrefs(defaultDcaParams())
})

describe("the DCA ladder window", () => {
  it("offers the base as its own stop position without an average-buy fallback", async () => {
    rememberDcaPrefs({
      ...defaultDcaParams(),
      anchor: "click",
      stopLoss: { pct: 5, base: { underPct: 1, reclaimDays: 2 } },
    })
    const onPlace = vi.fn(async (_input: unknown) => false)
    await act(async () =>
      root.render(
        <TooltipProvider>
          <SmartOrderDialog
            state={{ px: 100, x: 20, y: 20 }}
            market={market}
            equity={10000}
            free={10000}
            interval="15m"
            busy={false}
            onPreview={() => undefined}
            onPlace={onPlace}
            onClose={() => undefined}
          />
        </TooltipProvider>
      )
    )

    expect(host.querySelector("#smart-sl-reference")?.textContent).toContain(
      "Stop under the base"
    )
    expect(host.querySelector("#smart-sl-pct")).toBeNull()
    expect(host.querySelector("#base-stop-under")).not.toBeNull()

    await act(async () =>
      Array.from(host.querySelectorAll<HTMLButtonElement>("button"))
        .find((button) => button.textContent?.startsWith("Place"))
        ?.click()
    )
    expect(onPlace.mock.calls[0]?.[0]).toMatchObject({
      params: {
        stopLoss: {
          pct: 100,
          base: { underPct: 1, reclaimDays: 2 },
        },
      },
    })
  })

  it("totals the rung dollars under the ladder", async () => {
    await act(async () =>
      root.render(
        <TooltipProvider>
          <SmartOrderDialog
            state={{ px: 100, x: 20, y: 20 }}
            market={market}
            equity={10000}
            free={10000}
            interval="15m"
            busy={false}
            onPreview={() => undefined}
            onPlace={vi.fn(async () => false)}
            onClose={() => undefined}
          />
        </TooltipProvider>
      )
    )
    const rungDollars = Array.from(
      host.querySelectorAll<HTMLInputElement>('input[aria-label^="Rung "]')
    ).map((input) =>
      Number(
        input.parentElement!.nextElementSibling!.textContent!.replace(
          /[$,]/g,
          ""
        )
      )
    )
    expect(rungDollars.length).toBeGreaterThan(1)
    const total = host.querySelector("[data-dca-ladder-total]")!
    expect(total.textContent).toContain("Total")
    const shown = Number(
      total.lastElementChild!.textContent!.replace(/[$,]/g, "")
    )
    expect(shown).toBeCloseTo(
      rungDollars.reduce((sum, dollars) => sum + dollars, 0),
      1
    )
  })

  const openLadder = (
    props: Partial<React.ComponentProps<typeof SmartOrderDialog>> = {}
  ) =>
    act(async () =>
      root.render(
        <TooltipProvider>
          <SmartOrderDialog
            state={{ px: 100, x: 20, y: 20 }}
            market={market}
            equity={10000}
            free={10000}
            interval="15m"
            busy={false}
            onPreview={() => undefined}
            onPlace={vi.fn(async () => false)}
            onClose={() => undefined}
            {...props}
          />
        </TooltipProvider>
      )
    )

  it("waits for a slow base on the button instead of showing an error", async () => {
    let land: (value: { basePx: number | null }) => void = () => undefined
    vi.mocked(ladderBase).mockReturnValueOnce(
      new Promise((resolve) => {
        land = resolve
      })
    )
    vi.useFakeTimers()
    try {
      rememberDcaPrefs({ ...defaultDcaParams(), anchor: "base" })
      const onPlace = vi.fn(async () => false)
      await openLadder({ onPlace })
      const place = () =>
        [...host.querySelectorAll<HTMLButtonElement>("button")].find((button) =>
          /^(Place|Reading)/.test(button.textContent ?? "")
        )!
      // A fast read never flashes the words, and a press meanwhile is quiet.
      expect(place().textContent).toMatch(/^Place/)
      await act(async () => place().click())
      await act(async () => vi.advanceTimersByTime(300))
      expect(place().textContent).toBe("Reading the base")
      expect(place().disabled).toBe(true)
      expect(showErrorToast).not.toHaveBeenCalled()
      expect(onPlace).not.toHaveBeenCalled()

      await act(async () => land({ basePx: 100 }))
      expect(place().textContent).toMatch(/^Place \d+ longs$/)
      await act(async () => place().click())
      expect(onPlace).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it("never waits for the base on a ladder hung from the click", async () => {
    vi.mocked(ladderBase).mockReturnValueOnce(new Promise(() => undefined))
    rememberDcaPrefs({ ...defaultDcaParams(), anchor: "click" })
    await openLadder()
    await act(async () => new Promise((done) => setTimeout(done, 300)))
    expect(host.textContent).not.toContain("Reading the base")
  })

  it("says why the bin and Add rung are greyed out", async () => {
    const rungs = (count: number) =>
      Array.from({ length: count }, () => ({ deviation: 1 }))
    const reasonFor = async (button: Element) => {
      const wrapper = button.parentElement as HTMLElement
      expect(wrapper.tabIndex).toBe(0)
      await act(async () => {
        document.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Tab", bubbles: true })
        )
        wrapper.focus()
        await new Promise((resolve) => setTimeout(resolve, 30))
      })
      return document.querySelector('[role="tooltip"]')?.textContent
    }
    rememberDcaPrefs({ ...defaultDcaParams(), anchor: "click", rungs: rungs(1) })
    await openLadder()
    const bin = host.querySelector<HTMLButtonElement>(
      '[aria-label="Remove rung 1"]'
    )!
    expect(bin.disabled).toBe(true)
    expect(await reasonFor(bin)).toContain("A ladder needs at least 1 rung.")

    await act(async () => root.render(null))
    rememberDcaPrefs({ ...defaultDcaParams(), anchor: "click", rungs: rungs(20) })
    await openLadder()
    const add = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent === "Add rung"
    )!
    expect(add.disabled).toBe(true)
    expect(await reasonFor(add)).toContain("A ladder takes at most 20 rungs.")
  })

  it("says in one line that a paired ladder can be closed with its grid", async () => {
    await openLadder({ pairedWithGrid: true })
    expect(host.querySelector("[data-paired-notice] p")?.textContent).toBe(
      "The exchange can close this and the grid."
    )
  })

  it("says what the account puts up once the ladder borrows", async () => {
    const open = async (leverage: number) => {
      rememberDcaPrefs({ ...defaultDcaParams(), anchor: "click", leverage })
      await act(async () =>
        root.render(
          <TooltipProvider>
            <SmartOrderDialog
              key={leverage}
              state={{ px: 100, x: 20, y: 20 }}
              market={market}
              equity={10000}
              free={10000}
              interval="15m"
              busy={false}
              onPreview={() => undefined}
              onPlace={vi.fn(async () => false)}
              onClose={() => undefined}
            />
          </TooltipProvider>
        )
      )
    }
    const dollars = (selector: string) =>
      Number(
        host
          .querySelector(selector)!
          .lastElementChild!.textContent!.replace(/[$,]/g, "")
      )
    await open(1)
    expect(host.querySelector("[data-dca-ladder-account]")).toBeNull()

    await open(5)
    expect(dollars("[data-dca-ladder-account]")).toBeCloseTo(
      dollars("[data-dca-ladder-total]") / 5,
      1
    )
    const before = dollars("[data-dca-ladder-account]")
    await act(async () =>
      host.querySelector("#smart-leverage")!.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })
      )
    )
    expect(dollars("[data-dca-ladder-account]")).toBeCloseTo(
      dollars("[data-dca-ladder-total]") / 6,
      1
    )
    expect(before).toBeGreaterThan(0)
  })

  it("places the last-rung percentage changed by the chart", async () => {
    rememberDcaPrefs({
      ...defaultDcaParams(),
      anchor: "click",
      stopLoss: { pct: 2, reference: "lastRung", base: null },
    })
    let preview: DcaPreview | null = null
    const onPlace = vi.fn(async (_input: unknown) => false)
    await act(async () =>
      root.render(
        <TooltipProvider>
          <SmartOrderDialog
            state={{ px: 100, x: 20, y: 20 }}
            market={market}
            equity={10000}
            free={10000}
            interval="15m"
            busy={false}
            onPreview={(next) => {
              preview = next
            }}
            onPlace={onPlace}
            onClose={() => undefined}
          />
        </TooltipProvider>
      )
    )
    expect(host.textContent).toContain("Stop under last rung")
    expect(host.querySelector("#smart-sl-pct")).not.toBeNull()
    const last = (preview as DcaPreview | null)!.rungs.at(-1)!.px
    await act(async () =>
      (preview as DcaPreview | null)?.onMoveStop?.(last * 0.95)
    )
    expect(host.querySelector<HTMLInputElement>("#smart-sl-pct")?.value).toBe(
      "5"
    )
    await act(async () =>
      Array.from(host.querySelectorAll<HTMLButtonElement>("button"))
        .find((button) => button.textContent?.startsWith("Place"))
        ?.click()
    )
    expect(onPlace.mock.calls[0]?.[0]).toMatchObject({
      params: { stopLoss: { reference: "lastRung", pct: 5, base: null } },
    })
    expect((preview as DcaPreview | null)?.stopPct).toBe(5)
  })

  it("keeps every rung's share of a resized compounded drop", () => {
    const resized = resizedDcaDeviations([5, 8, 11], 100, 77.786, 60)
    expect(resized).not.toBeNull()

    let price = 100
    for (const deviation of resized ?? []) price *= 1 - deviation / 100
    expect(price).toBeCloseTo(60, 9)
    expect((resized ?? [])[0]).toBeLessThan((resized ?? [])[1])
    expect((resized ?? [])[1]).toBeLessThan((resized ?? [])[2])
  })

  it("uses single-field position rows, hides off-card chevrons, and places at a moved preview", async () => {
    let preview: DcaPreview | null = null
    const onPlace = vi.fn(async () => false)
    await act(async () => {
      root.render(
        <TooltipProvider>
          <SmartOrderDialog
            state={{ px: 105, x: 20, y: 20 }}
            market={market}
            equity={10_000}
            free={10_000}
            interval="15m"
            busy={false}
            onPreview={(next) => {
              preview = next
            }}
            onPlace={onPlace}
            onClose={() => undefined}
          />
        </TooltipProvider>
      )
      await Promise.resolve()
    })

    // The window follows the grid window's rules: its own ×, no wallet name,
    // and the entries are called longs — Tyler's word for them.
    expect(
      host.querySelector('button[aria-label="Close the window"]')
    ).not.toBeNull()
    expect(host.textContent).toMatch(/Place \d+ longs/)
    expect(host.textContent).not.toMatch(/Place \d+ buys/)

    expect(host.textContent).not.toContain("Hangs from")
    expect(host.querySelector('[aria-label="Show Stop loss"]')).toBeNull()

    const takeProfit = host.querySelector<HTMLButtonElement>("#smart-tp-on")
    await act(async () => takeProfit?.click())
    expect(host.querySelector('[aria-label="Show Exit"]')).toBeNull()

    const position =
      host.querySelector("#smart-pot")?.parentElement?.parentElement
        ?.parentElement
    expect(position?.className).toContain("grid gap-4")
    expect(position?.className).not.toContain("grid-cols")

    expect(preview).not.toBeNull()
    await act(async () => (preview as DcaPreview | null)?.onMove(115))
    expect((preview as DcaPreview | null)?.anchorPx).toBe(115)

    const place = Array.from(
      host.querySelectorAll<HTMLButtonElement>("button")
    ).find((button) => button.textContent?.startsWith("Place"))
    expect(place?.textContent).toContain("Place")
    await act(async () => place?.click())
    expect(onPlace).toHaveBeenCalledWith(
      expect.objectContaining({
        clickPx: 115,
        params: expect.objectContaining({ anchor: "click" }),
      })
    )
  })

  it("places a watched ladder without reserving its rungs from today's free cash", async () => {
    let preview: DcaPreview | null = null
    const onPlace = vi.fn(async () => true)
    await act(async () => {
      root.render(
        <TooltipProvider>
          <SmartOrderDialog
            state={{ px: 105, x: 20, y: 20 }}
            market={market}
            equity={10_000}
            free={1}
            interval="15m"
            busy={false}
            onPreview={(next) => {
              preview = next
            }}
            onPlace={onPlace}
            onClose={() => undefined}
          />
        </TooltipProvider>
      )
      await Promise.resolve()
    })

    expect(preview).not.toBeNull()
    const place = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent?.startsWith("Place")
    )
    expect(place?.disabled).toBe(false)

    await act(async () => place?.click())
    expect(host.textContent).not.toContain("nothing would fit")
    expect(onPlace).toHaveBeenCalledOnce()
  })

  it("offers to buy rung 1 at market when the ladder is placed", async () => {
    rememberDcaPrefs({
      ...defaultDcaParams(),
      marketBuyFirst: true,
      takeProfit: { mode: "exitLadder", pct: 2, exitGapPct: 0 },
    })
    const onPlace = vi.fn(async () => false)
    await act(async () => {
      root.render(
        <TooltipProvider>
          <SmartOrderDialog
            state={{ px: 105, x: 20, y: 20 }}
            market={market}
            equity={10_000}
            free={10_000}
            interval="15m"
            busy={false}
            onPreview={() => undefined}
            onPlace={onPlace}
            onClose={() => undefined}
          />
        </TooltipProvider>
      )
      await Promise.resolve()
    })

    const marketFirst = host.querySelector<HTMLButtonElement>(
      "#smart-market-first"
    )
    expect(marketFirst).not.toBeNull()
    expect(marketFirst?.getAttribute("aria-checked")).toBe("false")
    expect(host.querySelector("#smart-market-first-exit")).toBeNull()
    await act(async () => marketFirst?.click())
    const exit = host.querySelector<HTMLInputElement>(
      "#smart-market-first-exit"
    )!
    expect(exit).not.toBeNull()
    const typeExit = async (value: string) => {
      await act(async () => {
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          "value"
        )!.set!.call(exit, value)
        exit.dispatchEvent(new Event("input", { bubbles: true }))
      })
    }
    await typeExit("0")
    const invalidPlace = [
      ...host.querySelectorAll<HTMLButtonElement>("button"),
    ].find((button) => button.textContent?.startsWith("Place"))!
    await act(async () => invalidPlace.click())
    expect(onPlace).not.toHaveBeenCalled()
    expect(exit.getAttribute("aria-invalid")).toBe("true")
    await typeExit("10")

    const place = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent?.startsWith("Place")
    )
    await act(async () => place?.click())

    expect(onPlace).toHaveBeenCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({
          marketBuyFirst: true,
          marketFirstExitPct: 10,
        }),
      })
    )
  })

  it("offers a limit sell on the one-sell exits and places with it", async () => {
    const render = async (mode: "firstRung" | "exitLadder") => {
      rememberDcaPrefs({
        ...defaultDcaParams(),
        takeProfit: { mode, pct: 2, exitGapPct: 0 },
      })
      const onPlace = vi.fn(async () => false)
      await act(async () => {
        root.render(
          <TooltipProvider>
            <SmartOrderDialog
              key={mode}
              state={{ px: 105, x: 20, y: 20 }}
              market={market}
              equity={10_000}
              free={10_000}
              interval="15m"
              busy={false}
              onPreview={() => undefined}
              onPlace={onPlace}
              onClose={() => undefined}
            />
          </TooltipProvider>
        )
        await Promise.resolve()
      })
      return onPlace
    }

    // Selling back up the ladder already rests limit sells; no box there.
    await render("exitLadder")
    expect(host.querySelector("#smart-tp-limit")).toBeNull()

    const onPlace = await render("firstRung")
    const limit = host.querySelector<HTMLButtonElement>("#smart-tp-limit")
    expect(limit).not.toBeNull()
    expect(limit?.getAttribute("aria-checked")).toBe("false")
    await act(async () => limit?.click())

    const place = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent?.startsWith("Place")
    )
    await act(async () => place?.click())
    expect(onPlace).toHaveBeenCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({
          takeProfit: expect.objectContaining({
            mode: "firstRung",
            limit: true,
          }),
        }),
      })
    )
  })

  it("puts each take-profit field on its own full-width row", async () => {
    rememberDcaPrefs({
      ...defaultDcaParams(),
      takeProfit: { mode: "exitLadder", pct: 2, exitGapPct: 0 },
    })

    await act(async () => {
      root.render(
        <TooltipProvider>
          <SmartOrderDialog
            state={{ px: 105, x: 20, y: 20 }}
            market={market}
            equity={10_000}
            free={10_000}
            interval="15m"
            busy={false}
            onPreview={() => undefined}
            onPlace={async () => false}
            onClose={() => undefined}
          />
        </TooltipProvider>
      )
      await Promise.resolve()
    })

    const exitMode = host.querySelector<HTMLElement>("#smart-tp-mode")
    const exitGap = host.querySelector<HTMLElement>("#smart-exit-gap")
    const exitLabel = host.querySelector<HTMLLabelElement>(
      'label[for="smart-tp-mode"]'
    )
    const exitGapLabel = host.querySelector<HTMLLabelElement>(
      'label[for="smart-exit-gap"]'
    )
    const fieldRows = exitMode?.parentElement?.parentElement

    expect(exitMode).not.toBeNull()
    expect(exitGap).not.toBeNull()
    expect(exitLabel?.className).toBe(exitGapLabel?.className)
    expect(fieldRows).toBe(exitGap?.parentElement?.parentElement?.parentElement)
    expect(fieldRows?.className).toBe("grid gap-4")
    expect(exitMode?.parentElement?.className).toBe("grid gap-2")
    expect(exitGap?.parentElement?.parentElement?.className).toBe("grid gap-2")
  })

  it("keeps flow-only rules out of a hand-placed ladder", async () => {
    rememberDcaPrefs({
      ...defaultDcaParams(),
      compound: false,
      rungEntry: "market",
      entryLimit: { coins: 1, withinHours: 1 },
    })
    const onPlace = vi.fn(async () => false)

    await act(async () => {
      root.render(
        <TooltipProvider>
          <SmartOrderDialog
            state={{ px: 105, x: 20, y: 20 }}
            market={market}
            equity={10_000}
            free={10_000}
            interval="15m"
            busy={false}
            onPreview={() => undefined}
            onPlace={onPlace}
            onClose={() => undefined}
          />
        </TooltipProvider>
      )
      await Promise.resolve()
    })

    const place = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent?.startsWith("Place")
    )
    await act(async () => place?.click())

    expect(onPlace).toHaveBeenCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({
          cascade: null,
          compound: true,
          entryLimit: null,
          rungEntry: "limit",
        }),
      })
    )
  })
})
