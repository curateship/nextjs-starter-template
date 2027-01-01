import * as React from "react"

import { BacktestFocusLayer } from "@/components/backtest/backtest-focus-layer"
import { BacktestMarksLayer, type ChartFillMark } from "@/components/backtest/backtest-marks-layer"
import { PriceChart } from "@/components/trade/price-chart"
import { ErrorRow } from "@/components/ui/error-row"
import { loadRememberedChartOptions } from "@/lib/api/trade/chart-options"
import { getCopyTradeErrorMessage, loadCandlesOf } from "@/lib/api/trade/copy-trade"
import { tradeView } from "@/lib/copy-trade/trade-window"
import { marketSymbolOf } from "@/lib/copy-trade/trader-names"
import type { TraderTradeRow } from "@/lib/copy-trade/trader"
import type { TradeOrder } from "@/lib/copy-trade/round-trips"
import { formatDateTime } from "@/lib/format/format-time"
import { useLoad } from "@/lib/hooks/use-load"
import { DEFAULT_CHART_OPTIONS } from "@/lib/trade/chart-options"
import { formatPrice, formatWholeUsd } from "@/lib/trade/format"

/**
 * One finished trade on its coin's candles: an arrow for each of the trader's
 * orders and a dotted line from where they got in to where they got out, drawn
 * by the layers a backtest's chart uses. Its clock is the timezone picked under
 * View options on the Trade chart.
 */
export function TraderTradeChart({ trade }: { trade: TraderTradeRow & { orders: TradeOrder[] } }) {
  const { data, error, retry } = useLoad(
    async () => {
      const [candles, chart] = await Promise.all([loadCandlesOf(trade), loadRememberedChartOptions()])
      return { ...candles, options: { ...DEFAULT_CHART_OPTIONS, zone: chart.options.zone } }
    },
    getCopyTradeErrorMessage,
    { keys: [trade.id] }
  )
  const marks = React.useMemo(
    () =>
      trade.orders.map(
        (order): ChartFillMark => ({
          at: order.at,
          side: order.side,
          px: order.px,
          sz: order.sz,
          label: `${order.side === "buy" ? "Bought" : "Sold"} ${formatWholeUsd(order.px * order.sz)} at ${formatPrice(order.px)}`,
          detail: [formatDateTime(new Date(order.at))],
        })
      ),
    [trade.orders]
  )
  const trip = {
    n: 1,
    entryAt: trade.openedAt,
    entryPx: trade.entryPx,
    exitAt: trade.closedAt,
    exitPx: trade.exitPx,
    pnl: trade.pnl,
  }

  if (error && !data) return <ErrorRow message={error} onRetry={retry} />
  if (!data) {
    return (
      <div
        role="status"
        aria-label="Reading candles"
        className="h-full min-h-0 w-full flex-1 bg-muted/30 motion-safe:animate-pulse motion-reduce:bg-muted/20"
      />
    )
  }
  if (data.bars.length === 0) {
    return (
      <p className="flex flex-1 items-center justify-center p-6 text-center text-sm text-muted-foreground">
        {`No candles are kept for ${marketSymbolOf(trade.marketId)} that far back, so this trade can't be drawn.`}
      </p>
    )
  }
  return (
    <div className="relative min-h-0 flex-1 motion-safe:animate-in motion-safe:duration-300 motion-safe:fade-in-0">
      <PriceChart
        candles={data.bars}
        options={data.options}
        viewKey={`${trade.id}:${data.interval}`}
        readView={() => tradeView(trade, data.interval, data.bars[data.bars.length - 1].openTime)}
        overlay={(surface) => (
          <>
            <BacktestMarksLayer surface={surface} fills={marks} />
            <BacktestFocusLayer surface={surface} trades={[trip]} focus={[trip]} />
          </>
        )}
      />
    </div>
  )
}
