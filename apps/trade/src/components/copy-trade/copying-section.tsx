import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { SquareIcon } from "lucide-react"

import { StopAllCopies } from "@/components/copy-trade/stop-all-copies"
import type { CopyTradeSectionProps } from "@/components/copy-trade/copy-trade-dashboard"
import { CopyPanel } from "@/components/copy-trade/copy-panel"
import { CopyRecord } from "@/components/copy-trade/copy-record"
import { useKeptFresh } from "@/components/copy-trade/use-kept-fresh"
import { CrmListHeader } from "@/components/crm/crm-row"
import { CrmTable, CrmTableRow, Dot, MainCell } from "@/components/crm/crm-table"
import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { FilterPopover } from "@/components/shared/filter-popover"
import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableCell } from "@/components/ui/table"
import { loadMyCopies } from "@/lib/api/trade/copy-trade"
import type { CopyListRow } from "@/lib/copy-trade/copies"
import { COPY_STATUS_LABELS } from "@/lib/copy-trade/copy-status"
import { COPY_SHOW_LABELS, COPY_SHOWS, type CopyTradeSearch } from "@/lib/copy-trade/copy-trade-search"
import { hearingWords, type Hearing } from "@/lib/copy-trade/listen-state"
import {
  filterCopies,
  FIRST_COPY_ORDER,
  nextCopyOrder,
  sortCopies,
  speedText,
  type CopySort,
} from "@/lib/copy-trade/sort-copies"
import { traderName } from "@/lib/copy-trade/trader-names"
import { formatDate } from "@/lib/format/format-time"
import { formatChange } from "@/lib/trade/format"
import { MADE_MONEY_DOT, moneyTone } from "@/lib/trade/money-tone"
import type { CopyStatus } from "@/lib/trade/copy/copy-rules"
import { cn } from "@/lib/utils"

/**
 * How wide the middle has to be for a column to show. Status, Made and Copied
 * always do. Started drops out first.
 */
const COLUMNS: TableHeaderColumn<CopySort>[] = [
  { key: "name", label: "Trader", column: "main", className: "min-w-60" },
  { key: "status", label: "Status", column: "meta" },
  { key: "wallet", label: "Your wallet", column: "meta", className: "hidden @min-[64.5rem]:table-cell" },
  { key: "made", label: "Made", column: "meta" },
  { key: "trader", label: "The trader", column: "meta", className: "hidden @min-[47.5rem]:table-cell" },
  { key: "copied", label: "Copied", column: "meta" },
  { key: "skipped", label: "Skipped", column: "meta", className: "hidden @min-[55rem]:table-cell" },
  { key: "speed", label: "Speed", column: "meta", className: "hidden @min-[71rem]:table-cell" },
  { key: "started", label: "Started", column: "meta", className: "hidden @min-[79rem]:table-cell" },
]
const COLUMN_CLASS = new Map(COLUMNS.map((column) => [column.key, column.className]))

export const COPY_DOT: Record<CopyStatus, string> = {
  active: MADE_MONEY_DOT,
  paused: "bg-amber-500",
  stopped: "bg-muted-foreground",
}

/** "0x85ec…2052, practice": the wallet and the money in it, for one cell. */
const walletWords = (copy: CopyListRow) =>
  copy.money === "practice" ? `${copy.walletLabel}, practice` : copy.walletLabel

/** Every copy, running or stopped, and the one picked on the right. */
export function CopyingSection({
  copies: loaded,
  hearing: heard,
  search,
  heading,
  headingEnd,
  frame,
  go,
}: { copies: CopyListRow[]; hearing: Hearing } & CopyTradeSectionProps) {
  const router = useRouter()
  const refresh = React.useCallback(() => router.invalidate(), [router])
  const first = React.useMemo(() => ({ rows: loaded, hearing: heard }), [loaded, heard])
  const { rows: copies, hearing } = useKeptFresh(first, loadMyCopies)
  const [order, setOrder] = React.useState(FIRST_COPY_ORDER)
  const rows = sortCopies(filterCopies(copies, search.copies, search.q), order)
  const ids = rows.map((row) => row.id)
  const openId = search.open ?? ids[0]
  const open = copies.find((copy) => copy.id === openId)

  const change = (values: Partial<CopyTradeSearch>) => go({ ...search, ...values })
  const openTrader = (address: string) => go({ view: "traders", open: address, full: true }, { push: true })
  const right = {
    label: "Copy",
    content: <CopyPanel key={open?.id} copy={open} hearing={hearing} onChanged={refresh} onOpenTrader={openTrader} />,
  }

  if (search.full && open) {
    return <CopyRecord copy={open} search={search} headingEnd={headingEnd} frame={frame} go={go} right={right} />
  }

  const running = copies.filter((copy) => copy.status !== "stopped")
  const quiet = hearingWords(hearing)
  const clear = () => go({ view: "copying", open: search.open })

  return frame({
    ids,
    openId: open?.id,
    header: (
      <CrmListHeader
        tabs={
          <>
            {heading}
            {quiet && running.length ? (
              <span className="min-w-0 truncate text-xs text-amber-700 @max-4xl:hidden dark:text-amber-300">{quiet}</span>
            ) : null}
          </>
        }
        end={headingEnd}
        filter={
          <FilterPopover count={search.copies ? 1 : 0} onClear={() => change({ copies: undefined })} save={null}>
            <FilterRow id="copy-show" label="Show">
              <Select
                value={search.copies ?? "any"}
                onValueChange={(value) => change({ copies: COPY_SHOWS.find((show) => show === value) })}
              >
                <SelectTrigger id="copy-show" className="h-8 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">Every copy</SelectItem>
                  {COPY_SHOWS.map((show) => (
                    <SelectItem key={show} value={show}>
                      {COPY_SHOW_LABELS[show]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterRow>
          </FilterPopover>
        }
        primary={
          running.length ? (
            <StopAllCopies
              copies={running}
              onDone={refresh}
              trigger={
                <DashboardToolbarButton type="button" variant="destructive" aria-label="Stop all copies">
                  <SquareIcon className="size-4" />
                  <span className="@max-3xl:sr-only">Stop all</span>
                </DashboardToolbarButton>
              }
            />
          ) : null
        }
        menuLabel="More for copies"
        massSelect={null}
        search={{
          name: "copy-search",
          label: "Search copies",
          placeholder: "Trader or wallet",
          value: search.q ?? "",
          onChange: (text) => change({ q: text.trim() ? text : undefined }),
        }}
      />
    ),
    middle: (
      <CrmTable<CopySort>
        columns={COLUMNS}
        sort={order.sort}
        direction={order.dir}
        onSort={(sort) => setOrder(nextCopyOrder(order, sort))}
        empty={
          rows.length ? null : copies.length ? (
            <span className="grid justify-items-center gap-2">
              No copy fits.
              <Button type="button" variant="outline" size="sm" onClick={clear}>
                Clear filters
              </Button>
            </span>
          ) : (
            <span className="grid justify-items-center gap-2">
              You copy nobody yet. Open a trader and click Copy, or Try with practice money.
              <Button type="button" variant="outline" size="sm" onClick={() => go({ view: "traders" }, { push: true })}>
                Show traders
              </Button>
            </span>
          )
        }
      >
        {rows.map((copy) => {
          const name = traderName(copy)
          const filled = copy.copied > 0
          return (
            <CrmTableRow
              key={copy.id}
              open={copy.id === openId}
              label={`the copy of ${name}`}
              onOpen={() => go({ ...search, open: copy.id, full: true, tab: undefined }, { push: true })}
              cog={{
                label: `Show the copy of ${name} on the right`,
                onPress: () => go({ ...search, open: copy.id }, { onRight: true }),
              }}
            >
              <MainCell name={name} line={copy.why ?? undefined} lead={<Dot className={COPY_DOT[copy.status]} />} />
              <TableCell column="meta">{COPY_STATUS_LABELS[copy.status]}</TableCell>
              <TableCell column="meta" className={COLUMN_CLASS.get("wallet")}>
                {walletWords(copy)}
              </TableCell>
              <TableCell column="meta" className={cn(filled && moneyTone(copy.made))}>
                {filled ? formatChange(copy.made / 100) : "-"}
              </TableCell>
              <TableCell column="meta" className={cn(COLUMN_CLASS.get("trader"), filled && moneyTone(copy.trader))}>
                {filled ? formatChange(copy.trader / 100) : "-"}
              </TableCell>
              <TableCell column="meta">{copy.copied.toLocaleString("en-US")}</TableCell>
              <TableCell column="meta" className={COLUMN_CLASS.get("skipped")}>
                {copy.skipped.toLocaleString("en-US")}
              </TableCell>
              <TableCell column="meta" className={COLUMN_CLASS.get("speed")}>
                {speedText(copy.laterMs)}
              </TableCell>
              <TableCell column="meta" className={COLUMN_CLASS.get("started")}>
                {formatDate(new Date(copy.startedAt))}
              </TableCell>
            </CrmTableRow>
          )
        })}
      </CrmTable>
    ),
    right,
  })
}
