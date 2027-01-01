// @vitest-environment jsdom

import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  OpenOrdersTable,
  PositionsTable,
  TradesTable,
} from "@/components/trade/positions-table"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { MarketRow } from "@/lib/protocols/contracts"
import { orderCancelKind } from "@/lib/trade/cancel-order"
import type { LiveFill, LiveTrade, UnmatchedTradeHistory } from "@/lib/trade/live-trades"
import type { TradeOrder, TradePosition } from "@/lib/trade/paper"
import type { SmartOrder } from "@/lib/trade/smart-plan"

;(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true
Object.assign(globalThis, {
  ResizeObserver: class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
})

/**
 * The answers an empty bottom-panel table can give, told apart.
 *
 * "Nothing here", "still reading" and "could not read" are different answers,
 * and only the first is safe to act on. These render each table with no rows
 * in each state and check the words: a table that is still waiting or failed
 * must never show the empty state's "No open positions", because that is a
 * claim about money it has not looked at.
 *
 * **Still reading includes half-read.** These tables draw practice rows and
 * real ones together, and the two halves of the read land separately. `settled`
 * is both of them being in; the half that landed first is not an answer, and a
 * table that treats it as one says "No open positions" while real ones are on
 * their way. See `settled` on `Trading`.
 */

const shared = {
  markets: new Map(),
  walletName: () => "Practice",
  realWallets: new Set<string>(["live-wallet"]),
  busy: false,
  onSelectMarket: () => {},
  onRetry: () => {},
}

/** Only the positions table reads fills; the other two never see them. */
const positionsShared = {
  ...shared,
  fills: [],
  smartOrders: [],
}

function market(symbol: string, price: number): MarketRow {
  return {
    key: `hyperliquid:mainnet:${symbol}`,
    marketId: symbol,
    symbol,
    quoteAsset: "USDC",
    subExchange: null,
    category: "crypto",
    sizeDecimals: 2,
    priceTick: null,
    minOrderValueUsd: null,
    maxLeverage: 10,
    isolatedOnly: false,
    iconUrl: null,
    price,
    change24h: null,
    volume24hUsd: 0,
    fundingHourly: null,
    openInterestUsd: null,
  }
}

function position(symbol: string, size: number): TradePosition {
  return {
    id: symbol,
    walletId: "practice",
    marketKey: `hyperliquid:mainnet:${symbol}`,
    szi: size,
    entryPx: 100,
    leverage: 1,
    maxLeverage: 10,
    targets: [],
    tpPx: null,
    slPx: null,
    feesPaid: 0,
    updatedAt: 1,
  }
}

function liveOrder(network: "mainnet" | "testnet"): TradeOrder {
  return {
    id: `${network}-order`,
    walletId: "live-wallet",
    marketKey: `hyperliquid:${network}:BTC`,
    side: "buy",
    px: 100,
    sz: 1,
    leverage: 1,
    maxLeverage: 10,
    reduceOnly: false,
    tpPx: null,
    slPx: null,
    createdAt: 1,
    updatedAt: 1,
    live: true,
  }
}

function liveTrade(network: "mainnet" | "testnet"): LiveTrade {
  return {
    id: `${network}-trade`,
    walletId: "live-wallet",
    marketKey: `hyperliquid:${network}:BTC`,
    live: true,
    direction: "long",
    openedAt: 1,
    closedAt: 2,
    heldMs: 1,
    entryPx: 100,
    exitPx: 110,
    sz: 1,
    amountUsd: 100,
    pnl: 10,
    returnPct: 10,
    ending: "closed",
    stopPx: null,
    fills: [],
  }
}

function incompleteHistory(
  symbol: string,
  open: boolean,
  fillCount = 1
): UnmatchedTradeHistory {
  const marketKey = `hyperliquid:mainnet:${symbol}`
  const fill = {
    fillId: `${symbol}-fill`,
    orderId: `${symbol}-order`,
    walletId: "live-wallet",
    marketKey,
    side: "buy" as const,
    px: 100,
    sz: 1,
    at: 1_000,
    closedPnl: 0,
    fee: 0.05,
    dir: "Buy",
    liquidation: false,
    live: true,
  }
  return {
    id: `unpaired:live-wallet:${marketKey}:${fill.fillId}`,
    walletId: "live-wallet",
    marketKey,
    live: true,
    fills: Array.from({ length: fillCount }, (_, index) => ({
      ...fill,
      fillId: `${fill.fillId}-${index}`,
    })),
    open,
    position: open ? { szi: -1, entryPx: 100 } : null,
    firstAt: fill.at,
    lastAt: fill.at,
  }
}

/**
 * The provider the app's root already wraps every screen in. Needed here
 * because the Fees column carries an info mark saying whose figure it is.
 */
function draw(node: React.ReactNode): string {
  return renderToStaticMarkup(<TooltipProvider>{node}</TooltipProvider>)
}

function drawPositions(state: { settled: boolean; failed: boolean }): string {
  return draw(
    <PositionsTable
      {...positionsShared}
      {...state}
      positions={[]}
      onAdd={() => {}}
      onEdit={() => {}}
      onFlip={() => {}}
      onClose={() => {}}
      onMargin={null}
    />
  )
}

function drawOrders(state: { settled: boolean; failed: boolean }): string {
  return renderToStaticMarkup(
    <OpenOrdersTable
      {...shared}
      {...state}
      orders={[]}
      onCancel={() => {}}
      onResume={async () => true}
    />
  )
}

function drawTrades(state: { settled: boolean; failed: boolean }): string {
  return draw(
    <TradesTable
      {...shared}
      {...state}
      trades={[]}
      openId={null}
      onOpenRow={() => {}}
      onRemove={() => {}}
      ticked={new Set<string>()}
      onTickTrade={() => {}}
      onTickVisible={() => {}}
      tickAllState={() => false}
    />
  )
}

describe("the bottom panel's tables say what they know", () => {
  it("keeps incomplete and open history visible in the Journal", () => {
    const stale = incompleteHistory("BTC", false, 26)
    const open = incompleteHistory("ETH", true)
    const html = draw(
      <TradesTable
        {...shared}
        trades={[]}
        unmatchedHistory={[stale, open]}
        settled={true}
        failed={false}
        openId={null}
        onOpenRow={() => {}}
        selectShown
        onRemove={() => {}}
        ticked={new Set<string>()}
        onTickTrade={() => {}}
        onTickVisible={() => {}}
        tickAllState={() => false}
      />
    )

    expect(html).toContain("History incomplete")
    expect(html).toContain("Open, history incomplete")
    expect(html).toContain("26 saved fills")
    expect(html).toContain("1 saved fill")
    expect(html).not.toContain("Unknown")
    expect(html).toContain("First saved")
    // Value is the dollars it went in with: 1 ETH at $100.
    expect(html).toContain(">Value<")
    expect(html).toContain("$100.00")
    expect(html).not.toContain("In at")
    expect(html).not.toContain("Out at")
    expect(html).toContain('aria-label="About incomplete trade history"')
    expect(html).toContain(
      'aria-label="Delete the incomplete BTC history from the Journal"'
    )
    expect(html).not.toContain(
      'aria-label="Delete the incomplete ETH history from the Journal"'
    )
    expect(html).toContain(
      'aria-label="ETH is still open and cannot be deleted"'
    )
  })

  it("keeps the Real chip off every mainnet row", () => {
    const mainnetPosition: TradePosition = {
      ...position("BTC", 1),
      walletId: "live-wallet",
      live: {
        marginUsed: 100,
        liquidationPx: 50,
        tpOrderId: null,
        slOrderId: null,
      },
    }
    const positions = draw(
      <PositionsTable
        {...positionsShared}
        positions={[mainnetPosition]}
        settled={true}
        failed={false}
        onAdd={() => {}}
        onEdit={() => {}}
        onFlip={() => {}}
        onClose={() => {}}
        onMargin={null}
      />
    )
    const orders = draw(
      <OpenOrdersTable
        {...shared}
        orders={[liveOrder("mainnet")]}
        settled={true}
        failed={false}
        onCancel={() => {}}
        onResume={async () => true}
      />
    )
    const trades = draw(
      <TradesTable
        {...shared}
        trades={[liveTrade("mainnet")]}
        settled={true}
        failed={false}
        openId={null}
        onOpenRow={() => {}}
        onRemove={() => {}}
        ticked={new Set<string>()}
        onTickTrade={() => {}}
        onTickVisible={() => {}}
        tickAllState={() => false}
      />
    )

    expect(`${positions}${orders}${trades}`).not.toContain(">Real<")
  })

  it("keeps the Testnet chip on exchange rows", () => {
    const html = draw(
      <OpenOrdersTable
        {...shared}
        orders={[liveOrder("testnet")]}
        settled={true}
        failed={false}
        onCancel={() => {}}
        onResume={async () => true}
      />
    )

    expect(html).toContain(">Testnet<")
  })

  it("hands the live exchange row to its cancel action", async () => {
    const live: TradeOrder = {
      id: "aster-order-77",
      walletId: "live-wallet",
      marketKey: "aster:mainnet:SOLUSDT",
      side: "sell",
      px: 144,
      sz: 0.1,
      leverage: 0,
      maxLeverage: 0,
      reduceOnly: true,
      tpPx: null,
      slPx: null,
      createdAt: 1,
      updatedAt: 1,
      live: true,
    }
    const cancelled: TradeOrder[] = []
    const host = document.createElement("div")
    const root = createRoot(host)

    await act(async () => {
      root.render(
        <TooltipProvider>
          <OpenOrdersTable
            {...shared}
            orders={[live]}
            settled={true}
            failed={false}
            onCancel={(order) => cancelled.push(order)}
            onResume={async () => true}
          />
        </TooltipProvider>
      )
    })
    const cancel = host.querySelector<HTMLButtonElement>(
      '[aria-label="Cancel the SOLUSDT order"]'
    )
    expect(cancel).not.toBeNull()
    await act(async () => cancel?.click())

    expect(cancelled).toEqual([live])
    expect(orderCancelKind(cancelled[0])).toBe("live")
    await act(async () => root.unmount())
  })

  it("sends one press on a watched row through the watched-order cancel path", async () => {
    const watched: TradeOrder = {
      id: "new-watch",
      walletId: "live-wallet",
      marketKey: "aster:mainnet:ETHUSDT",
      side: "buy",
      px: 1995,
      sz: 0.1,
      leverage: 1,
      maxLeverage: 1,
      reduceOnly: false,
      tpPx: null,
      slPx: null,
      createdAt: 1,
      updatedAt: 1,
      watched: true,
    }
    const cancelKinds: string[] = []
    const host = document.createElement("div")
    const root = createRoot(host)

    await act(async () => {
      root.render(
        <TooltipProvider>
          <OpenOrdersTable
            {...shared}
            orders={[watched]}
            settled={true}
            failed={false}
            onCancel={(order) => cancelKinds.push(orderCancelKind(order))}
            onResume={async () => true}
          />
        </TooltipProvider>
      )
    })
    const cancel = host.querySelector<HTMLButtonElement>(
      '[aria-label="Cancel the ETHUSDT order"]'
    )
    expect(cancel).not.toBeNull()
    await act(async () => cancel?.click())

    expect(cancelKinds).toEqual(["watch"])
    await act(async () => root.unmount())
  })

  it("says a watched row is paused and sends Resume to the watch, not the cancel", async () => {
    // A half close of SOL that Hyperliquid refused five times on 2 Sep 2026.
    // Nothing rests on the exchange, so the row is the only place to see it
    // stopped and start it again.
    const paused: TradeOrder = {
      id: "watch-sol",
      walletId: "live-wallet",
      marketKey: "hyperliquid:mainnet:SOL",
      side: "buy",
      px: 99.45,
      sz: 25.95,
      leverage: 1,
      maxLeverage: 20,
      reduceOnly: true,
      tpPx: null,
      slPx: null,
      createdAt: 1,
      updatedAt: 1,
      watched: true,
      paused: true,
    }
    const resumed: string[] = []
    const cancelled: string[] = []
    const host = document.createElement("div")
    const root = createRoot(host)

    await act(async () => {
      root.render(
        <TooltipProvider>
          <OpenOrdersTable
            {...shared}
            orders={[paused]}
            settled={true}
            failed={false}
            onCancel={(order) => cancelled.push(order.id)}
            onResume={async (order) => {
              resumed.push(order.id)
              return true
            }}
          />
        </TooltipProvider>
      )
    })
    expect(host.textContent).toContain("Paused")
    const resume = host.querySelector<HTMLButtonElement>(
      '[aria-label="Resume the SOL order"]'
    )
    expect(resume).not.toBeNull()
    await act(async () => resume?.click())

    expect(resumed).toEqual(["watch-sol"])
    expect(cancelled).toEqual([])
    await act(async () => root.unmount())
  })

  it("starts the Journal with the trade that ended last, not the one opened last", () => {
    // A grid run opened days ago and closed just now goes on top: on 24 Sep a
    // USELESS run that had just been closed sat at row 20, under every shorter
    // trade that had opened after it.
    const trade = (
      symbol: string,
      openedAt: number,
      closedAt: number
    ): LiveTrade => ({
      ...liveTrade("mainnet"),
      id: symbol,
      marketKey: `hyperliquid:mainnet:${symbol}`,
      openedAt,
      closedAt,
      heldMs: closedAt - openedAt,
    })
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <TradesTable
          {...shared}
          trades={[trade("SOL", 50, 60), trade("USELESS", 10, 100)]}
          settled={true}
          failed={false}
          openId={null}
        />
      </TooltipProvider>
    )
    expect(html.indexOf("USELESS")).toBeGreaterThan(-1)
    expect(html.indexOf("USELESS")).toBeLessThan(html.indexOf("SOL"))
  })

  it("ticks Journal rows for a mass remove without firing the row", async () => {
    const trade = (id: string, symbol: string): LiveTrade => ({
      id,
      walletId: "practice",
      marketKey: `hyperliquid:mainnet:${symbol}`,
      live: false,
      direction: "long",
      openedAt: 1,
      closedAt: 2,
      heldMs: 1,
      entryPx: 100,
      exitPx: 110,
      sz: 1,
      amountUsd: 100,
      pnl: 10,
      returnPct: 10,
      ending: "closed",
      stopPx: null,
      fills: [],
    })
    const ticked: string[] = []
    const tickedAll: string[][] = []
    const opened: string[] = []
    const host = document.createElement("div")
    const root = createRoot(host)

    await act(async () => {
      root.render(
        <TooltipProvider>
        <TradesTable
          {...shared}
          trades={[trade("one", "BTC"), trade("two", "ETH")]}
          settled={true}
          failed={false}
          openId={null}
          selectShown
          onOpenRow={(row) => opened.push(row.kind === "finished" ? row.trade.id : row.history.id)}
          onRemove={() => {}}
          ticked={new Set<string>()}
          onTickTrade={(id) => ticked.push(id)}
          onTickVisible={(ids) => tickedAll.push(ids)}
          tickAllState={() => false}
          onLoadOlder={() => {}}
        />
        </TooltipProvider>
      )
    })

    const rowTick = host.querySelector<HTMLButtonElement>(
      '[aria-label="Select the BTC trade"]'
    )
    expect(rowTick).not.toBeNull()
    await act(async () => rowTick?.click())
    const headerTick = host.querySelector<HTMLButtonElement>(
      '[aria-label="Select every Journal row that can be deleted"]'
    )
    expect(headerTick).not.toBeNull()
    await act(async () => headerTick?.click())

    expect(ticked).toEqual(["one"])
    expect(tickedAll).toEqual([["one", "two"]])
    // Ticking is never also a press on the row that draws it on the chart.
    expect(opened).toEqual([])
    expect(host.querySelector("tfoot tr")?.className).toContain(
      "border-y bg-muted/50"
    )
    await act(async () => root.unmount())
  })

  it("shows Adding only on the matching wallet position and allows adding again after the answer", async () => {
    const held = position("BTC", 1)
    const other = { ...held, id: "other", walletId: "other-wallet" }
    const host = document.createElement("div")
    const root = createRoot(host)
    const clicked: string[] = []
    const render = (pending: boolean) => (
      <TooltipProvider>
        <PositionsTable
          {...positionsShared}
          positions={[held, other]}
          pendingAdditions={
            pending
              ? [{ walletId: held.walletId, marketKey: held.marketKey }]
              : []
          }
          settled={true}
          failed={false}
          onAdd={(one) => clicked.push(one.walletId)}
          onEdit={() => {}}
          onFlip={() => {}}
          onClose={() => {}}
          onMargin={null}
        />
      </TooltipProvider>
    )
    await act(async () => root.render(render(true)))
    const buttons = host.querySelectorAll<HTMLButtonElement>(
      '[aria-label="Add to the BTC position"]'
    )
    expect(buttons).toHaveLength(2)
    expect(buttons[0].disabled).toBe(true)
    expect(buttons[1].disabled).toBe(false)
    expect(host.querySelector('[role="status"]')?.textContent).toBe("Adding...")
    await act(async () => {
      buttons[0].click()
      buttons[1].click()
    })
    expect(clicked).toEqual(["other-wallet"])
    await act(async () => root.render(render(false)))
    expect(host.querySelector('[role="status"]')).toBeNull()
    const ready = host.querySelector<HTMLButtonElement>(
      '[aria-label="Add to the BTC position"]'
    )!
    expect(ready.disabled).toBe(false)
    await act(async () => ready.click())
    expect(clicked).toEqual(["other-wallet", held.walletId])
    await act(async () => root.unmount())
  })

  it("opens positions with the largest unrealized profit first", () => {
    const markets = [market("BTC", 150), market("ETH", 110), market("SOL", 80)]
    const html = draw(
      <PositionsTable
        {...positionsShared}
        markets={new Map(markets.map((one) => [one.key, one]))}
        positions={[
          position("SOL", 10),
          position("ETH", 2),
          position("BTC", 1),
        ]}
        settled={true}
        failed={false}
        onAdd={() => {}}
        onEdit={() => {}}
        onFlip={() => {}}
        onClose={() => {}}
        onMargin={null}
      />
    )

    expect(html.indexOf(">BTC</button>")).toBeLessThan(
      html.indexOf(">ETH</button>")
    )
    expect(html.indexOf(">ETH</button>")).toBeLessThan(
      html.indexOf(">SOL</button>")
    )
  })

  it.each([
    { watched: true, reduceOnly: false, slPx: null, settled: true, warns: true },
    { watched: true, reduceOnly: false, slPx: 90, settled: true, warns: false },
    { watched: true, reduceOnly: true, slPx: null, settled: true, warns: false },
    { watched: false, reduceOnly: false, slPx: null, settled: true, warns: false },
    { watched: true, reduceOnly: false, slPx: null, settled: false, warns: false },
  ])("names a missing watched stop only on a settled entry: %j", ({ warns, settled, watched, ...state }) => {
    const html = draw(
      <OpenOrdersTable
        {...shared}
        // An order that is not watched leaves the field out; it is never false.
        orders={[{ ...liveOrder("mainnet"), ...state, ...(watched ? { watched: true as const } : {}) }]}
        settled={settled}
        failed={false}
        onCancel={() => {}}
        onResume={async () => true}
      />
    )
    expect(html.includes("No watched stop")).toBe(warns)
    expect(html).not.toContain("No position stop")
  })

  it("marks a settled position that has no stop", () => {
    const html = draw(
      <PositionsTable
        {...positionsShared}
        positions={[position("BTC", 1)]}
        settled={true}
        failed={false}
        onAdd={() => {}}
        onEdit={() => {}}
        onFlip={() => {}}
        onClose={() => {}}
        onMargin={null}
      />
    )

    expect(html).toContain("No position stop")
  })

  it("draws a coin that is simply owned as held, not levered, and never warns it has no stop", () => {
    // A Solana holding: no leverage, no liquidation, no record of what it
    // cost, and on the second row no price either. Nothing can act on it
    // yet, so no buttons are offered.
    const jup = "solana:mainnet:JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN"
    const stray = "solana:mainnet:124L55JoFbitT9aAEYwfencH1Puqa1UnKuGZWU2cRiZZ"
    const owned = (marketKey: string, szi: number, priced: boolean) => ({
      ...position(marketKey, szi),
      marketKey,
      entryPx: priced ? 0.2 : 0,
      live: {
        marginUsed: 0,
        liquidationPx: null,
        tpOrderId: null,
        slOrderId: null,
      },
      owned: { entryKnown: false, priced },
    })
    const markets = new Map(positionsShared.markets)
    markets.set(jup, { ...market("JUP", 0.2), key: jup })
    const html = draw(
      <PositionsTable
        {...positionsShared}
        markets={markets}
        positions={[owned(jup, 1_125.365, true), owned(stray, 100, false)]}
        settled={true}
        failed={false}
        onAdd={() => {}}
        onEdit={() => {}}
        onFlip={() => {}}
        onClose={() => {}}
        onMargin={null}
      />
    )
    // The list's own ticker, not the shortened mint.
    expect(html).toContain(">JUP<")
    expect(html).toContain("Owned 1,125.365")
    expect(html).not.toContain("Long 1×")
    expect(html).not.toContain("No position stop")
    // A price but no entry: worth shows, profit does not.
    expect(html).toContain("$225.07")
    // No price at all: says so rather than $0.00.
    expect(html).toContain("Unpriced")
    // An owned coin can be bought more of and sold outright, and nothing
    // else: no short to turn into, no leverage, no stop or target to edit.
    expect(html).toContain("Add to the")
    expect(html).toContain("Sell all the")
    expect(html).not.toContain("Close the")
    expect(html).not.toContain("stop and exit")
    expect(html).not.toContain("leverage and margin")
    expect(html).not.toContain("position around")
  })

  it("explains the missing-stop mark on keyboard focus", async () => {
    const host = document.createElement("div")
    document.body.append(host)
    const root = createRoot(host)

    await act(async () => {
      root.render(
        <TooltipProvider>
          <PositionsTable
            {...positionsShared}
            positions={[position("BTC", 1)]}
            settled={true}
            failed={false}
            onAdd={() => {}}
            onEdit={() => {}}
            onFlip={() => {}}
            onClose={() => {}}
            onMargin={null}
          />
        </TooltipProvider>
      )
    })

    const warning = host.querySelector<HTMLButtonElement>(
      '[aria-label="BTC has no position stop"]'
    )
    expect(warning?.textContent).toBe("No position stop")
    await act(async () => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Tab", bubbles: true })
      )
      warning?.focus()
    })
    expect(document.body.textContent).toContain("This position has no stop.")

    await act(async () => root.unmount())
    host.remove()
  })

  it("does not mark a position that has a stop", () => {
    const html = draw(
      <PositionsTable
        {...positionsShared}
        positions={[{ ...position("BTC", 1), slPx: 90 }]}
        settled={true}
        failed={false}
        onAdd={() => {}}
        onEdit={() => {}}
        onFlip={() => {}}
        onClose={() => {}}
        onMargin={null}
      />
    )

    expect(html).not.toContain("No position stop")
  })

  it("says what a position loses, or banks, if its stop fires now", () => {
    const btc = market("BTC", 100)
    const drawWithStop = (slPx: number | null) =>
      draw(
        <PositionsTable
          {...positionsShared}
          markets={new Map([[btc.key, btc]])}
          positions={[{ ...position("BTC", 2), slPx }]}
          settled={true}
          failed={false}
          onAdd={() => {}}
          onEdit={() => {}}
          onFlip={() => {}}
          onClose={() => {}}
          onMargin={null}
        />
      )

    // Two coins at $100, stop at $90: $10 a coin, $20 in all.
    expect(drawWithStop(90)).toContain(">-$20.00<")
    // The stop has moved above the price, so firing it banks a gain.
    expect(drawWithStop(105)).toContain(">+$10.00<")
    // No stop, so no figure — None, never a made-up zero.
    const cells = drawWithStop(null).split("<td ")
    expect(cells[7]).toContain("None")
  })

  it("reads the If stopped figure from a running grid's stop", () => {
    const btc = market("BTC", 100)
    const held = position("BTC", 2)
    const html = draw(
      <PositionsTable
        {...positionsShared}
        markets={new Map([[btc.key, btc]])}
        positions={[held]}
        smartOrders={[
          {
            id: "grid-1",
            kind: "grid",
            status: "active",
            walletId: held.walletId,
            marketKey: held.marketKey,
            plan: {
              direction: "long",
              topPx: 120,
              bottomPx: 80,
              stopLoss: { mode: "fixed", underPct: 5, px: 75, base: null },
              baseWatch: null,
            },
          } as unknown as SmartOrder,
        ]}
        settled={true}
        failed={false}
        onAdd={() => {}}
        onEdit={() => {}}
        onFlip={() => {}}
        onClose={() => {}}
        onMargin={null}
      />
    )

    expect(html).toContain(">-$50.00<")
    expect(html).not.toContain("No position stop")
  })

  it("sorts If stopped with the biggest loss first and no stop last", async () => {
    const markets = [market("BTC", 100), market("ETH", 100), market("SOL", 100)]
    const host = document.createElement("div")
    const root = createRoot(host)

    await act(async () => {
      root.render(
        <TooltipProvider>
          <PositionsTable
            {...positionsShared}
            markets={new Map(markets.map((one) => [one.key, one]))}
            positions={[
              { ...position("SOL", 1), slPx: null },
              { ...position("ETH", 1), slPx: 95 },
              { ...position("BTC", 1), slPx: 80 },
            ]}
            settled={true}
            failed={false}
            onAdd={() => {}}
            onEdit={() => {}}
            onFlip={() => {}}
            onClose={() => {}}
            onMargin={null}
          />
        </TooltipProvider>
      )
    })

    const heading = Array.from(host.querySelectorAll("th button")).find(
      (one) => one.textContent?.trim() === "If stopped"
    ) as HTMLButtonElement | undefined
    expect(heading).toBeDefined()
    await act(async () => heading?.click())

    const order = Array.from(host.querySelectorAll("td button"))
      .map((one) => one.textContent)
      .filter((text) => text === "BTC" || text === "ETH" || text === "SOL")
    expect(order).toEqual(["BTC", "ETH", "SOL"])
    await act(async () => root.unmount())
  })

  it("shows Distance for all waiting orders and sorts nearest first", async () => {
    const host = document.createElement("div")
    const root = createRoot(host)
    const orders: TradeOrder[] = [
      { ...liveOrder("mainnet"), id: "far", px: 95 },
      { ...liveOrder("mainnet"), id: "near", px: 99, live: undefined, watched: true },
      { ...liveOrder("mainnet"), id: "missing", marketKey: "hyperliquid:mainnet:UNKNOWN" },
    ]
    const render = async (price: number) => act(async () => root.render(
      <TooltipProvider><OpenOrdersTable {...shared}
        markets={new Map([[orders[0].marketKey, market("BTC", price)]])}
        orders={orders} settled failed={false} onCancel={() => {}} onResume={async () => true}
      /></TooltipProvider>
    ))
    await render(100)
    expect(host.textContent).toContain("5.26% away")
    expect(host.textContent).toContain("1.01% away")
    const heading = Array.from(host.querySelectorAll("th button")).find((one) => one.textContent === "Distance") as HTMLButtonElement
    await act(async () => heading.click())
    const distances = () => Array.from(host.querySelectorAll("tbody tr")).map((row) => row.children[4].textContent)
    expect(distances()).toEqual(["1.01% away", "5.26% away", ""])
    await render(98)
    expect(distances()).toEqual(["reached", "3.16% away", ""])
    await act(async () => heading.click())
    expect(distances()).toEqual(["3.16% away", "reached", ""])
    await act(async () => root.unmount())
  })

  it("replaces Wallet with Type and sorts Long and Short", async () => {
    const markets = [market("BTC", 100), market("ETH", 100), market("SOL", 100)]
    const host = document.createElement("div")
    const root = createRoot(host)

    await act(async () => {
      root.render(
        <TooltipProvider>
          <PositionsTable
            {...positionsShared}
            markets={new Map(markets.map((one) => [one.key, one]))}
            positions={[
              { ...position("SOL", 1), slPx: null },
              { ...position("ETH", -1), slPx: 95 },
              { ...position("BTC", 1), slPx: 80 },
            ]}
            settled={true}
            failed={false}
            onAdd={() => {}}
            onEdit={() => {}}
            onFlip={() => {}}
            onClose={() => {}}
            onMargin={null}
          />
        </TooltipProvider>
      )
    })

    const heading = Array.from(host.querySelectorAll("th button")).find(
      (one) => one.textContent?.trim() === "Type"
    ) as HTMLButtonElement | undefined
    expect(heading).toBeDefined()
    await act(async () => heading?.click())

    expect(host.querySelector("thead")?.textContent).not.toContain("Wallet")
    const types = () => Array.from(host.querySelectorAll("tbody tr"))
      .map((row) => row.children[1]?.textContent)
    expect(types()).toEqual(["Long 1×", "Long 1×", "Short 1×"])
    for (const row of host.querySelectorAll("tbody tr")) {
      expect(row.children[0]?.textContent).not.toMatch(/Long|Short/)
    }
    await act(async () => heading?.click())
    expect(types()).toEqual(["Short 1×", "Long 1×", "Long 1×"])
    await act(async () => root.unmount())
  })

  it("does not mark a position until both halves of the first read have landed", () => {
    const html = draw(
      <PositionsTable
        {...positionsShared}
        positions={[position("BTC", 1)]}
        settled={false}
        failed={false}
        onAdd={() => {}}
        onEdit={() => {}}
        onFlip={() => {}}
        onClose={() => {}}
        onMargin={null}
      />
    )

    expect(html).not.toContain("No position stop")
  })

  it("claims empty only after a read has landed, and keeps its headings", () => {
    for (const [draw, words] of [
      [drawPositions, "No open positions"],
      [drawOrders, "No open orders"],
      [drawTrades, "No trade history yet"],
    ] as const) {
      const html = draw({ settled: true, failed: false })
      expect(html).toContain(words)
      // The heading row stays put, so closing the last position does not take
      // the columns off screen and jog the whole panel.
      expect(html).toContain("<thead ")
      expect(html).toContain("Market")
      // Inside the table's frame, under the headings — not instead of them.
      expect(html.indexOf("<thead ")).toBeLessThan(html.indexOf(words))
    }
  })

  /**
   * The Journal has eleven columns and thousands of rows. Scrolled, its
   * headings used to leave with the rows, and a column of dollars with nothing
   * written over it answers nothing. Every heading cell is pinned to the top of
   * the box it scrolls in, and pinned cells have rows sliding under them — so
   * an opaque background is part of the fix, not decoration. A half-transparent
   * tint would let the numbers read through the words.
   */
  it("pins every heading cell, over a background that hides the rows", () => {
    for (const draw of [drawPositions, drawOrders, drawTrades]) {
      const html = draw({ settled: true, failed: false })
      const headings = html
        .slice(html.indexOf("<thead "), html.indexOf("</thead>"))
        .split("<th ")
        .slice(1)
      expect(headings.length).toBeGreaterThan(1)
      for (const cell of headings) {
        expect(cell).toContain("sticky")
        expect(cell).toContain("top-0")
        // Mixed with the surface behind it rather than a tint over it.
        expect(cell).toContain("color-mix")
        expect(cell).not.toContain("bg-muted/50")
      }
    }
  })

  it("uses the heading's one hairline instead of stacking the first row's border", () => {
    for (const draw of [drawPositions, drawOrders, drawTrades]) {
      const html = draw({ settled: true, failed: false })
      const body = html.slice(html.indexOf("<tbody"), html.indexOf("</tbody>"))
      expect(body).toContain("[&amp;&gt;tr:first-child]:border-t-0")
    }
  })

  it("says it is still reading until BOTH halves are in, inside the table frame", () => {
    for (const [draw, label] of [
      [drawPositions, "Reading what you are holding"],
      [drawOrders, "Reading your open orders"],
      [drawTrades, "Reading your trade history"],
    ] as const) {
      const html = draw({ settled: false, failed: false })
      expect(html).toContain(label)
      // The real header is already up, so nothing moves when the rows land.
      expect(html).toContain("<thead ")
      expect(html).not.toContain("No open")
      expect(html).not.toContain("No finished")
    }
  })

  it("says the read failed, with a retry, never that things are empty", () => {
    for (const draw of [drawPositions, drawOrders, drawTrades]) {
      const html = draw({ settled: true, failed: true })
      expect(html).toContain("could not be read")
      expect(html).toContain("Try again")
      expect(html).toContain("<thead ")
      expect(html).not.toContain("No open")
      expect(html).not.toContain("No finished")
    }
  })
})


describe("position and order totals", () => {
  function renderPositions(rows: TradePosition[], settled = true, failed = false, price = 100, fills: LiveFill[] = []) {
    const host = document.createElement("div")
    host.innerHTML = draw(<PositionsTable {...positionsShared}
      markets={new Map(rows.map((row) => [row.marketKey, market(row.id, price)]))}
      positions={rows} fills={fills} settled={settled} failed={failed}
      onAdd={() => {}} onEdit={() => {}} onFlip={() => {}} onClose={() => {}}
      onMargin={null}
    />)
    return host
  }
  function renderOrders(rows: TradeOrder[], settled = true, failed = false) {
    const host = document.createElement("div")
    host.innerHTML = draw(<OpenOrdersTable {...shared} orders={rows}
      settled={settled} failed={failed} onCancel={() => {}} onResume={async () => true}
    />)
    return host
  }
  const cells = (host: HTMLElement) => Array.from(host.querySelectorAll("tfoot tr > *")).map((cell) => cell.textContent)

  it("adds displayed position value, margin, profit and stop changes", () => {
    const rows = [1, 2, 3].map((size, i) => ({ ...position("P" + i, size), entryPx: 90, slPx: 80 }))
    expect(cells(renderPositions(rows))).toEqual(["Total", "", "$600.00", "$540.00", "", "-/-$60.00", "-$120.00", "$0.00", "-", "+$60.00", ""])
    expect(cells(renderPositions(rows.slice(0, 1)))[2]).toBe("$100.00")
    expect(cells(renderPositions(rows, true, false, 110))[2]).toBe("$660.00")
    expect(cells(renderPositions(rows, true, false, 110))[9]).toBe("+$120.00")
  })

  it("totals target and stop projections separately, with fees and rebates", () => {
    const rows = [
      { ...position("BTC", 2), targets: [{ px: 120, sz: 1, orderId: null }, { px: 130, sz: 1, orderId: null }], slPx: 90, feesPaid: 0.125 },
      { ...position("SOL", -1), targets: [{ px: 80, sz: 1, orderId: null }], slPx: 110, feesPaid: -0.025 },
    ]
    const totals = cells(renderPositions(rows))
    expect(totals[5]).toBe("+$70.00/-$30.00")
    expect(totals[6]).toBe("-$30.00")
    expect(cells(renderPositions([{ ...rows[0], slPx: null }, rows[1]]))[6]).toBe("-$10.00")
    expect(totals[7]).toBe("-$0.10")
    expect(cells(renderPositions(rows.slice(0, 1)))[5]).toBe("+$50.00/-$20.00")
    expect(cells(renderPositions([{ ...rows[0], targets: [] }, rows[1]]))[5]).toBe("+$20.00/-$30.00")
    expect(cells(renderPositions([{ ...rows[0], slPx: null }, rows[1]]))[5]).toBe("+$70.00/-$10.00")
  })

  it("does not substitute stored fees when live fill history is missing", () => {
    const row = { ...position("BTC", 1), feesPaid: 42,
      live: { marginUsed: 100, liquidationPx: null, tpOrderId: null, slOrderId: null } }
    expect(cells(renderPositions([row]))[7]).toBe("-")
    const fill: LiveFill = { fillId: "fill", orderId: "order", walletId: row.walletId,
      marketKey: row.marketKey, side: "buy", px: 100, sz: 1, at: 1,
      closedPnl: 0, fee: 0.25, dir: "Open Long", liquidation: false }
    expect(cells(renderPositions([row], true, false, 100, [fill]))[7]).toBe("-$0.25")
    expect(cells(renderPositions([row], true, false, 100, [{ ...fill, sz: 0.5 }]))[7]).toBe("-")
  })

  it("shows slippage in dollars on each position and in the total, from the fills' aims", () => {
    // Slippage, "aimed vs filled" (Tyler, 10 Nov 2026). A live position whose
    // 1 coin was bought at $101 against an aim of $100, and a practice one
    // whose 2 coins were bought at $99 against $100.
    const live = { ...position("BTC", 1), walletId: "live-wallet",
      live: { marginUsed: 100, liquidationPx: null, tpOrderId: null, slOrderId: null } }
    const practice = position("SOL", 2)
    const fill = (row: TradePosition, px: number, sz: number, aimedPx?: number): LiveFill => ({
      fillId: `${row.id}-fill`, orderId: `${row.id}-order`, walletId: row.walletId,
      marketKey: row.marketKey, side: "buy", px, sz, at: 1, closedPnl: 0, fee: 0,
      dir: "Open Long", liquidation: false, aimedPx })
    const host = renderPositions([live, practice], true, false, 100, [fill(live, 101, 1, 100), fill(practice, 99, 2, 100)])
    const heads = Array.from(host.querySelectorAll("thead th")).map((th) => th.textContent)
    const at = heads.findIndex((head) => head?.startsWith("Slippage"))
    expect(at).toBeGreaterThan(-1)
    const shown = Array.from(host.querySelectorAll("tbody tr")).map((row) => row.children[at]?.textContent)
    expect(shown).toEqual(["-$1.00", "+$2.00"])
    expect(cells(host)[8]).toBe("+$1.00")

    // One fill with no aim makes that row a dash, and the total with it.
    const unaimed = renderPositions([live, practice], true, false, 100, [fill(live, 101, 1), fill(practice, 99, 2, 100)])
    expect(Array.from(unaimed.querySelectorAll("tbody tr")).map((row) => row.children[at]?.textContent)).toEqual(["None", "+$2.00"])
    expect(cells(unaimed)[8]).toBe("-")
  })

  it("shows a Journal trade's slippage from its fills' aims", () => {
    const trade: LiveTrade = { ...liveTrade("mainnet"), fills: [
      { fillId: "in", orderId: "in", walletId: "live-wallet", marketKey: "hyperliquid:mainnet:BTC",
        side: "buy", px: 100.5, sz: 1, at: 1, closedPnl: 0, fee: 0, dir: "Open Long", liquidation: false, aimedPx: 100 },
      { fillId: "out", orderId: "out", walletId: "live-wallet", marketKey: "hyperliquid:mainnet:BTC",
        side: "sell", px: 110, sz: 1, at: 2, closedPnl: 10, fee: 0, dir: "Close Long", liquidation: false, aimedPx: 110 },
    ] }
    const host = document.createElement("div")
    host.innerHTML = draw(
      <TradesTable {...shared} trades={[trade]} settled={true} failed={false} openId={null}
        onOpenRow={() => {}} onRemove={() => {}} ticked={new Set<string>()}
        onTickTrade={() => {}} onTickVisible={() => {}} tickAllState={() => false} />
    )
    const heads = Array.from(host.querySelectorAll("thead th")).map((th) => th.textContent)
    const at = heads.findIndex((head) => head?.startsWith("Slippage"))
    expect(host.querySelector("tbody tr")?.children[at]?.textContent).toBe("-$0.50")
  })

  it("does not label incomplete sums as complete totals", () => {
    const rows = [position("BTC", 1), { ...position("SOL", 1), owned: { priced: false, entryKnown: false } }]
    const totals = cells(renderPositions(rows))
    expect(totals[2]).toBe("-")
    // Making / losing, after Slippage.
    expect(totals[9]).toBe("-")
    expect(totals[6]).toBe("-")
  })

  it("totals waiting value and recognizes live watches by wallet", () => {
    const rows: TradeOrder[] = [
      { ...liveOrder("mainnet"), live: undefined, watched: true, px: 100, sz: 2 },
      { ...liveOrder("mainnet"), id: "practice", walletId: "practice", live: undefined, px: 50, sz: 3 },
    ]
    const totals = cells(renderOrders(rows))
    expect(totals[0]).toBe("Total · practice included")
    expect(totals[6]).toBe("$350.00")
    expect(cells(renderOrders(rows.slice(0, 1)))[0]).toBe("Total")
    expect(cells(renderOrders(rows.slice(0, 1)))[6]).toBe("$200.00")
    const positions = [position("BTC", 1), { ...position("SOL", -1), walletId: "live-wallet" }]
    expect(cells(renderPositions(positions))[0]).toContain("practice included")
  })

  it("hides totals for empty, loading, and failed tables even with old rows", () => {
    for (const host of [renderPositions([]), renderOrders([]),
      renderPositions([position("BTC", 1)], false), renderOrders([liveOrder("mainnet")], false),
      renderPositions([position("BTC", 1)], true, true), renderOrders([liveOrder("mainnet")], true, true)]) {
      expect(host.querySelector("tfoot")).toBeNull()
    }
  })
})

describe("the flip position action", () => {
  it("shows a tooltip on every position button on keyboard focus", async () => {
    const host = document.createElement("div")
    document.body.append(host)
    const root = createRoot(host)
    try {
      await act(async () => root.render(
        <TooltipProvider delayDuration={0}>
          <PositionsTable {...positionsShared} positions={[position("BTC", 2)]}
            settled failed={false} onAdd={() => {}} onMargin={() => {}} onEdit={() => {}}
            onFlip={() => {}} onClose={() => {}} />
        </TooltipProvider>
      ))
      for (const [name, tooltip] of [
        ["Flip the BTC position to short", "Flip trade"],
        ["Change the BTC leverage and margin", "Leverage and margin"],
        ["Add to the BTC position", "Add to position"],
        ["Change the BTC stop and exit", "Stop and exit"],
        ["Close the BTC position", "Close trade"],
      ]) {
        const button = host.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!
        await act(async () => {
          document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }))
          button.focus()
        })
        expect(document.querySelector('[role="tooltip"]')?.textContent).toBe(tooltip)
        await act(async () => button.blur())
      }
    } finally {
      await act(async () => root.unmount())
      host.remove()
    }
  })

  it("shows what an open order's cancel button does on keyboard focus", async () => {
    const host = document.createElement("div")
    document.body.append(host)
    const root = createRoot(host)
    try {
      await act(async () => root.render(
        <TooltipProvider delayDuration={0}>
          <OpenOrdersTable {...shared} orders={[liveOrder("mainnet")]}
            settled failed={false} onCancel={() => {}} onResume={async () => true} />
        </TooltipProvider>
      ))
      const button = host.querySelector<HTMLButtonElement>('button[aria-label^="Cancel the "]')!
      await act(async () => {
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }))
        button.focus()
      })
      expect(document.querySelector('[role="tooltip"]')?.textContent).toBe("Cancel order")
    } finally {
      await act(async () => root.unmount())
      host.remove()
    }
  })

  it("offers live longs and shorts a flip before Add, and disables it while busy", async () => {
    const host = document.createElement("div")
    document.body.append(host)
    const root = createRoot(host)
    const clicked: TradePosition[] = []
    const long = { ...position("BTC", 2), live: { marginUsed: 100, liquidationPx: 50, tpOrderId: null, slOrderId: null } }
    const short = { ...long, id: "ETH", marketKey: "hyperliquid:mainnet:ETH", szi: -2 }
    const owned = { ...position("SOL", 2), owned: { entryKnown: true, priced: true } }
    const render = (busy: boolean) => (
      <TooltipProvider><PositionsTable {...positionsShared} positions={[long, short, owned]} busy={busy}
        settled failed={false} onAdd={() => {}} onMargin={null} onEdit={() => {}}
        onFlip={(row) => clicked.push(row)} onClose={() => {}} />
      </TooltipProvider>
    )
    try {
      await act(async () => root.render(render(false)))
      const flip = host.querySelector<HTMLButtonElement>('button[aria-label="Flip the BTC position to short"]')!
      expect(flip).not.toBeNull()
      expect(flip.querySelector(".lucide-arrow-up-down")).not.toBeNull()
      expect(flip.nextElementSibling?.getAttribute("aria-label")).toBe("Add to the BTC position")
      expect(host.querySelector('button[aria-label="Flip the ETH position to long"]')).not.toBeNull()
      expect(host.querySelector('button[aria-label^="Flip the SOL"]')).toBeNull()
      await act(async () => flip.click())
      expect(clicked).toEqual([long])
      await act(async () => root.render(render(true)))
      const disabledFlip = host.querySelector<HTMLButtonElement>('button[aria-label="Flip the BTC position to short"]')!
      expect(disabledFlip.disabled).toBe(true)
      await act(async () => disabledFlip.click())
      expect(clicked).toHaveLength(1)
    } finally {
      await act(async () => root.unmount())
      host.remove()
    }
  })
})

describe("every position, and the right panel's rows (10 Nov 2026)", () => {
  it("lists a coin a grid you placed is running, badged Grid, and marks the open row", () => {
    const held = position("BTC", 1)
    const grid = {
      id: "grid-1",
      kind: "grid",
      status: "active",
      flowRunId: null,
      walletId: held.walletId,
      marketKey: held.marketKey,
      createdAt: 0,
      updatedAt: 0,
      plan: { direction: "long", topPx: 200, bottomPx: 50, stopLoss: null, baseWatch: null },
    } as unknown as SmartOrder
    const html = draw(
      <PositionsTable
        {...positionsShared}
        smartOrders={[grid]}
        positions={[held]}
        settled={true}
        failed={false}
        openId={held.id}
        onAdd={() => {}}
        onEdit={() => {}}
        onFlip={() => {}}
        onClose={() => {}}
        onMargin={null}
      />
    )
    expect(html).toContain(">Grid<")
    expect(html).toContain('data-state="selected"')
    // No tick boxes until Mass select is on.
    expect(html).not.toContain('aria-label="Select the BTC position"')
  })

  it("keeps the Journal's tick boxes hidden until Mass select", () => {
    const props = {
      ...shared,
      trades: [liveTrade("mainnet")],
      settled: true,
      failed: false,
      openId: null,
      ticked: new Set<string>(),
      onTickTrade: () => {},
      onTickVisible: () => {},
      tickAllState: () => false as const,
    }
    expect(draw(<TradesTable {...props} />)).not.toContain('aria-label="Select every Journal row that can be deleted"')
    expect(draw(<TradesTable {...props} selectShown />)).toContain('aria-label="Select every Journal row that can be deleted"')
  })
})

describe("the keyboard in Trade's tables (1 Jan 2027)", () => {
  it("stops once in the list, moves with the arrows, and Enter opens a row but never acts for its buttons", async () => {
    const opened: string[] = []
    const cancelled: string[] = []
    const order = (id: string, symbol: string, px: number) =>
      ({ id, walletId: "practice", marketKey: `hyperliquid:mainnet:${symbol}`, side: "buy", px, sz: 1, leverage: 1, maxLeverage: 10, reduceOnly: false, slPx: 1 }) as unknown as TradeOrder
    const host = document.createElement("div")
    document.body.append(host)
    const root = createRoot(host)
    await act(async () =>
      root.render(
        <TooltipProvider>
          <OpenOrdersTable
            {...shared}
            orders={[order("one", "BTC", 20), order("two", "ETH", 10)]}
            settled
            failed={false}
            onSelectMarket={(key) => opened.push(key)}
            onCancel={(one) => cancelled.push(one.id)}
            onResume={async () => true}
          />
        </TooltipProvider>
      )
    )
    const rows = [...host.querySelectorAll<HTMLElement>("tr[data-list-row]")]
    expect(rows.map((row) => row.tabIndex)).toEqual([0, -1])
    const key = (target: Element, name: string) =>
      act(async () => void target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })))
    rows[0].focus()
    await key(rows[0], "ArrowDown")
    expect(document.activeElement).toBe(rows[1])
    expect(rows.map((row) => row.tabIndex)).toEqual([-1, 0])
    await key(rows[1], "Enter")
    expect(opened).toEqual(["hyperliquid:mainnet:ETH"])
    // The row does nothing for an Enter that belongs to its Cancel button.
    await key(rows[1].querySelector('[aria-label="Cancel the ETH order"]')!, "Enter")
    expect(opened).toHaveLength(1)
    expect(cancelled).toEqual([])
    await act(async () => root.unmount())
    host.remove()
  })
})
