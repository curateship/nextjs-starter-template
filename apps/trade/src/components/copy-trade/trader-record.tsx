import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { ArrowLeftIcon } from "lucide-react"

import type { CopyTradeSectionProps } from "@/components/copy-trade/copy-trade-dashboard"
import { TraderTradeView } from "@/components/copy-trade/trade-view"
import { TraderPanel } from "@/components/copy-trade/trader-panel"
import { TraderTrades, useTraderTrades } from "@/components/copy-trade/trader-trades"
import { useTraderReading } from "@/components/copy-trade/use-trader"
import { DashboardCardHeader, dashboardCardHeadingClassName } from "@/components/shared/dashboard-card-header"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { tradeStatus, TradeWindow, type WindowTrade } from "@/components/trade/trade-window/trade-window"
import { Button } from "@/components/ui/button"
import { traderFiltersOf, type CopyTradeSearch } from "@/lib/copy-trade/copy-trade-search"
import { DEFAULT_TRADER_PERIOD } from "@/lib/copy-trade/rules"
import { tradePercent, type TraderList, type TraderTradeRow } from "@/lib/copy-trade/trader"
import { marketSymbolOf, shortAddress, traderName } from "@/lib/copy-trade/trader-names"
import { formatChange } from "@/lib/trade/format"
import { moneyTone } from "@/lib/trade/money-tone"
import { tradeTime } from "@/lib/trade/trade-time"

/**
 * A trader opened in the middle: every finished trade. A click on one opens it
 * in the big window. Opening it reads the wallet's trades from Hyperliquid, as far
 * back as they are kept, and Trade keeps them from then on.
 */
export function TraderRecord({
  address,
  list: traders,
  search,
  headingEnd,
  frame,
  go,
}: { address: string; list: TraderList } & CopyTradeSectionProps) {
  const router = useRouter()
  const refresh = React.useCallback(() => router.invalidate(), [router])
  const reading = useTraderReading(address)
  const known = traders.rows.find((row) => row.address === address)
  const name = known ? traderName(known) : shortAddress(address)
  const change = (values: Partial<CopyTradeSearch>, how?: { push?: boolean }) => go({ ...search, ...values }, how)
  const openTrader = (other: string) => change({ open: other, full: true, trade: undefined }, { push: true })
  const list = useTraderTrades(address, reading.finished)

  return frame({
    ids: [address],
    openId: address,
    header: (
      <DashboardCardHeader className="gap-2">
        <PanelReopenButton side="left" label="Show the page" />
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Back to the traders"
          onClick={() => change({ full: undefined, trade: undefined }, { push: true })}
        >
          <ArrowLeftIcon className="size-4" />
        </Button>
        {/* No name: the right panel has it (Tyler, 1 Jan 2027: "remove wallet name, just back arrow is enough"). */}
        <h2 className={dashboardCardHeadingClassName}>Trades</h2>
        <div className="ml-auto flex min-w-0 shrink-0 items-center gap-1">
          {reading.state === "reading" ? (
            <span role="status" className="hidden text-xs text-muted-foreground @3xl:inline">
              Reading trades from Hyperliquid
            </span>
          ) : null}
          {headingEnd}
        </div>
      </DashboardCardHeader>
    ),
    middle: (
      <TraderTrades
        list={list}
        reading={reading.state}
        onReadAgain={reading.again}
        openTradeId={search.trade}
        onOpenTrade={(trade) => change({ trade }, { push: true })}
      />
    ),
    windows: (
      <TradeWindow
        trades={list.trades.map(listed)}
        picked={search.trade ?? null}
        onPick={(trade) => change({ trade })}
        onClose={() => change({ trade: undefined })}
        line={`Trades of ${name}`}
        // A trade's id starts with its coin.
        unlisted={search.trade ? marketSymbolOf(search.trade.replace(/:[^:]*$/, "")) : undefined}
        after={list.loadMore}
      >
        {(id) => <TraderTradeView key={id} address={address} id={id} />}
      </TradeWindow>
    ),
    right: {
      label: "Trader",
      content: (
        <TraderPanel
          address={address}
          period={traderFiltersOf(search).period ?? DEFAULT_TRADER_PERIOD}
          refreshes={`${reading.finished}`}
          folders={traders.folders}
          onChanged={refresh}
          onOpenTrader={openTrader}
          onOpenCopy={(id) => go({ view: "copying", open: id, full: true }, { push: true })}
        />
      ),
    },
  })
}

function listed(trade: TraderTradeRow): WindowTrade {
  const percent = tradePercent(trade)
  return {
    id: trade.id,
    coin: marketSymbolOf(trade.marketId),
    direction: trade.direction,
    line: tradeTime(trade.closedAt),
    result: percent === null ? null : { words: formatChange(percent / 100), tone: moneyTone(percent) },
    status: tradeStatus(trade.pnl),
  }
}
