import * as React from "react"
import { ArrowLeftIcon } from "lucide-react"

import type { CopyTradeSectionProps } from "@/components/copy-trade/copy-trade-dashboard"
import { DayChip } from "@/components/copy-trade/day-chip"
import { CopiedTradeView } from "@/components/copy-trade/trade-view"
import { CrmTable, CrmTableRow, Dot, MainCell } from "@/components/crm/crm-table"
import { DashboardCardHeader, dashboardCardHeadingClassName } from "@/components/shared/dashboard-card-header"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { ChartWait, tradeStatus, TradeWindow, type WindowTrade } from "@/components/trade/trade-window/trade-window"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { TableCell, TableRow } from "@/components/ui/table"
import { getCopyTradeErrorMessage, loadTradesOfCopy } from "@/lib/api/trade/copy-trade"
import { endOf, tradesOnDay, type CopiedTrade, type CopyListRow, type SkippedTrade } from "@/lib/copy-trade/copies"
import { awayText, speedText } from "@/lib/copy-trade/sort-copies"
import { marketSymbolOf, traderName } from "@/lib/copy-trade/trader-names"
import { formatMonthDay } from "@/lib/format/format-time"
import { useLoad } from "@/lib/hooks/use-load"
import { formatChange } from "@/lib/trade/format"
import { MADE_MONEY_DOT, moneyTone } from "@/lib/trade/money-tone"
import { tradeTime } from "@/lib/trade/trade-time"
import { cn } from "@/lib/utils"

/** A copy opened in the middle: what it copied beside what the trader got, and what it skipped. */
export function CopyRecord({
  copy,
  search,
  headingEnd,
  frame,
  go,
  right,
}: {
  copy: CopyListRow
  right: { label: string; content: React.ReactNode }
} & CopyTradeSectionProps) {
  const tab = search.tab === "skipped" ? "skipped" : "copied"
  const name = traderName(copy)
  // Read again when the list says something was copied, sold or skipped.
  const { data, error, retry } = useLoad(
    async () => ({ id: copy.id, detail: await loadTradesOfCopy(copy.id) }),
    getCopyTradeErrorMessage,
    { keys: [copy.id, copy.copied, copy.skipped, copy.madeUsd] }
  )
  const detail = data?.id === copy.id ? data.detail : null
  // The big window lists the trades in the table's order.
  const [order, toggleSort] = useOrder<CopiedColumn>("closed", ["coin", "side"])
  const { day } = search
  const trades = React.useMemo(() => {
    const all = detail?.trades ?? []
    return inOrderOf(day ? tradesOnDay(all, day) : all, COPIED_VALUE[order.sort], order.dir)
  }, [detail, order, day])
  const pick = (trade: string | undefined, how?: { push: boolean }) => go({ ...search, trade }, how)

  return frame({
    ids: [copy.id],
    openId: copy.id,
    header: (
      <DashboardCardHeader className="gap-2">
        <PanelReopenButton side="left" label="Show the page" />
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Back to the copies"
          onClick={() => go({ ...search, full: undefined, tab: undefined, day: undefined, trade: undefined }, { push: true })}
        >
          <ArrowLeftIcon className="size-4" />
        </Button>
        <h2 className={cn(dashboardCardHeadingClassName, "min-w-0 shrink truncate")}>{`Copy of ${name}`}</h2>
        <DashboardTabs
          className="flex-none"
          value={tab}
          onValueChange={(value) => go({ ...search, tab: value === "skipped" ? "skipped" : undefined, trade: undefined })}
          tabs={[
            { value: "copied", label: `Copied ${copy.copied.toLocaleString("en-US")}` },
            { value: "skipped", label: `Skipped ${copy.skipped.toLocaleString("en-US")}` },
          ]}
        />
        {day ? <DayChip day={day} onClear={() => go({ ...search, day: undefined, trade: undefined })} /> : null}
        <div className="ml-auto flex shrink-0 items-center gap-1">{headingEnd}</div>
      </DashboardCardHeader>
    ),
    middle: detail ? (
      tab === "copied" ? (
        <CopiedTrades
          trades={trades}
          name={name}
          oneDay={day !== undefined}
          order={order}
          onSort={toggleSort}
          openTradeId={search.trade}
          onOpenTrade={(trade) => pick(trade, { push: true })}
        />
      ) : (
        <SkippedTrades skipped={detail.skipped} total={copy.skipped} />
      )
    ) : error ? (
      <ErrorRow message={error} onRetry={retry} />
    ) : (
      <LoadingRow label="Reading the copied trades" />
    ),
    right,
    windows: (
      <TradeWindow
        trades={trades.map(listed)}
        picked={search.trade ?? null}
        onPick={(trade) => pick(trade)}
        onClose={() => pick(undefined)}
        line={`Copied from ${name}`}
      >
        {(id) => {
          const trade = trades.find((one) => one.id === id)
          if (trade) return <CopiedTradeView key={id} trade={trade} />
          return detail ? (
            <p className="p-6 text-center text-sm text-muted-foreground">This copy has no such trade.</p>
          ) : (
            <ChartWait label="Reading the trade" />
          )
        }}
      </TradeWindow>
    ),
  })
}

function listed(trade: CopiedTrade): WindowTrade {
  return {
    id: trade.id,
    coin: marketSymbolOf(trade.marketId),
    direction: trade.direction,
    line:
      trade.closedAt !== null
        ? tradeTime(trade.closedAt)
        : trade.leftCopy
          ? `Opened ${tradeTime(trade.openedAt)}, then left the copy`
          : `Open since ${tradeTime(trade.openedAt)}`,
    result: trade.yours === null ? null : { words: formatChange(trade.yours / 100), tone: moneyTone(trade.yours) },
    status: tradeStatus(trade.yours, trade.closedAt === null && !trade.leftCopy),
  }
}

/** As tall as the rows of the other tables. A skipped trade opens nothing, so nothing about it says it does. */
const PLAIN_ROW = "h-9 [&>td]:py-1"

type CopiedColumn = "coin" | "side" | "closed" | "yours" | "trader" | "later" | "away"

/**
 * How wide the middle has to be for a column to show, measured in Chromium on
 * 1 Jan 2027. On a phone the side moves under the coin and Closed is the day alone.
 */
const COPIED: TableHeaderColumn<CopiedColumn>[] = [
  { key: "coin", label: "Coin", column: "main", className: "min-w-28" },
  { key: "side", label: "Side", column: "meta", className: "hidden @md:table-cell" },
  { key: "closed", label: "Closed", column: "meta" },
  { key: "yours", label: "Yours", column: "meta" },
  { key: "trader", label: "The trader", column: "meta", className: "hidden @min-[590px]:table-cell" },
  { key: "later", label: "Later by", column: "meta", className: "hidden @min-[750px]:table-cell" },
  { key: "away", label: "Price away", column: "meta", className: "hidden @min-[890px]:table-cell" },
]
const COPIED_CLASS = new Map(COPIED.map((column) => [column.key, column.className]))

const COPIED_VALUE: Record<CopiedColumn, (trade: CopiedTrade) => number | string | null> = {
  coin: (trade) => marketSymbolOf(trade.marketId),
  side: (trade) => trade.direction,
  // Still open counts as newer than any that closed.
  closed: endOf,
  yours: (trade) => trade.yours,
  trader: (trade) => trade.trader,
  later: (trade) => trade.laterMs,
  away: (trade) => trade.priceAway,
}

function CopiedTrades({
  trades,
  name,
  oneDay,
  order,
  onSort,
  openTradeId,
  onOpenTrade,
}: {
  trades: readonly CopiedTrade[]
  name: string
  /** Only the trades of a day picked in the calendar. */
  oneDay: boolean
  order: Order<CopiedColumn>
  onSort: (column: CopiedColumn) => void
  openTradeId: string | undefined
  onOpenTrade: (tradeId: string) => void
}) {
  return (
    <CrmTable
      columns={COPIED}
      sort={order.sort}
      direction={order.dir}
      onSort={onSort}
      actions={false}
      empty={
        trades.length ? null : oneDay ? (
          "Nothing copied on this day."
        ) : (
          <span className="whitespace-normal">{`Nothing copied yet. The next trade ${name} makes shows here.`}</span>
        )
      }
    >
      {trades.map((trade) => {
        const coin = marketSymbolOf(trade.marketId)
        const side = trade.direction === "long" ? "Long" : "Short"
        return (
          <CrmTableRow
            key={trade.id}
            open={trade.id === openTradeId}
            label={`${coin} ${trade.direction}`}
            cog={false}
            onOpen={() => onOpenTrade(trade.id)}
          >
            <MainCell
              name={coin}
              narrow={side}
              lead={
                <Dot
                  className={
                    trade.yours === null || trade.yours === 0
                      ? "bg-muted-foreground"
                      : trade.yours > 0
                        ? MADE_MONEY_DOT
                        : "bg-destructive"
                  }
                />
              }
            />
            <TableCell column="meta" className={COPIED_CLASS.get("side")}>
              {side}
            </TableCell>
            <TableCell column="meta">
              {trade.closedAt === null ? (
                trade.leftCopy ? "Left the copy" : "Open"
              ) : (
                <>
                  <span className="@md:hidden">{formatMonthDay(new Date(trade.closedAt))}</span>
                  <span className="hidden @md:inline">{tradeTime(trade.closedAt)}</span>
                </>
              )}
            </TableCell>
            <Percent value={trade.yours} />
            <Percent value={trade.trader} className={COPIED_CLASS.get("trader")} />
            <TableCell column="meta" className={COPIED_CLASS.get("later")}>
              {speedText(trade.laterMs)}
            </TableCell>
            <TableCell column="meta" className={COPIED_CLASS.get("away")}>
              {awayText(trade.priceAway)}
            </TableCell>
          </CrmTableRow>
        )
      })}
    </CrmTable>
  )
}

function Percent({ value, className }: { value: number | null; className?: string }) {
  return (
    <TableCell column="meta" className={cn(className, value !== null && moneyTone(value))}>
      {value === null ? "-" : formatChange(value / 100)}
    </TableCell>
  )
}

type SkippedColumn = "coin" | "when" | "why"

const SKIPPED: TableHeaderColumn<SkippedColumn>[] = [
  { key: "coin", label: "Coin", column: "meta" },
  { key: "when", label: "When", column: "meta" },
  { key: "why", label: "Why it was skipped", column: "main" },
]
const SKIPPED_VALUE: Record<SkippedColumn, (one: SkippedTrade) => number | string> = {
  coin: (one) => marketSymbolOf(one.marketId),
  when: (one) => one.at,
  why: (one) => one.why,
}

function SkippedTrades({ skipped, total }: { skipped: readonly SkippedTrade[]; total: number }) {
  const [order, toggle] = useOrder<SkippedColumn>("when", ["coin", "why"])
  const rows = inOrderOf(skipped, SKIPPED_VALUE[order.sort], order.dir)
  return (
    <CrmTable
      columns={SKIPPED}
      sort={order.sort}
      direction={order.dir}
      onSort={toggle}
      actions={false}
      empty={rows.length ? null : "Nothing was skipped."}
      after={
        total > skipped.length ? (
          <p className="px-6 py-3 text-sm text-muted-foreground">
            {`The newest ${skipped.length.toLocaleString("en-US")} of ${total.toLocaleString("en-US")}.`}
          </p>
        ) : null
      }
    >
      {rows.map((one) => (
        <TableRow key={one.id} className={PLAIN_ROW}>
          <TableCell column="meta" className="text-foreground">
            {marketSymbolOf(one.marketId)}
          </TableCell>
          <TableCell column="meta">{tradeTime(one.at)}</TableCell>
          <TableCell column="main" className="whitespace-normal">
            {one.why}
          </TableCell>
        </TableRow>
      ))}
    </CrmTable>
  )
}

type Order<Column> = { sort: Column; dir: "asc" | "desc" }

/** A heading picked again turns round. `words` start at A, the rest at the most. */
function useOrder<Column extends string>(first: Column, words: readonly Column[]) {
  const [order, setOrder] = React.useState<Order<Column>>({ sort: first, dir: "desc" })
  const toggle = (sort: Column) =>
    setOrder(
      sort === order.sort
        ? { sort, dir: order.dir === "asc" ? "desc" : "asc" }
        : { sort, dir: words.includes(sort) ? "asc" : "desc" }
    )
  return [order, toggle] as const
}

/** Rows by one value. One with nothing under the heading goes last both ways. */
function inOrderOf<Row>(
  rows: readonly Row[],
  value: (row: Row) => number | string | null,
  dir: "asc" | "desc"
): Row[] {
  const way = dir === "asc" ? 1 : -1
  return [...rows].sort((left, right) => {
    const a = value(left)
    const b = value(right)
    if (a === null || b === null) return Number(a === null) - Number(b === null)
    if (a === b) return 0
    return way * (a < b ? -1 : 1)
  })
}
