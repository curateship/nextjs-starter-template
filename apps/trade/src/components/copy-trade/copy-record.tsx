import * as React from "react"
import { ArrowLeftIcon } from "lucide-react"

import type { CopyTradeSectionProps } from "@/components/copy-trade/copy-trade-dashboard"
import { CrmTable, Dot, MainCell } from "@/components/crm/crm-table"
import { DashboardCardHeader, dashboardCardHeadingClassName } from "@/components/shared/dashboard-card-header"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { TableCell, TableRow } from "@/components/ui/table"
import { getCopyTradeErrorMessage, loadTradesOfCopy } from "@/lib/api/trade/copy-trade"
import type { CopiedTrade, CopyListRow, SkippedTrade } from "@/lib/copy-trade/copies"
import { awayText, speedText } from "@/lib/copy-trade/sort-copies"
import { marketSymbolOf, traderName } from "@/lib/copy-trade/trader-names"
import { formatDateTime } from "@/lib/format/format-time"
import { useLoad } from "@/lib/hooks/use-load"
import { formatChange } from "@/lib/trade/format"
import { MADE_MONEY_DOT, moneyTone } from "@/lib/trade/money-tone"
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
} & Omit<CopyTradeSectionProps, "heading">) {
  const tab = search.tab === "skipped" ? "skipped" : "copied"
  const name = traderName(copy)
  // Read again when the list says something was copied, sold or skipped.
  const { data, error, retry } = useLoad(
    async () => ({ id: copy.id, detail: await loadTradesOfCopy(copy.id) }),
    getCopyTradeErrorMessage,
    { keys: [copy.id, copy.copied, copy.skipped, copy.madeUsd] }
  )
  const detail = data?.id === copy.id ? data.detail : null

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
          onClick={() => go({ ...search, full: undefined, tab: undefined }, { push: true })}
        >
          <ArrowLeftIcon className="size-4" />
        </Button>
        <h2 className={cn(dashboardCardHeadingClassName, "min-w-0 shrink truncate")}>{`Copy of ${name}`}</h2>
        <DashboardTabs
          className="flex-none"
          value={tab}
          onValueChange={(value) => go({ ...search, tab: value === "skipped" ? "skipped" : undefined })}
          tabs={[
            { value: "copied", label: `Copied ${copy.copied.toLocaleString("en-US")}` },
            { value: "skipped", label: `Skipped ${copy.skipped.toLocaleString("en-US")}` },
          ]}
        />
        <div className="ml-auto flex shrink-0 items-center gap-1">{headingEnd}</div>
      </DashboardCardHeader>
    ),
    middle: detail ? (
      tab === "copied" ? (
        <CopiedTrades trades={detail.trades} name={name} />
      ) : (
        <SkippedTrades skipped={detail.skipped} total={copy.skipped} />
      )
    ) : error ? (
      <ErrorRow message={error} onRetry={retry} />
    ) : (
      <LoadingRow label="Reading the copied trades" />
    ),
    right,
  })
}

/** As tall as the rows of the other tables. These open nothing, so nothing about them says they do. */
const PLAIN_ROW = "h-9 [&>td]:py-1"

type CopiedColumn = "coin" | "side" | "closed" | "yours" | "trader" | "later" | "away"

const COPIED: TableHeaderColumn<CopiedColumn>[] = [
  { key: "coin", label: "Coin", column: "main" },
  { key: "side", label: "Side", column: "meta", className: "hidden @2xl:table-cell" },
  { key: "closed", label: "Closed", column: "meta" },
  { key: "yours", label: "Yours", column: "meta" },
  { key: "trader", label: "The trader", column: "meta" },
  { key: "later", label: "Later by", column: "meta", className: "hidden @3xl:table-cell" },
  { key: "away", label: "Price away", column: "meta", className: "hidden @4xl:table-cell" },
]

const COPIED_VALUE: Record<CopiedColumn, (trade: CopiedTrade) => number | string | null> = {
  coin: (trade) => marketSymbolOf(trade.marketId),
  side: (trade) => trade.direction,
  // Still open counts as newer than any that closed.
  closed: (trade) => trade.closedAt ?? Infinity,
  yours: (trade) => trade.yours,
  trader: (trade) => trade.trader,
  later: (trade) => trade.laterMs,
  away: (trade) => trade.priceAway,
}

function CopiedTrades({ trades, name }: { trades: readonly CopiedTrade[]; name: string }) {
  const [order, toggle] = useOrder<CopiedColumn>("closed", ["coin", "side"])
  const rows = inOrderOf(trades, COPIED_VALUE[order.sort], order.dir)
  return (
    <CrmTable
      columns={COPIED}
      sort={order.sort}
      direction={order.dir}
      onSort={toggle}
      actions={false}
      empty={rows.length ? null : `Nothing copied yet. The next trade ${name} makes shows here.`}
    >
      {rows.map((trade) => {
        const coin = marketSymbolOf(trade.marketId)
        return (
          <TableRow key={trade.id} className={PLAIN_ROW}>
            <MainCell
              name={coin}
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
            <TableCell column="meta" className="hidden @2xl:table-cell">
              {trade.direction === "long" ? "Long" : "Short"}
            </TableCell>
            <TableCell column="meta">
              {trade.closedAt === null ? "Open" : formatDateTime(new Date(trade.closedAt))}
            </TableCell>
            <Percent value={trade.yours} />
            <Percent value={trade.trader} />
            <TableCell column="meta" className="hidden @3xl:table-cell">
              {speedText(trade.laterMs)}
            </TableCell>
            <TableCell column="meta" className="hidden @4xl:table-cell">
              {awayText(trade.priceAway)}
            </TableCell>
          </TableRow>
        )
      })}
    </CrmTable>
  )
}

function Percent({ value }: { value: number | null }) {
  return (
    <TableCell column="meta" className={cn(value !== null && moneyTone(value))}>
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
          <TableCell column="meta">{formatDateTime(new Date(one.at))}</TableCell>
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
