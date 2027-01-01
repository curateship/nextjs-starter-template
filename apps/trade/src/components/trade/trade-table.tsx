import * as React from "react"

import { TableColumnsMenu, useTableColumns } from "@/components/shared/table-columns"
import { useRowKeys } from "@/components/trade/use-row-keys"
import { LoadingRow } from "@/components/ui/loading-row"
import { ErrorRow } from "@/components/ui/error-row"
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area"
import {
  TableRow,
  TableSortButton,
  TableSurface,
  type TableSortDirection,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import {
  stickyPanelTableCellClassName,
  stickyPanelTableHeaderClassName,
} from "@/lib/layout/panel-section-bar"

function HeaderCell({
  children,
  sort,
  info,
  roomy,
  align = "left",
  className,
  columnKey,
}: {
  children: React.ReactNode
  /** Omitted on the actions column, which is the one thing never sorted. */
  sort?: { active: boolean; direction: TableSortDirection; onClick: () => void }
  /** A mark beside the label, kept outside the sort button. */
  info?: React.ReactNode
  roomy: boolean
  align?: "left" | "right"
  className?: string
  /** So the columns' ⋮ can say which ones have no room as the table stands. */
  columnKey?: string
}) {
  return (
    <th
      scope="col"
      data-column-key={columnKey}
      className={cn(
        roomy
          ? "h-10 px-5 text-sm font-medium whitespace-nowrap text-muted-foreground"
          : "h-10 px-2.5 text-sm font-medium whitespace-nowrap text-muted-foreground",
        align === "right" ? "text-right" : "text-left",
        // Pinned to the top of the scrolling box, so eleven columns of dollars
        // never end up under an empty strip. `z-10` because a focused row
        // paints an outline and would otherwise draw over the headings.
        "sticky top-0 z-10",
        stickyPanelTableCellClassName,
        className
      )}
    >
      <span className={cn("flex items-center gap-1", align === "right" && "justify-end")}>
        {sort ? (
          <TableSortButton
            active={sort.active}
            direction={sort.direction}
            onClick={sort.onClick}
            // The shared button stands 32px tall for a dashboard's roomy
            // header. This trading readout keeps the row as tall as its text.
            className="h-auto text-sm"
          >
            {children}
          </TableSortButton>
        ) : (
          children
        )}
        {info}
      </span>
    </th>
  )
}

export type ColumnSpec<Key extends string> = {
  key: Key
  label: string
  align?: "left" | "right"
  /** When the column drops as the table narrows, on its heading and its cells. */
  className?: string
}

/** What a table with a `name` tells its rows: which of their cells to draw, in order, and when each drops. */
const TradeCellsContext = React.createContext<{ shown: number[]; classes: (string | undefined)[] } | null>(null)
const CellClassContext = React.createContext<string | undefined>(undefined)

/** The class a cell drawn by `TradeCells` takes from its column. */
export function useCellClass(): string | undefined {
  return React.useContext(CellClassContext)
}

/** A row's cells, one for every column in the columns' own order, drawn as the table arranges them. */
export function TradeCells({ children }: { children: React.ReactNode }) {
  const arranged = React.useContext(TradeCellsContext)
  const cells = React.Children.toArray(children)
  if (!arranged) return <>{children}</>
  return arranged.shown.map((index) => (
    <CellClassContext.Provider key={index} value={arranged.classes[index]}>
      {cells[index]}
    </CellClassContext.Provider>
  ))
}

/**
 * One row of Positions, Open orders or the Journal. A click or Enter opens it,
 * or ticks it while Mass select is on. Enter on one of its buttons is that
 * button's own, so it never does the row's action.
 */
export function TradeRow({
  action,
  open = false,
  ticked = false,
  onRightClick,
  children,
}: {
  action?: () => void
  /** Shown in the right panel now. */
  open?: boolean
  ticked?: boolean
  onRightClick?: (x: number, y: number) => void
  children: React.ReactNode
}) {
  return (
    <TableRow
      data-list-row=""
      data-state={open ? "selected" : undefined}
      aria-current={open ? "true" : undefined}
      rowAction={action}
      tabIndex={-1}
      className={cn("border-t hover:bg-muted/40", ticked && "bg-muted/40")}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget || event.key !== "Enter" || !action) return
        event.preventDefault()
        action()
      }}
      onContextMenu={(event) => {
        if (!onRightClick) return
        const selected = window.getSelection()
        if (selected && !selected.isCollapsed) return
        event.preventDefault()
        onRightClick(event.clientX, event.clientY)
      }}
    >
      {children}
    </TableRow>
  )
}

/**
 * The row a table shows when it has no rows: still reading, the read failed
 * with nothing to fall back on, or there really is nothing here.
 *
 * All three sit inside the table's own frame, under the real header, so
 * nothing moves when the rows land or when the last one closes. The empty
 * words used to be a paragraph drawn instead of the table, which took the
 * heading row off screen at the exact moment a position closed.
 *
 * "Nothing here" and "I could not find out" stay different answers, and only
 * one is safe to act on. The empty wording is therefore reached only once a
 * read has really landed: still reading wins over both, and a failed read says
 * so rather than claiming the table is empty.
 */
function TableStateRow({
  span,
  loading,
  failed,
  loadingLabel,
  onRetry,
  empty,
  children,
  className,
}: {
  span: number
  loading: boolean
  failed: boolean
  loadingLabel: string
  onRetry: () => void
  empty: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <tr data-slot="table-row" className="border-t">
      <td colSpan={span}>
        {loading ? (
          <LoadingRow
            label={loadingLabel}
            className={cn("py-6 text-xs", className)}
          />
        ) : failed ? (
          <ErrorRow
            message={children}
            onRetry={onRetry}
            className={cn("py-6 text-xs", className)}
          />
        ) : (
          <div
            className={cn(
              "px-3 py-6 text-center text-xs text-muted-foreground",
              className
            )}
          >
            {empty}
          </div>
        )}
      </td>
    </tr>
  )
}

/** One frame for Positions, Open orders and the Journal. */
export function TradeTable<Row, Key extends string>({
  name,
  columns: allColumns,
  rows,
  loading,
  failed,
  loadingLabel,
  failedWords,
  emptyWords,
  onRetry,
  sort,
  direction,
  onSort,
  onSortReset,
  leadingHeader,
  trailingHeader,
  headerInfo,
  renderRow,
  footer,
  actions = true,
  roomy = false,
  stateClassName,
}: {
  /**
   * What its columns are saved under, for the whole site, which puts the ⋮
   * that hides and moves them after the headings. Never renamed. Its rows wrap
   * their cells in `TradeCells`.
   */
  name?: string
  columns: readonly ColumnSpec<Key>[]
  rows: readonly Row[]
  loading: boolean
  failed: boolean
  loadingLabel: string
  failedWords: React.ReactNode
  emptyWords: React.ReactNode
  onRetry: () => void
  sort: Key
  direction: TableSortDirection
  onSort: (key: Key) => void
  /** Back to the table's usual order, when the column it is sorted by is hidden. */
  onSortReset?: () => void
  leadingHeader?: React.ReactNode
  /** A widget table's own last heading, such as its columns' ⋮. Its rows end in an empty cell for it. */
  trailingHeader?: React.ReactNode
  headerInfo?: (key: Key) => React.ReactNode
  renderRow: (row: Row, index: number) => React.ReactNode
  footer?: React.ReactNode
  /** Positions have a final row-action column. Read-only widgets do not. */
  actions?: boolean
  /** Dashboard cards keep the shell table's roomier row and heading gutters. */
  roomy?: boolean
  stateClassName?: string
}) {
  const arranged = useTableColumns(name, allColumns)
  const columns = arranged.shown.map((index) => allColumns[index])
  const keys = useRowKeys(rows)
  const shownCells = arranged.shown.join()
  const cells = React.useMemo(
    () =>
      name === undefined
        ? null
        : { shown: shownCells.split(",").map(Number), classes: allColumns.map((column) => column.className) },
    [name, shownCells, allColumns]
  )
  return (
    <TradeCellsContext.Provider value={cells}>
    <table
      className={cn(
        "w-full border-collapse",
        roomy &&
          "text-sm [&_td:first-child]:pl-6 [&_td:last-child]:pr-6 [&_th:first-child]:pl-6 [&_th:last-child]:pr-6"
      )}
    >
      <thead data-slot="table-header">
        <tr data-slot="table-row">
          {leadingHeader === undefined ? null : (
            <HeaderCell roomy={roomy}>{leadingHeader}</HeaderCell>
          )}
          {columns.map(({ key, label, align, className }) => (
            <HeaderCell
              key={key}
              columnKey={key}
              className={className}
              sort={{
                active: sort === key,
                direction,
                onClick: () => onSort(key),
              }}
              info={headerInfo?.(key)}
              roomy={roomy}
              align={align}
            >
              <span className={align === "right" ? "block text-right" : undefined}>
                {label}
              </span>
            </HeaderCell>
          ))}
          {actions ? (
            <HeaderCell roomy={roomy} align={name ? "right" : "left"}>
              {name ? (
                <TableColumnsMenu
                  name={name}
                  columns={allColumns}
                  arranged={arranged}
                  onHide={(key) => {
                    if (key === sort) onSortReset?.()
                  }}
                />
              ) : (
                <span className="sr-only">Actions</span>
              )}
            </HeaderCell>
          ) : trailingHeader ? (
            <HeaderCell roomy={roomy} align="right">
              {trailingHeader}
            </HeaderCell>
          ) : null}
        </tr>
      </thead>
      {/* The heading owns the hairline above the rows. Removing the first
          row's top edge keeps that divider at one pixel; later rows retain
          their own borders so the list still has separators. */}
      <tbody {...keys} className="[&>tr:first-child]:border-t-0">
        {rows.length === 0 ? (
          <TableStateRow
            span={
              columns.length +
              (leadingHeader === undefined ? 0 : 1) +
              (actions || trailingHeader ? 1 : 0)
            }
            loading={loading}
            failed={failed}
            loadingLabel={loadingLabel}
            onRetry={onRetry}
            empty={emptyWords}
            className={stateClassName}
          >
            {failedWords}
          </TableStateRow>
        ) : (
          rows.map(renderRow)
        )}
      </tbody>
      {footer}
    </table>
    </TradeCellsContext.Provider>
  )
}

/** The shared card, title, scroller and table frame used by dashboard widgets. */
/**
 * A table panel drawn inside the Trade dashboard's widget card, whose white
 * tile is its frame: the table's own corners, card and ring go.
 */
export const BARE_TABLE = "rounded-none bg-transparent ring-0"

export function TradeTablePanel<Row, Key extends string>({
  className,
  header,
  afterTable,
  ...table
}: React.ComponentProps<typeof TradeTable<Row, Key>> & {
  className?: string
  header: React.ReactNode
  afterTable?: React.ReactNode
}) {
  return (
    <TableSurface className={cn("flex h-full min-h-0 flex-col", className)}>
      {header}
      <TradeTableContent {...table} />
      {afterTable}
    </TableSurface>
  )
}

/** The scrolling table body, for a panel whose tabs own the outer frame. */
export function TradeTableContent<Row, Key extends string>({
  className,
  viewportClassName,
  ...table
}: React.ComponentProps<typeof TradeTable<Row, Key>> & {
  className?: string
  /**
   * Classes for the scrolling box. A panel bounded by its own layout wants
   * nothing here; a card sitting in a page that scrolls passes its ceiling
   * (`max-h-*`) here rather than on the frame outside, because the viewport is
   * what overflows and a height on the frame only clips it.
   */
  viewportClassName?: string
}) {
  return (
    <ScrollArea
      className={cn("min-h-0 flex-1", className)}
      viewportClassName={cn("h-full min-h-24", viewportClassName)}
    >
      <div
        data-slot="table-container"
        className={cn(
          "relative w-full overflow-visible [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-10",
          stickyPanelTableHeaderClassName
        )}
      >
        <TradeTable {...table} actions={false} roomy />
      </div>
      <ScrollBar orientation="horizontal" />
    </ScrollArea>
  )
}
