import * as React from "react"

import { CrmTable, CrmTableRow, Dot, MainCell } from "@/components/crm/crm-table"
import { LoadMoreButton } from "@/components/shared/load-more-button"
import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { TableCell } from "@/components/ui/table"
import { getCopyTradeErrorMessage, loadTradesOf } from "@/lib/api/trade/copy-trade"
import { tradePercent, type TraderReading, type TraderTradePage, type TraderTradeSort } from "@/lib/copy-trade/trader"
import { marketSymbolOf } from "@/lib/copy-trade/trader-names"
import { formatMonthDay } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { formatChange, formatWholeUsd } from "@/lib/trade/format"
import { MADE_MONEY_DOT, moneyTone } from "@/lib/trade/money-tone"
import { tradeTime } from "@/lib/trade/trade-time"
import { describeDuration } from "@/lib/trade/trading-rules"
import { cn } from "@/lib/utils"

type Order = { sort: TraderTradeSort; dir: "asc" | "desc" }

/**
 * How wide the middle has to be for a column to show, measured in Chromium on
 * 1 Jan 2027. Size drops out first, then Held, then Opened. On a phone the
 * side moves under the coin and Closed is the day alone.
 */
const COLUMNS: TableHeaderColumn<TraderTradeSort>[] = [
  { key: "coin", label: "Coin", column: "main", className: "min-w-40" },
  { key: "side", label: "Side", column: "meta", className: "hidden @md:table-cell" },
  { key: "made", label: "Made / lost", column: "meta" },
  { key: "opened", label: "Opened", column: "meta", className: "hidden @min-[705px]:table-cell" },
  { key: "closed", label: "Closed", column: "meta" },
  { key: "held", label: "Held", column: "meta", className: "hidden @min-[905px]:table-cell" },
  { key: "size", label: "Size", column: "meta", className: "hidden @min-[1100px]:table-cell" },
]

const COLUMN_CLASS = new Map(COLUMNS.map((column) => [column.key, column.className]))

/** Why the list is short or empty, in place of a table that says nothing. */
export const READING_LINES: Record<Exclude<TraderReading, "read">, string> = {
  reading: "Reading this trader's trades from Hyperliquid. A busy wallet takes a few minutes.",
  "no-room": "Trade is reading other wallets. Try again in a minute.",
  failed: "This trader's trades could not be read.",
}

/**
 * Every finished trade of an opened trader, in the order picked, as many pages
 * as were asked for. Held by the record, so the big window lists the same ones.
 */
export function useTraderTrades(
  address: string,
  /** Goes up when a read ends, so the lines are read again. */
  finished: number
) {
  const [order, setOrder] = React.useState<Order>({ sort: "closed", dir: "desc" })
  const key = `${address}:${finished}:${order.sort}:${order.dir}`
  const first = useLoad(
    async () => ({ key, page: await loadTradesOf(address, { ...order, from: 0 }) }),
    getCopyTradeErrorMessage,
    { keys: [key] }
  )
  // Pages after the first belong to the order they were read in.
  const [more, setMore] = React.useState<{ key: string; trades: TraderTradePage["trades"] }>({ key, trades: [] })
  const [run, loadingMore] = useAsyncAction(getCopyTradeErrorMessage)
  const page = first.data?.page
  const trades = page ? [...page.trades, ...(more.key === first.data?.key ? more.trades : [])] : []
  return {
    ready: page !== undefined,
    error: first.error,
    retry: first.retry,
    trades,
    order,
    toggleSort: (sort: TraderTradeSort) =>
      setOrder(
        sort === order.sort
          ? { sort, dir: order.dir === "asc" ? "desc" : "asc" }
          : { sort, dir: sort === "coin" || sort === "side" ? "asc" : "desc" }
      ),
    loadMore:
      page && page.total > trades.length ? (
        <LoadMoreButton
          loading={loadingMore}
          onClick={() =>
            void run(async () => {
              const next = await loadTradesOf(address, { ...order, from: trades.length })
              setMore({ key, trades: [...trades.slice(page.trades.length), ...next.trades] })
            })
          }
        />
      ) : null,
  }
}

/** The opened trader's trades, one line each. A line opens the trade in the big window. */
export function TraderTrades({
  list,
  reading,
  onReadAgain,
  openTradeId,
  onOpenTrade,
}: {
  list: ReturnType<typeof useTraderTrades>
  reading: TraderReading
  onReadAgain: () => void
  openTradeId: string | undefined
  onOpenTrade: (tradeId: string) => void
}) {
  const { trades, order } = list
  if (!list.ready) {
    return list.error ? (
      <ErrorRow message={list.error} onRetry={list.retry} />
    ) : (
      <LoadingRow label="Reading trades" />
    )
  }
  if (trades.length === 0 && (reading === "no-room" || reading === "failed")) {
    return <ErrorRow message={READING_LINES[reading]} onRetry={onReadAgain} />
  }
  return (
    <CrmTable
      columns={COLUMNS}
      sort={order.sort}
      direction={order.dir}
      onSort={list.toggleSort}
      actions={false}
      empty={
        trades.length
          ? null
          : reading === "reading"
            ? READING_LINES.reading
            : <span className="whitespace-normal">No finished trades in what Hyperliquid keeps of this wallet.</span>
      }
      after={list.loadMore ? <div className="flex justify-center p-3">{list.loadMore}</div> : null}
    >
      {trades.map((trade) => {
        const percent = tradePercent(trade)
        const coin = marketSymbolOf(trade.marketId)
        const side = trade.direction === "long" ? "Long" : "Short"
        return (
          <CrmTableRow
            key={`${trade.address}:${trade.id}`}
            open={trade.id === openTradeId}
            label={`${coin} ${trade.direction}`}
            cog={false}
            onOpen={() => onOpenTrade(trade.id)}
          >
            <MainCell
              name={coin}
              narrow={side}
              lead={<Dot className={trade.pnl > 0 ? MADE_MONEY_DOT : trade.pnl < 0 ? "bg-destructive" : "bg-muted-foreground"} />}
            />
            <TableCell column="meta" className={COLUMN_CLASS.get("side")}>
              {side}
            </TableCell>
            <TableCell column="meta" className={cn(moneyTone(trade.pnl))}>
              {percent === null ? "Not known" : formatChange(percent / 100)}
              {trade.liquidated ? <span className="text-muted-foreground"> by force</span> : null}
            </TableCell>
            <TableCell column="meta" className={COLUMN_CLASS.get("opened")}>
              {tradeTime(trade.openedAt)}
            </TableCell>
            <TableCell column="meta">
              <span className="@md:hidden">{formatMonthDay(new Date(trade.closedAt))}</span>
              <span className="hidden @md:inline">{tradeTime(trade.closedAt)}</span>
            </TableCell>
            <TableCell column="meta" className={COLUMN_CLASS.get("held")}>
              {describeDuration(trade.closedAt - trade.openedAt)}
            </TableCell>
            <TableCell column="meta" className={COLUMN_CLASS.get("size")}>
              {formatWholeUsd(trade.usd)}
              <span className="text-muted-foreground">{` in ${trade.buys + trade.sells} orders`}</span>
            </TableCell>
          </CrmTableRow>
        )
      })}
    </CrmTable>
  )
}
