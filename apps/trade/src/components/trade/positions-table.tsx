import { PositionSideBadge } from "@/components/trade/position-side-badge"
import * as React from "react"
import { OrderDistanceBadge } from "@/components/trade/order-distance-badge"
import { orderDistance } from "@/lib/trade/order-distance"
import {
  ArrowUpDownIcon,
  GaugeIcon,
  InfoIcon,
  Loader2Icon,
  PlayIcon,
  PlusIcon,
  SettingsIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react"

import { MarketIcon } from "@/components/trade/market-icon"
import { Tip } from "@/components/trade/tip"
import { TradeBadge, type TradeBadgeTone } from "@/components/trade/trade-badge"
import { NoneYet } from "@/components/copy-trade/empty-words"
import { TradeCells, TradeRow, TradeTable, useCellClass, type ColumnSpec } from "@/components/trade/trade-table"
import { useRememberedTableSort } from "@/components/trade/use-remembered-table-sort"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { DisabledReason } from "@/components/ui/disabled-reason"
import type { TableSortDirection } from "@/components/ui/table"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { formatDateTime, formatDuration } from "@/lib/format/format-time"
import { focusRing } from "@/lib/layout/focus-ring"
import {
  marketSymbol,
  parseMarketKey,
  type MarketRow,
} from "@/lib/protocols/contracts"
import { PnlAmount } from "@/components/trade/pnl-amount"
import { useHiddenPnlClass } from "@/lib/trade/hide-pnl"
import {
  formatFeeUsd,
  formatPrice,
  formatSignedUsd,
  formatSize,
  formatUsd,
} from "@/lib/trade/format"
import { useLiveMarks } from "@/lib/trade/live-market"
import { overrodeNote } from "@/lib/trade/trading-rules"
import {
  tradeEndingLabel,
  type LiveFill,
  type LiveTrade,
  type RemovableTradeHistory,
  type UnmatchedTradeHistory,
} from "@/lib/trade/live-trades"
import { liquidationAwayOf, marginOf } from "@/lib/trade/margin-health"
import { positionFees, type PositionFees } from "@/lib/trade/position-fees"
import { fillsSlippage } from "@/lib/trade/slippage"
import { ifStoppedChange } from "@/lib/trade/if-stopped"
import { targetsProfit } from "@/lib/trade/targets-profit"
import { positionStopPx } from "@/lib/trade/position-stop"
import {
  LOST_MONEY,
  MADE_MONEY,
  WARNING,
  moneyTone,
} from "@/lib/trade/money-tone"
import {
  positionProfit,
  positionValue,
  projectedProfit,
  type TradeOrder,
  type TradePosition,
} from "@/lib/trade/paper"
import type { SmartOrder } from "@/lib/trade/smart-plan"
import type { CopyNote } from "@/lib/trade/copy/copy-rules"
import { cn } from "@/lib/utils"
import { panelSectionBarClassName, stickyPanelSectionBarClassName } from "@/lib/layout/panel-section-bar"

/**
 * The three tables the bottom panel shows: what is held, what is waiting, and
 * how the trades that are finished actually went.
 *
 * Every column sorts, through the same `useTableSort` and `TableSortButton`
 * every other table in the app uses, so a column here behaves exactly like a
 * column anywhere else.
 *
 * Positions and the Journal take Mass select from a row's right-click
 * (Tyler, 10 Nov 2026): tick boxes show only while it is on, and the ticked
 * rows gather in one button in the header: Close (n), Cancel (n) or
 * Delete (n).
 *
 * Prices are read once for the whole table rather than per row, so the column
 * you sorted by and the figure printed in the row are always the same number.
 */

/** Marks a testnet exchange row. Mainnet rows do not need a "Real" chip. */
function TestnetBadge({ marketKey }: { marketKey: string }) {
  if (parseMarketKey(marketKey)?.network !== "testnet") return null
  return <TradeBadge tone="testnet">Testnet</TradeBadge>
}

/** Marks a row from a practice wallet, so pretend money never reads as real. */
function PracticeBadge() {
  return <TradeBadge>Practice</TradeBadge>
}

/**
 * The one info mark, used where a figure needs a sentence a cell has no room
 * for. Same shape as the wallet card's, so the two read as one thing.
 */
function InfoMark({
  label,
  children,
}: {
  /** What the mark itself is called, for a screen reader and the keyboard. */
  label: string
  children: React.ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className={cn("text-muted-foreground transition-colors hover:text-foreground", focusRing)}
        >
          <InfoIcon className="size-3" />
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-72">{children}</TooltipContent>
    </Tooltip>
  )
}

type PositionColumn =
  | "market"
  | "type"
  | "value"
  | "margin"
  | "liquidation"
  | "projected"
  | "ifStopped"
  | "fees"
  | "slippage"
  | "unrealized"

/** Every column Positions sorts by, for the sort this browser remembers. */
const POSITION_SORTS: readonly PositionColumn[] = [
  "market",
  "type",
  "value",
  "margin",
  "liquidation",
  "projected",
  "ifStopped",
  "fees",
  "slippage",
  "unrealized",
]

/**
 * `className` is the table's width from which a column shows, measured in
 * Chromium on 1 Jan 2027 with long names and large amounts: the columns that
 * always show, added up, then each next one in the order they come back. So
 * nothing is ever cut at the panel's edge.
 */
const POSITION_COLUMNS: ColumnSpec<PositionColumn>[] = [
  { key: "market", label: "Market" },
  { key: "type", label: "Type", className: "hidden @[720px]:table-cell" },
  { key: "value", label: "Value" },
  { key: "margin", label: "Margin", className: "hidden @[1175px]:table-cell" },
  { key: "liquidation", label: "Liquidation", className: "hidden @[1085px]:table-cell" },
  { key: "projected", label: "At target / stop", className: "hidden @[970px]:table-cell" },
  { key: "ifStopped", label: "If stopped", className: "hidden @[830px]:table-cell" },
  { key: "fees", label: "Fees", className: "hidden @[1265px]:table-cell" },
  { key: "slippage", label: "Slippage", className: "hidden @[1380px]:table-cell" },
  { key: "unrealized", label: "Making / losing" },
]

type OrderColumn =
  "market" | "wallet" | "side" | "price" | "distance" | "size" | "value" | "leverage"

/** Every column Open orders sorts by, for the sort this browser remembers. */
const ORDER_SORTS: readonly OrderColumn[] = [
  "market",
  "wallet",
  "side",
  "price",
  "distance",
  "size",
  "value",
  "leverage",
]

const ORDER_COLUMNS: ColumnSpec<OrderColumn>[] = [
  { key: "market", label: "Market" },
  { key: "wallet", label: "Wallet", className: "hidden @[695px]:table-cell" },
  { key: "side", label: "Side" },
  { key: "price", label: "Price" },
  { key: "distance", label: "Distance" },
  { key: "size", label: "Size", className: "hidden @[765px]:table-cell" },
  { key: "value", label: "Value", className: "hidden @[610px]:table-cell" },
  { key: "leverage", label: "Leverage", className: "hidden @[870px]:table-cell" },
]

type TradeColumn =
  | "market"
  | "wallet"
  | "side"
  | "opened"
  | "held"
  | "value"
  | "pnl"
  | "slippage"
  | "ending"
  /**
   * When the trade ended. No column of its own: it is the order the Journal
   * starts in, so a grid closed just now is the top row even though it opened
   * days ago. Its start is still the Opened column. Tyler's rule, 24 Sep 2026.
   */
  | "ended"

/** Every order the Journal can be in, for the sort this browser remembers. */
const TRADE_SORTS: readonly TradeColumn[] = [
  "market",
  "wallet",
  "side",
  "opened",
  "held",
  "value",
  "pnl",
  "slippage",
  "ending",
  "ended",
]

const TRADE_COLUMNS: ColumnSpec<TradeColumn>[] = [
  { key: "market", label: "Market" },
  { key: "wallet", label: "Wallet", className: "hidden @[880px]:table-cell" },
  { key: "side", label: "Side" },
  { key: "opened", label: "Opened", className: "hidden @[795px]:table-cell" },
  { key: "held", label: "Ran for", className: "hidden @[970px]:table-cell" },
  // The dollars it went in with (Tyler, 15 Nov 2026: "value means the usd
  // amount it entered with"), in place of In at, Out at and Size.
  { key: "value", label: "Value" },
  { key: "pnl", label: "Made / lost" },
  { key: "slippage", label: "Slippage", className: "hidden @[1085px]:table-cell" },
  { key: "ending", label: "How it ended" },
]

/**
 * A copy of another trader that did not happen, in the copier's Journal: the
 * coin, the wallet, when, and the reason in plain words. Not a trade, so the
 * figures are blank and it cannot be ticked; the bin takes the row away.
 */
function CopyNoteRow({
  note,
  market,
  wallet,
  busy,
  selectShown,
  onSelectMarket,
  onRemove,
}: {
  note: CopyNote
  market: MarketRow | null
  wallet: string
  busy: boolean
  /** Keeps the tick column's place while Mass select is on. */
  selectShown: boolean
  onSelectMarket?: (marketKey: string) => void
  onRemove?: (note: CopyNote) => void
}) {
  return (
    <TradeRow>
      {selectShown ? <td data-column="select" className="w-8 px-2.5 py-2" /> : null}
      <TradeCells>
      <MarketCell
        marketKey={note.marketKey}
        market={market}
        onSelect={onSelectMarket ? () => onSelectMarket(note.marketKey) : undefined}
      />
      <WalletCell wallet={wallet} />
      <Cell><NoneYet /></Cell>
      <Cell className="text-muted-foreground">
        {formatDateTime(new Date(note.at))}
      </Cell>
      <Cell><NoneYet /></Cell>
      <Cell><NoneYet /></Cell>
      <Cell><NoneYet /></Cell>
      <Cell><NoneYet /></Cell>
      <Cell>
        <TradeBadge tone="alarm">
          {note.traderAddress
            ? `Copy of ${note.traderHandle} skipped`
            : note.traderHandle
              ? `Copy of @${note.traderHandle} skipped`
              : "Copy skipped"}
        </TradeBadge>
        <span className="mt-1 block max-w-96 text-xs whitespace-normal text-muted-foreground">
          {note.note}
        </span>
      </Cell>
      </TradeCells>
      <td data-column="actions" className="px-2.5 py-2 text-left whitespace-nowrap">
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          disabled={busy}
          aria-label={`Delete the skipped ${marketSymbol(note.marketKey)} copy from the Journal`}
          onClick={() => onRemove?.(note)}
        >
          <Trash2Icon className="size-4" />
        </Button>
      </td>
    </TradeRow>
  )
}

/** Orders one list of rows by one of its columns, smallest or largest first. */
function sortRows<Row>(
  rows: readonly Row[],
  direction: TableSortDirection,
  valueOf: (row: Row) => number | string
): Row[] {
  const sign = direction === "asc" ? 1 : -1
  return [...rows].sort((a, b) => {
    const left = valueOf(a)
    const right = valueOf(b)
    if (typeof left === "string" || typeof right === "string") {
      return sign * String(left).localeCompare(String(right))
    }
    return sign * (left - right)
  })
}

function Cell({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <td
      className={cn(
        "px-2.5 py-2 text-left text-xs whitespace-nowrap tabular-nums",
        className,
        useCellClass()
      )}
    >
      {children}
    </td>
  )
}

/** An unavailable row makes a complete money total unavailable too. */
function sumMoney(values: readonly (number | null)[]): number | null {
  if (values.some((value) => value === null || !Number.isFinite(value))) return null
  return values.reduce<number>((total, value) => total + (value ?? 0), 0)
}

/**
 * Slippage in a row: the dollars between the price each order was first
 * placed at and the price it filled at, signed like Made / lost
 * (`lib/trade/slippage.ts`). None when any fill's aim is unknown.
 */
function SlippageCell({ value }: { value: number | null }) {
  return (
    <Cell>
      {value === null ? (
        <NoneYet />
      ) : (
        <PnlAmount className={moneyTone(value)}>{formatSignedUsd(value)}</PnlAmount>
      )}
    </Cell>
  )
}

/** The Slippage heading's note, the same in both tables. */
function SlippageInfo() {
  return (
    <InfoMark label="What slippage measures">
      The difference between the price each order was first placed at and the
      price it filled at, in dollars. Negative means the fill cost more than
      aimed for. A chased order is measured from its first price. None means
      a fill came from before this was recorded on 10 Nov 2026, or from an
      order this app did not place, such as a Close.
    </InfoMark>
  )
}

/** Targets and stops are optional. Add the projections that exist. */
function sumProjections(values: readonly (number | null)[]): number | null {
  const available = values.filter((value): value is number => value !== null && Number.isFinite(value))
  return available.length ? sumMoney(available) : null
}

function TotalsFooter<Key extends string>({
  columns, totals, signed = [], practiceIncluded, customCells = {}, lead = false,
}: {
  /** A tick column comes first, so the totals keep under their own columns. */
  lead?: boolean
  columns: readonly ColumnSpec<Key>[]
  totals: Partial<Record<Key, number | null>>
  customCells?: Partial<Record<Key, React.ReactNode>>
  signed?: readonly Key[]
  practiceIncluded: boolean
}) {
  const hiddenPnl = useHiddenPnlClass()
  return (
    <tfoot className="sticky bottom-0 z-10">
      <tr className={stickyPanelSectionBarClassName}>
        {lead ? <td aria-hidden /> : null}
        <TradeCells>
        {columns.map(({ key }, index) => {
          if (index === 0) return (
            <th key={key} scope="row" className="px-2.5 py-2 text-left text-xs font-medium whitespace-nowrap text-muted-foreground">
              Total{practiceIncluded ? " · practice included" : ""}
            </th>
          )
          const value = totals[key]
          return (
            <Cell key={key} className={cn("font-medium", value != null && signed.includes(key) ? moneyTone(value) : undefined, value != null && signed.includes(key) ? hiddenPnl : undefined)}>
              {customCells[key] ?? (value === undefined ? null : value === null ? (
                <Tip tip="A complete total is unavailable because a row has no value.">-</Tip>
              ) : signed.includes(key) ? formatSignedUsd(value) : formatUsd(value))}
            </Cell>
          )
        })}
        </TradeCells>
        <td aria-hidden />
      </tr>
    </tfoot>
  )
}

function TotalMoney({ value, fee = false }: { value: number | null; fee?: boolean }) {
  return value === null ? (
    <Tip tip="A complete total is unavailable because a row is missing data or has incomplete fees.">-</Tip>
  ) : (
    <PnlAmount className={fee ? "text-muted-foreground" : moneyTone(value)}>
      {fee ? formatFeeUsd(value) : formatSignedUsd(value)}
    </PnlAmount>
  )
}

function includesPractice(rows: readonly { walletId: string }[], realWallets: ReadonlySet<string>): boolean {
  return rows.some((row) => realWallets.has(row.walletId)) &&
    rows.some((row) => !realWallets.has(row.walletId))
}

/**
 * The market cell every table starts with: art, symbol, and what it is.
 *
 * The name is the way back to the chart, rather than a button in the actions
 * column — the row is about that market, so its name is the obvious thing to
 * press, and it saves inventing an icon for "show me this one".
 */
function MarketCell({
  marketKey,
  market,
  badge,
  onSelect,
}: {
  marketKey: string
  market: MarketRow | null
  badge?: React.ReactNode
  onSelect?: () => void
}) {
  // The row's own ticker where the list has the row: a Solana key carries
  // the mint address, and only the market knows it is called JUP.
  const symbol = market?.symbol ?? marketSymbol(marketKey)
  return (
    <td className={cn("px-2.5 py-2 text-left whitespace-nowrap", useCellClass())}>
      <span className="flex items-center gap-2">
        <MarketIcon symbol={symbol} iconUrl={market?.iconUrl ?? null} />
        {onSelect ? (
          <button
            type="button"
            onClick={onSelect}
          className={cn("rounded-sm text-xs font-medium hover:underline", focusRing)}
          >
            {symbol}
          </button>
        ) : (
          <span className="text-xs font-medium">{symbol}</span>
        )}
        {badge}
      </span>
    </td>
  )
}

/** Which wallet the row belongs to. */
function WalletCell({ wallet }: { wallet: string }) {
  return (
    <td className={cn("px-2.5 py-2 text-left text-xs whitespace-nowrap text-muted-foreground", useCellClass())}>
      <span className="block max-w-32 wrap-break-word whitespace-normal">
        {wallet}
      </span>
    </td>
  )
}

/** A visible warning with the same sentence available on hover and focus. */
function MissingStopBadge({
  marketKey,
  kind = "position",
}: {
  marketKey: string
  kind?: "position" | "watched"
}) {
  const symbol = marketSymbol(marketKey)
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={`${symbol} has no ${kind} stop`}
          className={cn("rounded-md", focusRing)}
          onClick={(event) => event.stopPropagation()}
        >
          <TradeBadge tone="lost">No {kind} stop</TradeBadge>
        </button>
      </TooltipTrigger>
      <TooltipContent>
        {kind === "position"
          ? "This position has no stop."
          : "This watched order has no stop set for when it fills."}
      </TooltipContent>
    </Tooltip>
  )
}

/**
 * One position's row. Its price arrives as a prop rather than being watched
 * here, so the column the table was sorted by and the figure printed in the
 * row are always worked out from the same number.
 */
function PositionRow({
  position,
  market,
  mark,
  fees,
  busy,
  stopPx,
  adding,
  open,
  smartKind,
  tick,
  onOpen,
  onRightClick,
  onSelectMarket,
  onAdd,
  onMargin,
  onEdit,
  onFlip,
  onClose,
}: {
  position: TradePosition
  market: MarketRow | null
  /** Today's price, read once for the whole table so the sort agrees with it. */
  mark: number
  /** What it has cost in fees, or null on a real one with nothing swept. */
  fees: PositionFees | null
  busy: boolean
  adding: boolean
  /** Shown in the right panel now. */
  open: boolean
  /** The grid or DCA ladder you placed that is running this coin, if one is. */
  smartKind: "grid" | "dca" | null
  /** Mass select is on: the row's tick box, and a press ticks the row. */
  tick: { ticked: boolean; onToggle: () => void } | null
  onOpen: () => void
  onRightClick?: (x: number, y: number) => void
  /**
   * Where the stop sits, from the position or its running grid, or null when
   * there is none. Undefined until a settled read has actually looked.
   */
  stopPx: number | null | undefined
  onSelectMarket: (marketKey: string) => void
  onAdd: (position: TradePosition) => void
  /** Null on an exchange that allows neither change — the button is hidden. */
  onMargin: ((position: TradePosition, button: Element) => void) | null
  onEdit: (position: TradePosition, button: Element) => void
  onFlip: (position: TradePosition) => void
  onClose: (position: TradePosition, button: Element) => void
}) {
  const margin = marginOf(position)
  const profit = positionProfit(position, mark)
  // Against the margin actually put up, not the whole value: that is what was
  // risked, so it is what the percentage is worth measuring against.
  const profitShare = margin > 0 ? (profit / margin) * 100 : 0
  const away = liquidationAwayOf(position, mark)
  // Only a settled read that found nothing is a missing stop; a read still on
  // its way is not an answer either way. An owned coin cannot carry a stop
  // until its venue takes orders, so it is not warned about one.
  const missingStop = stopPx === null && !position.owned
  // The two blanks an owned coin may carry: no price from the feed, and no
  // record of what it cost. Each says None rather than a zero.
  const unpriced = position.owned?.priced === false
  const entryUnknown = position.owned?.entryKnown === false
  const ifStopped =
    stopPx === null || stopPx === undefined
      ? null
      : ifStoppedChange({ szi: position.szi, mark, stopPx })

  return (
    <TradeRow
      // The whole row charts its market and opens the position in the right
      // panel (Tyler, 10 Nov 2026: "Clicking on the trade open the right panel
      // to show more details"). With Mass select on, a click ticks it instead.
      // The buttons at the end keep their own clicks; see `column="actions"`.
      action={
        tick
          ? tick.onToggle
          : () => {
              onSelectMarket(position.marketKey)
              onOpen()
            }
      }
      open={open}
      ticked={tick?.ticked}
      onRightClick={onRightClick}
    >
      {tick ? (
        <td data-column="select" className="w-8 px-2.5 py-2">
          <Checkbox
            checked={tick.ticked}
            onCheckedChange={tick.onToggle}
            aria-label={`Select the ${marketSymbol(position.marketKey)} position`}
          />
        </td>
      ) : null}
      <TradeCells>
      <MarketCell
        marketKey={position.marketKey}
        market={market}
        badge={
          <>
            {position.live ? (
              <TestnetBadge marketKey={position.marketKey} />
            ) : null}
            {/* The same coin is in the Grid or DCA block too: one holding,
                said so on both. */}
            {smartKind ? (
              <TradeBadge>{smartKind === "grid" ? "Grid" : "DCA"}</TradeBadge>
            ) : null}
            {missingStop ? (
              <MissingStopBadge marketKey={position.marketKey} />
            ) : null}
          </>
        }
        onSelect={tick ? tick.onToggle : () => onSelectMarket(position.marketKey)}
      />
      <Cell>
        <PositionSideBadge position={position} />
      </Cell>
      <Cell>
        {unpriced ? (
          <span className="text-muted-foreground">Unpriced</span>
        ) : (
          formatUsd(positionValue(position, mark))
        )}
      </Cell>
      <Cell>
        {position.owned ? (
          <NoneYet />
        ) : (
          formatUsd(margin)
        )}
      </Cell>
      <Cell>
        {away === null ? (
          <NoneYet />
        ) : (
          <span
            className={cn(
              away <= 0.1
                ? LOST_MONEY
                : away <= 0.25
                  ? WARNING
                  : "text-muted-foreground"
            )}
          >
            {Math.round(away * 100)}% away
          </span>
        )}
      </Cell>
      <Cell>
        <span className="flex items-center gap-1">
          {/* The target is always the good end and the stop the bad one, so
              these two say which colour they mean rather than asking a helper
              with a made-up figure. */}
          <PnlAmount className={targetsProfit(position) === null ? "text-muted-foreground" : MADE_MONEY}>
            {targetsProfit(position) === null
              ? "None"
              : `${position.targets.length > 1 ? `${position.targets.length} · ` : ""}${formatSignedUsd(targetsProfit(position) ?? 0)}`}
          </PnlAmount>
          <span className="text-muted-foreground">/</span>
          <PnlAmount className={position.slPx === null ? "text-muted-foreground" : LOST_MONEY}>
            {position.slPx === null
              ? "None"
              : formatSignedUsd(projectedProfit(position, position.slPx))}
          </PnlAmount>
        </span>
      </Cell>
      <Cell>
        {/* From today's price, not the entry: what firing the stop now would
            do to the money. A stop already on the good side of the price
            banks a gain, and says so in the same column. */}
        {ifStopped === null ? (
          <NoneYet />
        ) : (
          <PnlAmount className={cn("font-medium", moneyTone(ifStopped))}>
            {formatSignedUsd(ifStopped)}
          </PnlAmount>
        )}
      </Cell>
      <Cell className="text-muted-foreground">
        {/* The practice engine charges its own fees and knows the total
            exactly. A real position's total is added up here from the fills
            the exchange reported, and None still means nobody has answered:
            no fill swept is not the same as no fee charged. */}
        {!position.live ? (
          formatFeeUsd(position.feesPaid)
        ) : fees === null ? (
          <NoneYet />
        ) : (
          <span className="inline-flex items-center gap-1">
            {formatFeeUsd(fees.paid)}
            {fees.whole ? null : (
              <InfoMark
                label={`Why the ${marketSymbol(position.marketKey)} fee total is short`}
              >
                Only part of this position&rsquo;s fees. The fills on hand go
                back to {formatDateTime(new Date(fees.countedFrom))}, which is
                after this position opened, so the real total is bigger.
              </InfoMark>
            )}
          </span>
        )}
      </Cell>
      <SlippageCell value={fees?.slippage ?? null} />
      <Cell>
        {entryUnknown || unpriced ? (
          // No entry price to measure from, or no price to measure to.
          <NoneYet />
        ) : (
          <>
            <PnlAmount className={cn("font-medium", moneyTone(profit))}>
              {formatSignedUsd(profit)}
            </PnlAmount>{" "}
            {/* The dollars are the answer; the percentage only says whether
                they were a lot for the money that was in — the same pairing
                the Journal uses two tables down. */}
            <span className="text-xs text-muted-foreground">
              {profitShare >= 0 ? "+" : ""}
              {profitShare.toFixed(2)}%
            </span>
          </>
        )}
      </Cell>
      </TradeCells>
      <td
        data-column="actions"
        className="px-2.5 py-2 text-left whitespace-nowrap"
      >
        {/* An owned coin is bought and sold outright: it can be added to and
            sold, and nothing else here applies to it. There is no short to
            turn it into, no leverage or margin behind it, and no stop or
            target the chain could hold, so those buttons are not offered
            rather than offered and refused. */}
        <DisabledReason
          disabled={busy}
          reason="Waiting on the exchange."
          className="flex items-center"
        >
        <span className="flex items-center gap-0.5">
          {position.owned ? null : (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  disabled={busy}
                  aria-label={`Flip the ${marketSymbol(position.marketKey)} position to ${position.szi > 0 ? "short" : "long"}`}
                  onClick={() => onFlip(position)}
                >
                  <ArrowUpDownIcon className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Flip trade</TooltipContent>
            </Tooltip>
          )}
          {/* Buying more of what this row holds. It charts the coin, switches
              to the row's wallet and opens the order window at today's price —
              the five steps that used to stand between a dip and $250 more, and
              the wallet step is where the mistake went to another wallet. */}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                disabled={busy || adding}
                aria-label={`Add to the ${marketSymbol(position.marketKey)} position`}
                onClick={() => onAdd(position)}
              >
                {adding ? (
                  <Loader2Icon className="size-4 animate-spin" />
                ) : (
                  <PlusIcon className="size-4" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent>Add to position</TooltipContent>
          </Tooltip>
          {adding ? (
            <span role="status" className="text-xs text-muted-foreground">
              Adding...
            </span>
          ) : null}
          {/* Leverage and the cash behind the position. Only where the
              exchange really allows one of the two, so a button is never
              offered and then refused. */}
          {onMargin && !position.owned ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  disabled={busy}
                  aria-label={`Change the ${marketSymbol(position.marketKey)} leverage and margin`}
                  onClick={(event) => onMargin(position, event.currentTarget)}
                >
                  <GaugeIcon className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Leverage and margin</TooltipContent>
            </Tooltip>
          ) : null}
          {position.owned ? null : (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Change the ${marketSymbol(position.marketKey)} stop and exit`}
                  disabled={busy}
                  onClick={(event) => onEdit(position, event.currentTarget)}
                >
                  <SettingsIcon className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Stop and exit</TooltipContent>
            </Tooltip>
          )}
          {/* An X, not a bin. Closing ends the trade, it does not delete a
              record. */}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                disabled={busy}
                aria-label={
                  position.owned
                    ? `Sell all the ${marketSymbol(position.marketKey)} this wallet holds`
                    : `Close the ${marketSymbol(position.marketKey)} position`
                }
                onClick={(event) => onClose(position, event.currentTarget)}
              >
                <XIcon className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {position.owned ? "Sell all" : "Close trade"}
            </TooltipContent>
          </Tooltip>
        </span>
        </DisabledReason>
      </td>
    </TradeRow>
  )
}

/** Mass select as a table sees it. */
type RowTicks = {
  ticked: ReadonlySet<string>
  toggle: (id: string) => void
  toggleVisible: (ids: string[]) => void
  state: (ids: string[]) => boolean | "indeterminate"
}

export function PositionsTable({
  positions,
  pendingAdditions = [],
  markets,
  fills,
  smartOrders,
  realWallets,
  busy,
  settled,
  failed,
  onRetry,
  onSelectMarket,
  onAdd,
  onMargin,
  onEdit,
  onFlip,
  onClose,
  openId = null,
  onOpen,
  onRows,
  onRightClick,
  ticks = null,
}: {
  /** The position shown in the right panel now. */
  openId?: string | null
  onOpen?: (position: TradePosition) => void
  /** The rows' ids in the order drawn, for opening the first on arrival. */
  onRows?: (ids: string[]) => void
  onRightClick?: (position: TradePosition, x: number, y: number) => void
  /** Mass select, while it is on. */
  ticks?: RowTicks | null
  pendingAdditions?: readonly { walletId: string; marketKey: string }[]
  positions: readonly TradePosition[]
  markets: ReadonlyMap<string, MarketRow>
  /**
   * Every execution on hand, which is what a real position's fee total is
   * added up from — see `positionFees`.
   */
  fills: readonly LiveFill[]
  /** The same settled plans the poll carries, for grid-owned stops. */
  smartOrders: readonly SmartOrder[]
  realWallets: ReadonlySet<string>
  busy: boolean
  /**
   * Both halves of the read have landed — see `settled` on `Trading`.
   *
   * Not `loading`: that turns false when EITHER half lands, and this table
   * draws practice rows and real ones together. Half an answer in hand is not
   * an answer, and "nothing here" is a claim about money.
   */
  settled: boolean
  /** The first read failed and there is nothing to fall back on. */
  failed: boolean
  onRetry: () => void
  onSelectMarket: (marketKey: string) => void
  /** Buy more of this one: charts it, switches wallet, opens the order window. */
  onAdd: (position: TradePosition) => void
  /**
   * Change its leverage or the cash behind it. Null where the exchange allows
   * neither, and while the list of what it allows is still on its way — a
   * button that appeared a moment later would be worse than one that waited.
   */
  onMargin: ((position: TradePosition, button: Element) => void) | null
  onEdit: (position: TradePosition, button: Element) => void
  onFlip: (position: TradePosition) => void
  /** Sells the whole thing, at whatever the market costs right now. */
  onClose: (position: TradePosition, button: Element) => void
  /** Sells a piece of it, with a limit that follows the price. */
}) {
  // Money columns start biggest-first, which is the order anybody scanning a
  // list of positions actually wants. If stopped starts with the biggest loss
  // first, because that column exists to find the trade that hurts most.
  const { sort, direction, toggleSort, resetSort } = useRememberedTableSort<PositionColumn>(
    "positions",
    POSITION_SORTS,
    "unrealized",
    "desc",
    (column) =>
      column === "market" || column === "type" || column === "ifStopped"
        ? "asc"
        : "desc"
  )

  const marks = useLiveMarks(positions.map((one) => one.marketKey))
  const markOf = React.useCallback(
    (position: TradePosition) =>
      marks.get(position.marketKey) ??
      markets.get(position.marketKey)?.price ??
      position.entryPx,
    [marks, markets]
  )

  // Worked out once per position rather than per row render, because each one
  // walks that coin's fills and this panel redraws on every price tick.
  const feesById = React.useMemo(() => {
    const byId = new Map<string, PositionFees | null>()
    for (const one of positions) byId.set(one.id, positionFees(fills, one))
    return byId
  }, [positions, fills])
  const feesOf = React.useCallback(
    (position: TradePosition) => feesById.get(position.id) ?? null,
    [feesById]
  )

  // Undefined until both halves of the read are in: "no stop" is a claim
  // about money, and half a read cannot make it.
  const stopPxById = React.useMemo(() => {
    const byId = new Map<string, number | null>()
    if (!settled || failed) return byId
    for (const one of positions) {
      byId.set(one.id, positionStopPx(one, smartOrders))
    }
    return byId
  }, [positions, smartOrders, settled, failed])
  const stopPxOf = React.useCallback(
    (position: TradePosition) => stopPxById.get(position.id),
    [stopPxById]
  )

  const rows = React.useMemo(
    () =>
      sortRows(positions, direction, (position) => {
        const mark = markOf(position)
        switch (sort) {
          case "market":
            return marketSymbol(position.marketKey)
          case "type":
            return position.szi > 0 ? "Long" : "Short"
          case "value":
            return positionValue(position, mark)
          case "margin":
            return marginOf(position)
          case "liquidation":
            return liquidationAwayOf(position, mark) ?? Number.POSITIVE_INFINITY
          case "projected":
            return targetsProfit(position) ?? Number.NEGATIVE_INFINITY
          case "ifStopped": {
            // Biggest loss first means smallest number first, so a row with
            // no stop sorts to the end the way a missing liquidation does.
            const stopPx = stopPxOf(position)
            return stopPx === null || stopPx === undefined
              ? Number.POSITIVE_INFINITY
              : ifStoppedChange({ szi: position.szi, mark, stopPx })
          }
          case "fees":
            // The figure the row prints, so the order and the number agree. A
            // real position with nothing swept has no figure at all and sorts
            // to the end, the way a missing liquidation price already does.
            return position.live
              ? (feesOf(position)?.paid ?? Number.POSITIVE_INFINITY)
              : position.feesPaid
          case "slippage":
            // A row with no answer sorts to the end, as a missing stop does.
            return feesOf(position)?.slippage ?? Number.NEGATIVE_INFINITY
          default:
            return positionProfit(position, mark)
        }
      }),
    [positions, direction, sort, markOf, feesOf, stopPxOf]
  )

  const rowIds = rows.map((position) => position.id).join(" ")
  React.useEffect(() => {
    onRows?.(rowIds ? rowIds.split(" ") : [])
  }, [rowIds, onRows])

  // The grid or DCA ladder you placed on each coin, for the row's badge.
  const smartKindOf = React.useMemo(() => {
    const byCoin = new Map<string, "grid" | "dca">()
    for (const order of smartOrders) {
      if (order.status !== "active" || order.flowRunId !== null) continue
      if (order.kind === "grid" || order.kind === "dca") {
        byCoin.set(`${order.walletId}:${order.marketKey}`, order.kind)
      }
    }
    return (position: TradePosition) =>
      byCoin.get(`${position.walletId}:${position.marketKey}`) ?? null
  }, [smartOrders])

  return (
    <>
      <TradeTable
        name="trade-positions"
        columns={POSITION_COLUMNS}
        onSortReset={resetSort}
        rows={rows}
        leadingHeader={
          ticks ? (
            <Checkbox
              checked={ticks.state(rows.map((position) => position.id))}
              onCheckedChange={() => ticks.toggleVisible(rows.map((position) => position.id))}
              aria-label="Select every position"
            />
          ) : undefined
        }
        footer={settled && !failed && rows.length > 0 ? (
          <TotalsFooter columns={POSITION_COLUMNS}
            lead={Boolean(ticks)}
            practiceIncluded={includesPractice(rows, realWallets)}
            signed={["unrealized", "ifStopped", "slippage"]}
            customCells={{
              projected: <span className="flex items-center gap-1">
                <TotalMoney value={sumProjections(rows.map((position) => position.owned?.entryKnown === false ? null : targetsProfit(position)))} />
                <span className="text-muted-foreground">/</span>
                <TotalMoney value={sumProjections(rows.map((position) => position.slPx === null || position.owned?.entryKnown === false ? null : projectedProfit(position, position.slPx)))} />
                <InfoMark label="How the projected total is added up">
                  Sum of available target and stop projections. Positions without a projection are excluded.
                </InfoMark>
              </span>,
              fees: <TotalMoney fee value={sumMoney(rows.map((position) => {
                if (!position.live) return position.feesPaid
                const fees = feesOf(position)
                return fees?.whole ? fees.paid : null
              }))} />,
            }}
            totals={{
              value: sumMoney(rows.map((position) => position.owned?.priced === false ? null : positionValue(position, markOf(position)))),
              margin: rows.every((position) => position.owned) ? null : sumMoney(rows.map((position) => position.owned ? 0 : marginOf(position))),
              unrealized: sumMoney(rows.map((position) => position.owned?.priced === false || position.owned?.entryKnown === false ? null : positionProfit(position, markOf(position)))),
              slippage: sumMoney(rows.map((position) => feesOf(position)?.slippage ?? null)),
              ifStopped: sumProjections(rows.map((position) => {
                const stopPx = stopPxOf(position)
                return stopPx == null || position.owned?.priced === false ? null : ifStoppedChange({ szi: position.szi, mark: markOf(position), stopPx })
              })),
            }}
          />
        ) : null}
        loading={!settled}
        failed={failed}
        loadingLabel="Reading what you are holding"
        failedWords="The positions could not be read, so it is not known whether you are holding anything."
        emptyWords="No open positions here."
        onRetry={onRetry}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        headerInfo={(key) =>
          key === "fees" ? (
            <InfoMark label="Where the fee totals come from">
              Added up by this app from the fills the exchange has reported, not
              a total the exchange states itself. A practice position&rsquo;s
              figure is the engine&rsquo;s own. None means nothing has been
              reported yet, which is not the same as nothing charged.
            </InfoMark>
          ) : key === "slippage" ? (
            <SlippageInfo />
          ) : undefined
        }
        renderRow={(position) => (
          <PositionRow
            key={position.id}
            position={position}
            adding={pendingAdditions.some(
              (one) =>
                one.walletId === position.walletId &&
                one.marketKey === position.marketKey
            )}
            market={markets.get(position.marketKey) ?? null}
            mark={markOf(position)}
            fees={feesOf(position)}
            busy={busy}
            stopPx={stopPxOf(position)}
            open={position.id === openId}
            smartKind={smartKindOf(position)}
            tick={
              ticks
                ? { ticked: ticks.ticked.has(position.id), onToggle: () => ticks.toggle(position.id) }
                : null
            }
            onOpen={() => onOpen?.(position)}
            onRightClick={
              onRightClick ? (x, y) => onRightClick(position, x, y) : undefined
            }
            onSelectMarket={onSelectMarket}
            onAdd={onAdd}
            onMargin={onMargin}
            onEdit={onEdit}
            onFlip={onFlip}
            onClose={onClose}
          />
        )}
      />
    </>
  )
}

export function OpenOrdersTable({
  orders,
  markets,
  walletName,
  realWallets,
  busy,
  settled,
  failed,
  onRetry,
  onSelectMarket,
  onCancel,
  onResume,
  onRightClick,
  ticks = null,
}: {
  onRightClick?: (order: TradeOrder, x: number, y: number) => void
  /** Mass select, while it is on. */
  ticks?: RowTicks | null
  orders: readonly TradeOrder[]
  markets: ReadonlyMap<string, MarketRow>
  walletName: (walletId: string) => string
  realWallets: ReadonlySet<string>
  busy: boolean
  /**
   * Both halves of the read have landed — see `settled` on `Trading`.
   *
   * Not `loading`: that turns false when EITHER half lands, and this table
   * draws practice rows and real ones together. Half an answer in hand is not
   * an answer, and "nothing here" is a claim about money.
   */
  settled: boolean
  /** The first read failed and there is nothing to fall back on. */
  failed: boolean
  onRetry: () => void
  onSelectMarket: (marketKey: string) => void
  onCancel: (order: TradeOrder) => void
  /**
   * Starts a paused watched price working again — see `paused` on
   * `TradeOrder`. Only a watched row can be paused, so only that row shows the
   * button. Resolves once the server has answered, so the button can settle.
   */
  onResume: (order: TradeOrder) => Promise<boolean>
}) {
  const { sort, direction, toggleSort, resetSort } = useRememberedTableSort<OrderColumn>(
    "open-orders",
    ORDER_SORTS,
    "price",
    "desc",
    (column) =>
      column === "market" || column === "wallet" || column === "side" || column === "distance"
        ? "asc"
        : "desc"
  )

  const marks = useLiveMarks(orders.map((order) => order.marketKey))
  const distances = React.useMemo(() => new Map(orders.map((order) => [
    order.id,
    orderDistance(order, marks.get(order.marketKey) ?? markets.get(order.marketKey)?.price ?? null),
  ])), [orders, marks, markets])

  const rows = React.useMemo(
    () =>
      sortRows(orders, direction, (order) => {
        switch (sort) {
          case "market":
            return marketSymbol(order.marketKey)
          case "wallet":
            return walletName(order.walletId)
          case "side":
            return order.side
          case "distance":
            return distances.get(order.id) ?? (direction === "asc" ? Infinity : -Infinity)
          case "size":
            return order.sz
          case "value":
            return order.px * order.sz
          case "leverage":
            return order.leverage
          default:
            return order.px
        }
      }),
    [orders, direction, sort, walletName, distances]
  )

  return (
    <TradeTable
      name="trade-open-orders"
      columns={ORDER_COLUMNS}
      onSortReset={resetSort}
      rows={rows}
      leadingHeader={
        ticks ? (
          <Checkbox
            checked={ticks.state(rows.map((order) => order.id))}
            onCheckedChange={() => ticks.toggleVisible(rows.map((order) => order.id))}
            aria-label="Select every open order"
          />
        ) : undefined
      }
      footer={settled && !failed && rows.length > 0 ? (
        <TotalsFooter columns={ORDER_COLUMNS}
          lead={Boolean(ticks)}
          practiceIncluded={includesPractice(rows, realWallets)}
          totals={{ value: sumMoney(rows.map((order) => order.px * order.sz)) }}
        />
      ) : null}
      loading={!settled}
      failed={failed}
      loadingLabel="Reading your open orders"
      failedWords="The orders could not be read, so it is not known whether anything is waiting to fill."
      emptyWords="No open orders. Orders waiting to fill show up here."
      onRetry={onRetry}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      renderRow={(order) => (
        <TradeRow
          key={order.id}
          // The whole row charts its market, same as a position's row: one
          // action the width of the panel. Cancel keeps its own click.
          action={() => (ticks ? ticks.toggle(order.id) : onSelectMarket(order.marketKey))}
          ticked={ticks?.ticked.has(order.id)}
          onRightClick={onRightClick ? (x, y) => onRightClick(order, x, y) : undefined}
        >
          {ticks ? (
            <td data-column="select" className="w-8 px-2.5 py-2">
              <Checkbox
                checked={ticks.ticked.has(order.id)}
                onCheckedChange={() => ticks.toggle(order.id)}
                aria-label={`Select the ${marketSymbol(order.marketKey)} order`}
              />
            </td>
          ) : null}
          <TradeCells>
          <MarketCell
            marketKey={order.marketKey}
            market={markets.get(order.marketKey) ?? null}
            onSelect={() => (ticks ? ticks.toggle(order.id) : onSelectMarket(order.marketKey))}
            badge={
              <>
                {order.reduceOnly ? <TradeBadge>Reduce only</TradeBadge> : null}
                {settled &&
                order.watched &&
                !order.reduceOnly &&
                order.slPx === null ? (
                  <MissingStopBadge marketKey={order.marketKey} kind="watched" />
                ) : null}
                {order.live ? (
                  <TestnetBadge marketKey={order.marketKey} />
                ) : null}
                {order.paused ? (
                  <span className={cn("text-xs", WARNING)}>Paused</span>
                ) : null}
              </>
            }
          />
          <WalletCell wallet={walletName(order.walletId)} />
          <Cell className={order.side === "buy" ? MADE_MONEY : LOST_MONEY}>
            {order.side === "buy" ? "Buy" : "Sell"}
          </Cell>
          <Cell>{formatPrice(order.px)}</Cell>
          <Cell><OrderDistanceBadge distance={distances.get(order.id) ?? null} /></Cell>
          <Cell>{formatSize(order.sz)}</Cell>
          <Cell>{formatUsd(order.px * order.sz)}</Cell>
          <Cell className="text-muted-foreground">
            {/* A real order rides the account's leverage setting, which is
                  not the order's to say, so it says None over a made-up number. */}
            {order.live ? <NoneYet /> : `${order.leverage}×`}
          </Cell>
          </TradeCells>
          {/* Named so a click on a DISABLED cancel — whose button lets the
                click fall through — does not read as a click on the row. */}
          <td
            data-column="actions"
            className="px-2.5 py-2 text-left whitespace-nowrap"
          >
            <span className="flex items-center gap-0.5">
              {order.paused ? (
                <ResumeOrderButton order={order} onResume={onResume} />
              ) : null}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    disabled={busy}
                    aria-label={`Cancel the ${marketSymbol(order.marketKey)} order`}
                    onClick={() => onCancel(order)}
                  >
                    <Trash2Icon className="size-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Cancel order</TooltipContent>
              </Tooltip>
            </span>
          </td>
        </TradeRow>
      )}
    />
  )
}

/**
 * Resume for a paused watched price, beside its cancel. Holds itself down
 * while the server answers so a second press cannot send a second resume.
 */
function ResumeOrderButton({
  order,
  onResume,
}: {
  order: TradeOrder
  onResume: (order: TradeOrder) => Promise<boolean>
}) {
  const [resuming, setResuming] = React.useState(false)
  return (
    <Button
      type="button"
      size="xs"
      variant="outline"
      disabled={resuming}
      aria-label={`Resume the ${marketSymbol(order.marketKey)} order`}
      onClick={() => {
        setResuming(true)
        void onResume(order).finally(() => setResuming(false))
      }}
    >
      <PlayIcon className="size-3" />
      {resuming ? "Resuming" : "Resume"}
    </Button>
  )
}

/**
 * What colour a trade's ending is written in.
 *
 * **The money decides, not the word.** A stop is not a loss: a stop that
 * follows the price up is how a good trade is meant to end, and it can close
 * well above what the trade paid. Painting every "Stopped out" red would call
 * those failures, and a column of red beside a column of green profits is a
 * table nobody would trust. Only the exchange taking the trade away is red
 * whatever it made — that is a thing that happened TO the account.
 */
function endingTone(trade: LiveTrade): TradeBadgeTone {
  if (trade.ending === "liquidated") return "alarm"
  if (trade.ending === "closed") return "neutral"
  if (trade.pnl > 0) return "made"
  if (trade.pnl < 0) return "lost"
  return "neutral"
}

/**
 * The dollars an incomplete history went in with: its open position's entry
 * price times its size. Null when there is no position or no entry price.
 */
function historyValue(history: UnmatchedTradeHistory): number | null {
  const position = history.position
  if (!position || position.entryPx === null) return null
  return position.entryPx * Math.abs(position.szi)
}

function UsdOrNone({ value }: { value: number | null }) {
  return value === null ? <NoneYet /> : <>{formatUsd(value)}</>
}

/**
 * Finished trades, one row each — the Journal.
 *
 * Every other table here is a readout of right now; this one is the only place
 * a whole trade is a single row, which is why it can say what a fill never
 * can: how long it ran, what it made in the end, and what stopped it.
 *
 * Practice and real sit in one list, each row badged. They are the same
 * question — "how did that go" — and two lists would mean reading the same
 * columns twice to answer it.
 *
 * Pressing a row opens it in the right panel (Tyler, 10 Nov 2026). The
 * market's name still goes to its chart on its own, the way it does in the
 * three tables above. A right-click offers Mass select and Delete; the tick
 * boxes show only once Mass select is on ("Add right click ability for
 * journal to delete and mass select").
 */
export type JournalOpenRow =
  | { kind: "finished"; trade: LiveTrade }
  | { kind: "unmatched"; history: UnmatchedTradeHistory }

export function TradesTable({
  trades,
  unmatchedHistory = [],
  markets,
  walletName,
  openId,
  busy,
  settled,
  failed,
  onRetry,
  onOpenRow,
  onRows,
  onRightClick,
  selectShown = false,
  onSelectMarket,
  onRemove,
  onLoadOlder,
  olderBusy = false,
  olderDone = false,
  ticked,
  onTickTrade,
  onTickVisible,
  tickAllState,
  copyNotes = [],
  onRemoveCopyNote,
}: {
  trades: readonly LiveTrade[]
  /** Saved fills that cannot be paired into a finished trade. */
  unmatchedHistory?: readonly UnmatchedTradeHistory[]
  /** Copies of another trader that did not happen, each with its reason. */
  copyNotes?: readonly CopyNote[]
  onRemoveCopyNote?: (note: CopyNote) => void
  markets: ReadonlyMap<string, MarketRow>
  walletName: (walletId: string) => string
  /** The row open in the right panel now, or null. */
  openId: string | null
  /** The rows' ids in the order drawn, for opening the first on arrival. */
  onRows?: (ids: string[]) => void
  onRightClick?: (row: JournalOpenRow, x: number, y: number) => void
  /** Mass select is on: the tick boxes show and a press ticks the row. */
  selectShown?: boolean
  busy: boolean
  /**
   * Both halves of the read have landed — see `settled` on `Trading`.
   *
   * Not `loading`: that turns false when EITHER half lands, and this table
   * draws practice rows and real ones together. Half an answer in hand is not
   * an answer, and "nothing here" is a claim about money.
   */
  settled: boolean
  /** The first read failed and there is nothing to fall back on. */
  failed: boolean
  onRetry: () => void
  onOpenRow?: (row: JournalOpenRow) => void
  onSelectMarket?: (marketKey: string) => void
  onRemove?: (trade: RemovableTradeHistory) => void
  onLoadOlder?: () => void
  olderBusy?: boolean
  olderDone?: boolean
  /** The trades ticked for a mass remove, by trade id. */
  ticked?: ReadonlySet<string>
  onTickTrade?: (id: string) => void
  /** The header checkbox: every listed row on, or every listed row off. */
  onTickVisible?: (ids: string[]) => void
  tickAllState?: (ids: string[]) => boolean | "indeterminate"
}) {
  const hiddenPnl = useHiddenPnlClass()
  const { sort, direction, toggleSort, resetSort } = useRememberedTableSort<TradeColumn>(
    "journal",
    TRADE_SORTS,
    "ended",
    "desc",
    (column) =>
      ["market", "wallet", "side", "ending"].includes(column) ? "asc" : "desc"
  )

  // Memoised: this table can hold thousands of rows, and the panel around
  // it re-renders on every poll and every price tick of a held market.
  const rows = React.useMemo(() => {
    const journalRows: Array<
      | { kind: "finished"; id: string; trade: LiveTrade }
      | { kind: "unmatched"; id: string; history: UnmatchedTradeHistory }
      | { kind: "copyNote"; id: string; note: CopyNote }
    > = [
      ...trades.map((trade) => ({
        kind: "finished" as const,
        id: trade.id,
        trade,
      })),
      ...unmatchedHistory.map((history) => ({
        kind: "unmatched" as const,
        id: history.id,
        history,
      })),
      ...copyNotes.map((note) => ({
        kind: "copyNote" as const,
        id: `copy-note:${note.id}`,
        note,
      })),
    ]
    return sortRows(journalRows, direction, (row) => {
      // A skipped copy has a coin, a wallet and a moment, and nothing else.
      if (row.kind === "copyNote") {
        switch (sort) {
          case "market":
            return marketSymbol(row.note.marketKey)
          case "wallet":
            return walletName(row.note.walletId)
          case "side":
            return ""
          case "ending":
            return "Copy skipped"
          case "held":
          case "value":
          case "pnl":
          case "slippage":
            return 0
          default:
            return row.note.at
        }
      }
      const trade = row.kind === "finished" ? row.trade : null
      const history = row.kind === "unmatched" ? row.history : null
      const marketKey = trade?.marketKey ?? history!.marketKey
      const walletId = trade?.walletId ?? history!.walletId
      const position = history?.position ?? null
      const direction = position
        ? position.szi > 0
          ? "long"
          : "short"
        : "unknown"
      switch (sort) {
        case "market":
          return marketSymbol(marketKey)
        case "wallet":
          return walletName(walletId)
        case "side":
          return trade?.direction ?? direction
        case "held":
          return trade?.heldMs ?? 0
        case "value":
          return trade?.amountUsd ?? historyValue(history!) ?? 0
        case "pnl":
          return trade?.pnl ?? 0
        case "slippage":
          return (trade ? fillsSlippage(trade.fills) : null) ?? Number.NEGATIVE_INFINITY
        case "ending":
          return trade
            ? tradeEndingLabel(trade)
            : history?.open
              ? "Open, history incomplete"
              : "History incomplete"
        case "ended":
          return trade?.closedAt ?? history!.lastAt
        default:
          return trade?.openedAt ?? history!.firstAt
      }
    })
  }, [trades, unmatchedHistory, copyNotes, direction, sort, walletName])

  const listedIds = rows.flatMap((row) =>
    row.kind === "finished" || (row.kind === "unmatched" && !row.history.open)
      ? [row.id]
      : []
  )
  const openableIds = rows
    .flatMap((row) => (row.kind === "copyNote" ? [] : [row.id]))
    .join(" ")
  React.useEffect(() => {
    onRows?.(openableIds ? openableIds.split(" ") : [])
  }, [openableIds, onRows])

  return (
    <TradeTable
      name="trade-journal"
      columns={TRADE_COLUMNS}
      onSortReset={resetSort}
      rows={rows}
      loading={!settled}
      failed={failed}
      loadingLabel="Reading your trade history"
      failedWords="The journal could not be read, so it is not known how past trades went."
      emptyWords="No trade history yet. Every saved fill appears here, even when its matching entry or exit is missing."
      onRetry={onRetry}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      headerInfo={(key) => (key === "slippage" ? <SlippageInfo /> : undefined)}
      actions
      leadingHeader={
        selectShown ? (
          <Checkbox
            checked={tickAllState?.(listedIds) ?? false}
            onCheckedChange={() => onTickVisible?.(listedIds)}
            aria-label="Select every Journal row that can be deleted"
          />
        ) : undefined
      }
      renderRow={(row) =>
        row.kind === "finished" ? (
          <TradeRow
            key={row.id}
            action={
              selectShown
                ? () => onTickTrade?.(row.id)
                : onOpenRow
                  ? () => onOpenRow({ kind: "finished", trade: row.trade })
                  : undefined
            }
            onRightClick={
              onRightClick ? (x, y) => onRightClick({ kind: "finished", trade: row.trade }, x, y) : undefined
            }
            open={row.id === openId}
          >
            {/* Marked as the select column so ticking a row never also fires
                the row action and opens the trade. */}
            {selectShown ? (
              <td data-column="select" className="w-8 px-2.5 py-2">
                <Checkbox
                  checked={ticked?.has(row.id) ?? false}
                  onCheckedChange={() => onTickTrade?.(row.id)}
                  aria-label={`Select the ${marketSymbol(row.trade.marketKey)} trade`}
                />
              </td>
            ) : null}
            <TradeCells>
            <MarketCell
              marketKey={row.trade.marketKey}
              market={markets.get(row.trade.marketKey) ?? null}
              onSelect={
                selectShown
                  ? () => onTickTrade?.(row.id)
                  : onSelectMarket
                    ? () => onSelectMarket(row.trade.marketKey)
                    : undefined
              }
              badge={
                row.trade.live ? (
                  <TestnetBadge marketKey={row.trade.marketKey} />
                ) : (
                  <PracticeBadge />
                )
              }
            />
            <WalletCell wallet={walletName(row.trade.walletId)} />
            <Cell>
              <TradeBadge
                tone={row.trade.direction === "long" ? "made" : "lost"}
              >
                {row.trade.direction === "long" ? "Long" : "Short"}
              </TradeBadge>
            </Cell>
            <Cell className="text-muted-foreground">
              {formatDateTime(new Date(row.trade.openedAt))}
            </Cell>
            <Cell className="text-muted-foreground">
              {formatDuration(row.trade.heldMs)}
            </Cell>
            <Cell>{formatUsd(row.trade.amountUsd)}</Cell>
            <Cell className={cn(moneyTone(row.trade.pnl), hiddenPnl)}>
              {formatSignedUsd(row.trade.pnl)}
              {/* The dollars are the answer; the percentage is only there to
                  say whether they were a lot for the money that was in. */}
              <span className="ml-1.5 text-muted-foreground">
                {row.trade.returnPct >= 0 ? "+" : ""}
                {row.trade.returnPct.toFixed(1)}%
              </span>
            </Cell>
            <SlippageCell value={fillsSlippage(row.trade.fills)} />
            <Cell>
              <TradeBadge tone={endingTone(row.trade)}>
                {tradeEndingLabel(row.trade)}
                {row.trade.stopPx !== null
                  ? ` at ${formatPrice(row.trade.stopPx)}`
                  : ""}
              </TradeBadge>
              {row.trade.fills.some(fill => fill.executionNote) ? (
                <InfoMark label="Swap receipts and network fees">
                  {row.trade.fills.map(fill => fill.executionNote).filter(Boolean).join(" ")}
                </InfoMark>
              ) : null}
              {/* The entry went out against the person's own rules, and they
                  said "anyway". Kept on the row so a run of these can be read
                  against how the trades ended. */}
              {row.trade.overrode && row.trade.overrode.length > 0 ? (
                <span className="mt-1 block text-xs whitespace-nowrap text-muted-foreground">
                  {overrodeNote(row.trade.overrode)}
                </span>
              ) : null}
              {row.trade.copiedFrom ? (
                <span className="mt-1 block text-xs whitespace-nowrap text-muted-foreground">
                  Copied from {row.trade.copiedFrom}
                </span>
              ) : null}
            </Cell>
            </TradeCells>
            {/* Marked as the actions column so a press on the bin — or on the
                blank around a greyed-out one — never also fires the row and
                draws the trade you were trying to be rid of. */}
            <td
              data-column="actions"
              className="px-2.5 py-2 text-left whitespace-nowrap"
            >
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                disabled={busy}
                aria-label={`Delete the ${marketSymbol(row.trade.marketKey)} trade from the Journal`}
                onClick={() => onRemove?.(row.trade)}
              >
                <Trash2Icon className="size-4" />
              </Button>
            </td>
          </TradeRow>
        ) : row.kind === "copyNote" ? (
          <CopyNoteRow
            key={row.id}
            note={row.note}
            market={markets.get(row.note.marketKey) ?? null}
            wallet={walletName(row.note.walletId)}
            busy={busy}
            selectShown={selectShown}
            onSelectMarket={onSelectMarket}
            onRemove={onRemoveCopyNote}
          />
        ) : (
          <TradeRow
            key={row.id}
            action={
              selectShown
                ? row.history.open
                  ? undefined
                  : () => onTickTrade?.(row.id)
                : onOpenRow
                  ? () => onOpenRow({ kind: "unmatched", history: row.history })
                  : undefined
            }
            onRightClick={
              onRightClick ? (x, y) => onRightClick({ kind: "unmatched", history: row.history }, x, y) : undefined
            }
            open={row.id === openId}
          >
            {selectShown ? (
              <td data-column="select" className="w-8 px-2.5 py-2">
                <Checkbox
                  checked={row.history.open ? false : (ticked?.has(row.id) ?? false)}
                  disabled={row.history.open}
                  onCheckedChange={() => onTickTrade?.(row.id)}
                  aria-label={
                    row.history.open
                      ? `${marketSymbol(row.history.marketKey)} is still open and cannot be deleted`
                      : `Select the incomplete ${marketSymbol(row.history.marketKey)} history`
                  }
                />
              </td>
            ) : null}
            <TradeCells>
            <MarketCell
              marketKey={row.history.marketKey}
              market={markets.get(row.history.marketKey) ?? null}
              onSelect={
                selectShown
                  ? row.history.open
                    ? undefined
                    : () => onTickTrade?.(row.id)
                  : onSelectMarket
                    ? () => onSelectMarket(row.history.marketKey)
                    : undefined
              }
              badge={
                row.history.live ? (
                  <TestnetBadge marketKey={row.history.marketKey} />
                ) : (
                  <PracticeBadge />
                )
              }
            />
            <WalletCell wallet={walletName(row.history.walletId)} />
            <Cell>
              {row.history.position ? (
                <TradeBadge
                  tone={row.history.position.szi > 0 ? "made" : "lost"}
                >
                  {row.history.position.szi > 0 ? "Long" : "Short"}
                </TradeBadge>
              ) : (
                <NoneYet />
              )}
            </Cell>
            {/* When it really opened is not known; the oldest saved fill is
                the nearest thing to it. */}
            <Cell className="text-muted-foreground">
              First saved {formatDateTime(new Date(row.history.firstAt))}
            </Cell>
            <Cell className="text-muted-foreground">
              {row.history.open ? "Still open" : <NoneYet />}
            </Cell>
            <Cell>
              <UsdOrNone value={historyValue(row.history)} />
            </Cell>
            <Cell><NoneYet /></Cell>
            {/* An incomplete history's fills are not a whole trade. */}
            <Cell><NoneYet /></Cell>
            <Cell>
              <span className="inline-flex items-center gap-1.5">
                <TradeBadge tone="alarm">
                  {row.history.open
                    ? "Open, history incomplete"
                    : "History incomplete"}
                </TradeBadge>
                <span className="text-xs whitespace-nowrap text-muted-foreground">
                  {row.history.fills.length.toLocaleString()} saved{" "}
                  {row.history.fills.length === 1 ? "fill" : "fills"}
                </span>
                {row.history.fills.some(fill => fill.executionNote) ? (
                  <InfoMark label="Swap receipts and network fees">
                    {row.history.fills.map(fill => fill.executionNote).filter(Boolean).join(" ")}
                  </InfoMark>
                ) : null}
                <InfoMark label="About incomplete trade history">
                  Trade has {row.history.fills.length.toLocaleString()} saved{" "}
                  {row.history.fills.length === 1 ? "fill" : "fills"}, but its
                  matching entry or exit is missing. The Journal keeps it
                  visible because the history and its money still exist.
                </InfoMark>
              </span>
            </Cell>
            </TradeCells>
            <td
              data-column="actions"
              className="px-2.5 py-2 text-left whitespace-nowrap"
            >
              {row.history.open ? null : (
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  disabled={busy}
                  aria-label={`Delete the incomplete ${marketSymbol(row.history.marketKey)} history from the Journal`}
                  onClick={() => onRemove?.(row.history)}
                >
                  <Trash2Icon className="size-4" />
                </Button>
              )}
            </td>
          </TradeRow>
        )
      }
      footer={
        settled && rows.length > 0 && onLoadOlder ? (
          <tfoot>
            <tr className={panelSectionBarClassName}>
              <td
                colSpan={TRADE_COLUMNS.length + (selectShown ? 2 : 1)}
                className="px-5 py-3 text-center"
              >
                {olderDone ? (
                  <span className="text-sm text-muted-foreground">
                    That is everything
                  </span>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={olderBusy}
                    onClick={onLoadOlder}
                  >
                    {olderBusy ? <Loader2Icon className="animate-spin" /> : null}
                    Show older
                  </Button>
                )}
              </td>
            </tr>
          </tfoot>
        ) : null
      }
    />
  )
}
