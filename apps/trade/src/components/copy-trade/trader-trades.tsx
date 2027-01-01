import * as React from "react"

import { CrmTable, CrmTableRow, Dot, MainCell } from "@/components/crm/crm-table"
import { DashboardTablePagination } from "@/components/shared/dashboard-table"
import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { TableCell } from "@/components/ui/table"
import { getCopyTradeErrorMessage, loadTradesOf } from "@/lib/api/trade/copy-trade"
import { tradePercent, type TraderReading, type TraderTradeSort } from "@/lib/copy-trade/trader"
import { marketSymbolOf } from "@/lib/copy-trade/trader-names"
import { formatDate, formatMonthDay } from "@/lib/format/format-time"
import { useLoad } from "@/lib/hooks/use-load"
import { formatChange, formatWholeUsd } from "@/lib/trade/format"
import { MADE_MONEY_DOT, moneyTone } from "@/lib/trade/money-tone"
import { dayStart } from "@/lib/trade/pnl/periods"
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
  { key: "made", label: "Made / lost", column: "meta", className: "max-sm:pr-2" },
  { key: "opened", label: "Opened", column: "meta", className: "hidden @min-[705px]:table-cell" },
  { key: "closed", label: "Closed", column: "meta", className: "max-sm:pr-2" },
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

const ROWS_PER_PAGE = 50

/**
 * The finished trades of an opened trader, a page at a time (Tyler, 1 Jan 2027:
 * "Dont use infinite scroll ... use standard pagination"), in the order picked
 * and of one day when one is picked in the calendar. Held by the record, so the
 * big window lists the same ones.
 */
export function useTraderTrades(
  address: string,
  /** Goes up when a read ends, so the lines are read again. */
  finished: number,
  day: string | undefined
) {
  const [order, setOrder] = React.useState<Order>({ sort: "closed", dir: "desc" })
  const [pageSize, setPageSize] = React.useState(ROWS_PER_PAGE)
  // Another order, day or trader starts at the first page again.
  const list = `${address}:${day ?? ""}:${order.sort}:${order.dir}:${pageSize}`
  const [picked, setPicked] = React.useState({ list, page: 1 })
  const page = picked.list === list ? picked.page : 1
  const read = useLoad(
    async () => ({ of: `${address}:${day ?? ""}`, ...(await loadTradesOf(address, { ...order, page, pageSize, day })) }),
    getCopyTradeErrorMessage,
    { keys: [list, page, finished] }
  )
  // Another page or order keeps the lines until the new ones are here. Another day's or trader's lines never stand in.
  const answer = read.data?.of === `${address}:${day ?? ""}` ? read.data : null
  const total = answer?.total ?? 0
  return {
    ready: answer !== null,
    error: read.error,
    retry: read.retry,
    trades: answer?.trades ?? [],
    day,
    order,
    page: answer?.page ?? page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    setPage: (next: number) => setPicked({ list, page: next }),
    setPageSize,
    toggleSort: (sort: TraderTradeSort) =>
      setOrder(
        sort === order.sort
          ? { sort, dir: order.dir === "asc" ? "desc" : "asc" }
          : { sort, dir: sort === "coin" || sort === "side" ? "asc" : "desc" }
      ),
  }
}

export type TraderTradeList = ReturnType<typeof useTraderTrades>

/** The pages under the list. Nothing under one short enough for the smallest page. */
export function TradePages({ list, narrow = false }: {
  list: TraderTradeList
  /** In the big window's list, which has no room to ask how many rows. */
  narrow?: boolean
}) {
  if (list.total <= (narrow ? list.pageSize : 10)) return null
  return (
    <div className="shrink-0 border-t">
      <DashboardTablePagination
        page={list.page}
        pageSize={list.pageSize}
        total={list.total}
        totalPages={list.totalPages}
        onPageChange={list.setPage}
        onPageSizeChange={list.setPageSize}
        pageSizeOptions={narrow ? [list.pageSize] : undefined}
      />
    </div>
  )
}

/** The opened trader's trades, one line each. A line opens the trade in the big window. */
export function TraderTrades({
  list,
  reading,
  onReadAgain,
  smallestUsd,
  openTradeId,
  onOpenTrade,
}: {
  list: TraderTradeList
  reading: TraderReading
  onReadAgain: () => void
  /** Trades under this don't count in the win rate and the rest, so their lines are grey and say so. */
  smallestUsd: number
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
    <>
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
            : (
                <span className="whitespace-normal">
                  {list.day
                    ? `No trades from ${formatDate(new Date(dayStart(list.day)))} are kept. The calendar has that day's result, and Hyperliquid had already dropped its trades when this trader was first opened.`
                    : "No finished trades in what Hyperliquid keeps of this wallet."}
                </span>
              )
      }
      listKey={`${list.page}:${list.day ?? ""}`}
    >
      {trades.map((trade) => {
        const percent = tradePercent(trade)
        const coin = marketSymbolOf(trade.marketId)
        const side = trade.direction === "long" ? "Long" : "Short"
        const small = trade.usd < smallestUsd
        const cell = (key?: string) => cn(key && COLUMN_CLASS.get(key), small && "text-muted-foreground")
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
              line={small ? `Not counted, under ${formatWholeUsd(smallestUsd)}` : undefined}
              lead={<Dot className={small ? "bg-muted-foreground/40" : trade.pnl > 0 ? MADE_MONEY_DOT : trade.pnl < 0 ? "bg-destructive" : "bg-muted-foreground"} />}
            />
            <TableCell column="meta" className={cell("side")}>
              {side}
            </TableCell>
            <TableCell column="meta" className={cn(cell("made"), !small && moneyTone(trade.pnl))}>
              {percent === null ? "Not known" : formatChange(percent / 100)}
              {trade.liquidated ? <span className="text-muted-foreground"> by force</span> : null}
            </TableCell>
            <TableCell column="meta" className={cell("opened")}>
              {tradeTime(trade.openedAt)}
            </TableCell>
            <TableCell column="meta" className={cell("closed")}>
              <span className="@md:hidden">{formatMonthDay(new Date(trade.closedAt))}</span>
              <span className="hidden @md:inline">{tradeTime(trade.closedAt)}</span>
            </TableCell>
            <TableCell column="meta" className={cell("held")}>
              {describeDuration(trade.closedAt - trade.openedAt)}
            </TableCell>
            <TableCell column="meta" className={cell("size")}>
              {formatWholeUsd(trade.usd)}
              <span className="text-muted-foreground">{` in ${trade.buys + trade.sells} orders`}</span>
            </TableCell>
          </CrmTableRow>
        )
      })}
    </CrmTable>
    <TradePages list={list} />
    </>
  )
}
