import * as React from "react"

import { PriceChart, type ChartSurface } from "@/components/trade/price-chart"
import { ChartWait } from "@/components/trade/trade-window/trade-window"
import { ErrorRow } from "@/components/ui/error-row"
import { loadRememberedChartOptions } from "@/lib/api/trade/chart-options"
import { tradeView, type TradeCandles } from "@/lib/copy-trade/trade-window"
import { useLoad } from "@/lib/hooks/use-load"
import { DEFAULT_CHART_OPTIONS } from "@/lib/trade/chart-options"

/**
 * One trade on its coin's candles, zoomed to it. The candle size comes from how
 * long it lasted, and the clock is the timezone picked under View options on
 * the Trade chart. Give it the trade's id as its `key`.
 */
export function TradeWindowChart({
  coin,
  openedAt,
  closedAt,
  load,
  describeError,
  children,
}: {
  coin: string
  openedAt: number
  /** Null while it is still held, which draws it up to now. */
  closedAt: number | null
  load: (span: { openedAt: number; closedAt: number }) => Promise<TradeCandles>
  describeError: (error: unknown) => string
  /** The buys and sells, drawn over the candles. */
  children: (surface: ChartSurface) => React.ReactNode
}) {
  const [now] = React.useState(() => Date.now())
  const span = { openedAt, closedAt: closedAt ?? now }
  const { data, error, retry } = useLoad(
    async () => {
      const [candles, chart] = await Promise.all([load(span), loadRememberedChartOptions()])
      return { ...candles, options: { ...DEFAULT_CHART_OPTIONS, zone: chart.options.zone } }
    },
    describeError,
    { keys: [span.openedAt, span.closedAt] }
  )
  if (error && !data) return <ErrorRow message={error} onRetry={retry} />
  if (!data) return <ChartWait label="Reading candles" />
  if (data.bars.length === 0) {
    return (
      <p className="flex flex-1 items-center justify-center p-6 text-center text-sm text-muted-foreground">
        {`No candles are kept for ${coin} that far back, so this trade can't be drawn.`}
      </p>
    )
  }
  return (
    <div className="relative min-h-0 flex-1 motion-safe:animate-in motion-safe:duration-300 motion-safe:fade-in-0">
      <PriceChart
        candles={data.bars}
        options={data.options}
        viewKey={`${span.openedAt}:${span.closedAt}:${data.interval}`}
        readView={() => tradeView(span, data.interval, data.bars[data.bars.length - 1].openTime)}
        overlay={children}
      />
    </div>
  )
}
