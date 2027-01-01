import * as React from "react"

import { useKeptFresh } from "@/components/copy-trade/use-kept-fresh"
import { SideRows } from "@/components/shared/notes/side-rows"
import { WidgetCard } from "@/components/shared/widgets/widget-card"
import { WidgetGrid } from "@/components/shared/widgets/widget-grid"
import { WidgetMenu } from "@/components/shared/widgets/widget-menus"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import { getCopyTradeErrorMessage, loadCopyTradeOverview } from "@/lib/api/trade/copy-trade"
import { COPY_TRADE_WIDGET_OFFER, findCopyTradeWidget } from "@/lib/copy-trade/copy-trade-widgets"
import { hearingWords } from "@/lib/copy-trade/listen-state"
import { moveWords } from "@/lib/copy-trade/trader-moves"
import { traderName } from "@/lib/copy-trade/trader-names"
import { formatTimeAgo } from "@/lib/format/format-time"
import { useLoad } from "@/lib/hooks/use-load"
import { formatChange } from "@/lib/trade/format"

/**
 * The Copy trade dashboard's Overview: its widgets in the shell's rows, as the
 * Bots Overview is.
 *
 * - **Best today** is the ranked traders who made the most percent today, out
 *   of Hyperliquid's hourly file, so it is as fresh as that file.
 * - **Your copies** is each copy that runs or is paused, with today's result.
 * - **Latest trades** is what the traders you follow opened and closed.
 */
export function CopyTradeOverview({
  layout,
  onChange,
  onOpenTrader,
  onOpenCopy,
  onShowTraders,
}: {
  layout: WidgetLayout
  onChange: (layout: WidgetLayout) => void
  onOpenTrader: (address: string) => void
  onOpenCopy: (id: string) => void
  onShowTraders: () => void
}) {
  const read = useLoad(loadCopyTradeOverview, getCopyTradeErrorMessage, { remember: "copy-trade-overview" })
  const data = useKeptFresh(read.data, loadCopyTradeOverview)
  const draw = (id: string): React.ReactNode => {
    if (!data) return read.error ? <ErrorRow message={read.error} onRetry={read.retry} /> : <LoadingRow label="Reading" />
    const quiet = hearingWords(data.hearing)
    const deaf = quiet ? <p className="pb-2 text-xs text-amber-700 dark:text-amber-300">{quiet}</p> : null
    if (id === "best-today") {
      return (
        <SideRows
          rows={data.best.map((trader) => ({
            key: trader.address,
            name: traderName(trader),
            value: formatChange(trader.percent / 100),
            onPress: () => onOpenTrader(trader.address),
          }))}
          empty="No ranked trader is up today, or Trade has not finished its first read."
        />
      )
    }
    if (id === "your-copies") {
      return data.copies.length ? (
        <>
          {deaf}
          <SideRows
            rows={data.copies.map((copy) => ({
              key: copy.id,
              name: copy.status === "paused" ? `${traderName(copy)}, paused` : traderName(copy),
              value: formatChange(copy.today / 100),
              onPress: () => onOpenCopy(copy.id),
            }))}
            empty=""
          />
        </>
      ) : (
        <div className="grid justify-items-start gap-2 text-sm text-muted-foreground">
          You copy nobody yet. Open a trader and click Copy, or Try with practice money.
          <Button type="button" variant="outline" size="sm" onClick={onShowTraders}>
            Show traders
          </Button>
        </div>
      )
    }
    return (
      <>
        {deaf}
        <SideRows
          rows={data.moves.map((move) => ({
            key: `${move.address}:${move.marketId}:${move.kind}:${move.at}`,
            name: moveWords(traderName(move), move),
            value: formatTimeAgo(new Date(move.at)),
            onPress: () => onOpenTrader(move.address),
          }))}
          empty="Nothing yet. Click the star on a trader, and what they open and close shows here."
        />
      </>
    )
  }
  return (
    <WidgetGrid
      offer={COPY_TRADE_WIDGET_OFFER}
      layout={layout}
      onChange={onChange}
      drawWidget={(id) => {
        const widget = findCopyTradeWidget(id)
        if (!widget) return null
        const Icon = widget.icon
        return (
          <WidgetCard title={widget.label} icon={<Icon />} menu={<WidgetMenu title={widget.label} />}>
            <ScrollArea className="min-h-0 flex-1">
              <div className="p-3">{draw(id)}</div>
            </ScrollArea>
          </WidgetCard>
        )
      }}
    />
  )
}
