import * as React from "react"
import {
  ArrowLeftRightIcon,
  CalendarCheckIcon,
  CalendarIcon,
  CircleDotIcon,
  CoinsIcon,
  HourglassIcon,
  ReceiptTextIcon,
  ShieldAlertIcon,
  TrendingUpIcon,
  UserIcon,
  WalletIcon,
} from "lucide-react"
import { Area, AreaChart, ReferenceLine, YAxis } from "recharts"

import { RecordFrame } from "@/components/crm/record-frame"
import { PropertyDate, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordTab, RecordTabs } from "@/components/shared/record-tabs"
import { RecordFooter, type RecordAction } from "@/components/shared/record-footer"
import { RecordNotice, type RecordStatus } from "@/components/shared/record-status"
import { journalActions, positionActions } from "@/components/trade/trade-actions"
import { useCoinFills } from "@/components/trade/details/use-coin-fills"
import { downloadTradePicture } from "@/components/trade/details/share-trade-picture"
import { FigureGroup, FigureLine, FigureStat } from "@/components/trade/figure-rows"
import { PnlAmount } from "@/components/trade/pnl-amount"
import { PositionSideBadge } from "@/components/trade/position-side-badge"
import { TradeBadge } from "@/components/trade/trade-badge"
import { Button } from "@/components/ui/button"
import { ChartContainer, type ChartConfig } from "@/components/ui/chart"
import { ErrorRow } from "@/components/ui/error-row"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableSortButton } from "@/components/ui/table"
import { botsRecordHref } from "@/lib/bots/bots-search"
import { useTableSort } from "@/lib/hooks/use-table-sort"
import { traderHref } from "@/lib/copy-trade/copy-trade-search"
import { formatDateTime, formatDuration } from "@/lib/format/format-time"
import { marketSymbol, type MarketRow } from "@/lib/protocols/contracts"
import { formatFeeUsd, formatPrice, formatSignedUsd, formatSize, formatUsd } from "@/lib/trade/format"
import { GRID_SPACING_LABELS } from "@/lib/trade/grid"
import { useHidePnl, useHiddenPnlClass } from "@/lib/trade/hide-pnl"
import { useLiveMarks } from "@/lib/trade/live-market"
import {
  gridRoundTrips,
  tradeEndingLabel,
  type LiveFill,
  type LiveTrade,
  type RemovableTradeHistory,
  type UnmatchedTradeHistory,
} from "@/lib/trade/live-trades"
import { MADE_MONEY_DOT, moneyTone } from "@/lib/trade/money-tone"
import { positionProfit, positionValue, type TradePosition } from "@/lib/trade/paper"
import { positionFees } from "@/lib/trade/position-fees"
import { positionStopPx } from "@/lib/trade/position-stop"
import { fillsSlippage } from "@/lib/trade/slippage"
import { smartOrderSales } from "@/lib/trade/smart-order-sales"
import type { SmartGrid, SmartLadder, SmartOrder } from "@/lib/trade/smart-plan"
import { TRADE_MAKER_LABELS, tradeFlowRunId, tradeMaker, type TradeMaker } from "@/lib/trade/trade-maker"
import { cn } from "@/lib/utils"

/**
 * What the Trade dashboard's right panel has open (Tyler, 10 Nov 2026: "I
 * want to add a right panel in the positions and journal tab. Clicking on the
 * trade open the right panel to show more details", and "Any chart should
 * have a right panel to show its previous trade history").
 *
 * - `position`: a Positions row, or a Journal row still open.
 * - `trade`: a finished Journal row.
 * - `history`: a Journal row whose fills never pair into a whole trade.
 * - `coin`: the charted coin, on the chart and Open orders tabs: its current
 *   trade on top, then its earlier ones.
 */
export type DetailsSubject =
  | { kind: "position"; position: TradePosition }
  | { kind: "trade"; trade: LiveTrade }
  | { kind: "history"; history: UnmatchedTradeHistory }
  | { kind: "coin"; marketKey: string }

export type DetailsActions = {
  onClose: (position: TradePosition) => void
  onCloseAll: () => void
  onAdd: (position: TradePosition) => void
  onExits: (position: TradePosition) => void
  /** Draws the trade on the chart and goes to the chart tab. */
  onShowOnChart: (trade: LiveTrade) => void
  onRemove: (trade: RemovableTradeHistory) => void
  /** Opens one of the coin's earlier trades in the Journal. */
  onOpenTrade: (trade: LiveTrade) => void
}

type Data = {
  /** Every market on offer, for each coin's name and its last price. */
  markets: ReadonlyMap<string, MarketRow>
  positions: readonly TradePosition[]
  trades: readonly LiveTrade[]
  /** Every fill the page holds, the Journal's older pages included. */
  fills: readonly LiveFill[]
  /** The fills the Positions table adds a position's fees up from, so both say the same. */
  positionFills: readonly LiveFill[]
  smartOrders: readonly SmartOrder[]
  walletName: (walletId: string) => string
  busy: boolean
  /** The positions and their stops have been read in full. */
  settled: boolean
}

/** A coin's name as the tables write it: the market's own symbol. */
function symbolOf(data: Pick<Data, "markets">, marketKey: string): string {
  return data.markets.get(marketKey)?.symbol ?? marketSymbol(marketKey)
}

/**
 * How many buys and sells show before "Show all", so a long grid stays quick.
 * "Show fewer" folds the list back to this many.
 */
const FIRST_FILLS = 100
/** The same for the coin's earlier trades. */
const FIRST_EARLIER = 50

/**
 * Puts a box's top back at the top of the panel it scrolls in. The panel's own
 * scroll box is moved by hand: `scrollIntoView` also scrolls every box above
 * it, which on a phone is the page.
 */
function bringTopBack(box: HTMLElement | null) {
  const scroller = box?.closest<HTMLElement>('[data-slot="scroll-area-viewport"]')
  if (!box || !scroller) return
  const above = box.getBoundingClientRect().top - scroller.getBoundingClientRect().top
  if (above < 0) scroller.scrollTop += above
}

/** The grid or ladder working one wallet's coin, if there is one. */
function smartOrderOn(
  smartOrders: readonly SmartOrder[],
  walletId: string,
  marketKey: string
): SmartGrid | SmartLadder | null {
  for (const order of smartOrders) {
    if (
      order.walletId === walletId &&
      order.marketKey === marketKey &&
      order.status === "active" &&
      (order.kind === "grid" || order.kind === "dca")
    ) {
      return order
    }
  }
  return null
}

/** Who placed a held position: its grid or ladder, else what its fills say. */
function positionMaker(order: SmartOrder | null, fills: readonly LiveFill[]): TradeMaker {
  if (order) return order.flowRunId ? "bot" : order.kind === "dca" ? "dca" : "grid"
  return tradeMaker(fills)
}

export function TradeDetailsPanel({
  subject,
  data,
  actions,
}: {
  /** Null only while there is nothing at all to open. */
  subject: DetailsSubject | null
  data: Data
  actions: DetailsActions
}) {
  if (!subject) {
    return (
      <TradeFrame title="Trade">
        <p className="py-6 text-center text-sm text-muted-foreground">No trade open yet.</p>
      </TradeFrame>
    )
  }
  if (subject.kind === "position") {
    return <PositionDetails key={subject.position.id} position={subject.position} data={data} actions={actions} />
  }
  if (subject.kind === "trade") {
    return <TradeDetails key={subject.trade.id} trade={subject.trade} data={data} actions={actions} />
  }
  if (subject.kind === "history") {
    return <HistoryDetails key={subject.history.id} history={subject.history} data={data} actions={actions} />
  }
  return <CoinDetails key={subject.marketKey} marketKey={subject.marketKey} data={data} actions={actions} />
}

/** The shape every trade opens in: its name and dot, its cards, its buttons. */
function TradeFrame({
  title,
  status,
  footer,
  children,
}: {
  title: string
  status?: RecordStatus
  /** What its buttons are saved under, the ones it starts with, and all of them. */
  footer?: { kind: string; defaults: string[]; actions: RecordAction[] }
  children: React.ReactNode
}) {
  return (
    <RecordFrame
      avatar={<ReceiptTextIcon />}
      title={title}
      status={status}
      hideLabel="Hide the trade"
      footer={footer?.actions.length ? <RecordFooter label="More for this trade" {...footer} /> : undefined}
      body={children}
    />
  )
}

const CLOSED_DOT = "bg-muted-foreground"

/**
 * A trade's first block: its facts, its money, and one more for a ladder's
 * steps or the rules it skipped (Tyler, 1 Jan 2027, of Details and Summary:
 * "Combine relevant blocks into one big block with horizontal tabs").
 */
function DetailsCard({
  summary,
  more = null,
  children,
}: {
  summary?: React.ReactNode
  more?: RecordTab | null
  children: React.ReactNode
}) {
  return (
    <RecordDetails
      storageId="trade-details"
      tabs={[
        { key: "general", name: "General", lines: <PropertyRows>{children}</PropertyRows> },
        { key: "summary", name: "Summary", lines: summary },
        more,
      ]}
    />
  )
}

/** What was bought and sold: this trade's sales, its buys and sells, and the coin's earlier trades. */
function TradesCard({
  title = "Trades",
  sales = null,
  fills,
  earlier,
}: {
  title?: string
  sales?: RecordTab | null
  /** Left out when nothing is held. */
  fills?: readonly LiveFill[]
  earlier: React.ComponentProps<typeof EarlierTrades>
}) {
  return (
    <RecordTabs
      storageId="trade-details-trades"
      icon={<ArrowLeftRightIcon />}
      title={title}
      tabs={[
        sales,
        fills ? { key: "fills", name: "Buys and sells", count: fills.length, lines: <FillsTable fills={fills} /> } : null,
        { key: "earlier", name: "Earlier", count: earlier.trades.length, lines: <EarlierTrades {...earlier} /> },
      ]}
    />
  )
}

/** The coin's other finished trades, newest first. */
function useEarlierTrades(marketKey: string, except: string | null, data: Data) {
  return React.useMemo(
    () =>
      data.trades
        .filter((trade) => trade.marketKey === marketKey && trade.id !== except)
        .sort((left, right) => right.closedAt - left.closedAt),
    [data.trades, marketKey, except]
  )
}

/** The charted coin: its open positions first, else its earlier trades. */
function CoinDetails({ marketKey, data, actions }: { marketKey: string; data: Data; actions: DetailsActions }) {
  const held = data.positions.find((position) => position.marketKey === marketKey)
  const earlier = useEarlierTrades(marketKey, null, data)
  if (held) return <PositionDetails position={held} data={data} actions={actions} />
  const symbol = symbolOf(data, marketKey)
  return (
    <TradeFrame title={symbol} status={{ label: "Nothing held", dot: CLOSED_DOT }}>
      <DetailsCard>
        <PropertyFact icon={<CoinsIcon />} label="Market" value={symbol} />
        <PropertyFact icon={<CircleDotIcon />} label="Status" value="Nothing held right now" />
      </DetailsCard>
      <TradesCard title={`Earlier ${symbol} trades`} earlier={{ trades: earlier, onOpen: actions.onOpenTrade }} />
    </TradeFrame>
  )
}

function PositionDetails({
  position,
  data,
  actions,
}: {
  position: TradePosition
  data: Data
  actions: DetailsActions
}) {
  const hiddenPnl = useHiddenPnlClass()
  const hideMoney = useHidePnl()
  const marks = useLiveMarks([position.marketKey])
  // Today's price as the Positions table reads it: the live feed, else the
  // market list's last price, else the entry.
  const mark =
    marks.get(position.marketKey) ??
    data.markets.get(position.marketKey)?.price ??
    position.entryPx
  const symbol = symbolOf(data, position.marketKey)
  const order = smartOrderOn(data.smartOrders, position.walletId, position.marketKey)
  // The position's own fills: everything on this coin the page holds that is
  // not yet a finished trade, and for a grid or ladder every fill since it
  // was placed, read for the purpose.
  const openFills = React.useMemo(
    () =>
      data.fills.filter(
        (fill) => fill.walletId === position.walletId && fill.marketKey === position.marketKey
      ),
    [data.fills, position.walletId, position.marketKey]
  )
  const coin = useCoinFills(
    order ? position.walletId : null,
    order ? position.marketKey : null,
    order ? order.createdAt : null,
    data.fills
  )
  const fills = order ? coin.fills : openFills
  const profit = positionProfit(position, mark)
  const fees = position.live ? positionFees(data.positionFills, position) : null
  const maker = positionMaker(order, fills)
  const flowRunId = order?.flowRunId ?? tradeFlowRunId(fills)

  // The same rule as the Positions row's "No position stop": a grid's own stop
  // counts, a coin held outright has none to set, and half a read says nothing.
  const stopPx = positionStopPx(position, data.smartOrders)
  const noStop = data.settled && stopPx === null && !position.owned
  const earlier = useEarlierTrades(position.marketKey, null, data)
  const sales = useSmartOrderSales(order, coin.fills, coin.whole, data.trades)

  return (
    <TradeFrame
      title={symbol}
      status={{ label: "Open", dot: MADE_MONEY_DOT }}
      footer={{
        kind: "trade-position",
        // Tyler, 11 Nov 2026: "The footer should only have 2 buttons with icon
        // [Close trade] [Close all trades]". The rest is in the ⋮.
        defaults: ["close", "close-all"],
        actions: positionActions({
          owned: position.owned !== undefined,
          busy: data.busy,
          onClose: () => actions.onClose(position),
          onCloseAll: actions.onCloseAll,
          onAdd: () => actions.onAdd(position),
          onExits: () => actions.onExits(position),
          onShare: () => sharePosition(symbol, position, profit, fills, hideMoney),
        }),
      }}
    >
      {noStop ? (
        <RecordNotice onClick={() => actions.onExits(position)}>
          No stop. Nothing closes this trade if the price goes the wrong way.
        </RecordNotice>
      ) : null}
      <DetailsCard
        summary={
          <>
            <FigureGroup title="Now">
              <FigureStat
                label="Making / losing"
                value={position.owned?.entryKnown === false ? "-" : formatSignedUsd(profit)}
                tone={profit}
                valueClassName={hiddenPnl}
              />
              <FigureLine label="Value" value={formatUsd(positionValue(position, mark))} />
            </FigureGroup>
            <FigureGroup title="Costs" small>
              <FigureLine
                label="Fees"
                value={position.live ? (fees ? formatFeeUsd(fees.paid) : "-") : formatFeeUsd(position.feesPaid)}
              />
              <FigureLine label="Slippage" value={fees?.slippage == null ? "-" : formatSignedUsd(fees.slippage)} />
            </FigureGroup>
            {order?.kind === "grid" ? <GridSetup grid={order} /> : null}
          </>
        }
        more={order?.kind === "dca" ? { key: "steps", name: "DCA steps", count: order.plan.rungs.length, lines: <LadderSteps ladder={order} /> } : null}
      >
        <PropertyFact icon={<CoinsIcon />} label="Market" value={symbol} />
        <PropertyFact icon={<CircleDotIcon />} label="Status" value="Open" />
        <PropertyFact icon={<TrendingUpIcon />} label="Side" value={<PositionSideBadge position={position} />} />
        {position.owned ? null : (
          <PropertyFact
            icon={<ShieldAlertIcon />}
            label="Stop"
            tone={noStop ? "missing" : "plain"}
            value={stopPx === null ? (noStop ? "None" : "Reading") : formatPrice(stopPx)}
          />
        )}
        <PropertyFact icon={<WalletIcon />} label="Wallet" value={data.walletName(position.walletId)} />
        <MakerFact maker={maker} flowRunId={flowRunId} copiedFrom={undefined} />
      </DetailsCard>
      <TradesCard
        sales={
          sales
            ? {
                key: "sales",
                name: "Sales",
                count: sales.sells.length,
                lines: <SalesList sales={sales} whole={coin.whole} capped={coin.capped} failed={coin.failed} onRetry={coin.retry} />,
              }
            : null
        }
        fills={fills}
        earlier={{ trades: earlier, onOpen: actions.onOpenTrade }}
      />
    </TradeFrame>
  )
}

export function sharePosition(
  symbol: string,
  position: TradePosition,
  profit: number,
  fills: readonly LiveFill[],
  hideMoney: boolean
) {
  downloadTradePicture({
    symbol,
    direction: position.szi > 0 ? "long" : "short",
    money: position.owned?.entryKnown === false ? null : profit,
    returnPct: null,
    from: fills[0]?.at ?? position.updatedAt,
    to: null,
    hideMoney,
  })
}

export function shareTrade(symbol: string, trade: LiveTrade, hideMoney: boolean) {
  downloadTradePicture({
    symbol,
    direction: trade.direction,
    money: trade.pnl,
    returnPct: trade.returnPct,
    from: trade.openedAt,
    to: trade.closedAt,
    hideMoney,
  })
}

function TradeDetails({ trade, data, actions }: { trade: LiveTrade; data: Data; actions: DetailsActions }) {
  const hiddenPnl = useHiddenPnlClass()
  const hideMoney = useHidePnl()
  const symbol = symbolOf(data, trade.marketKey)
  const fees = trade.fills.reduce((sum, fill) => sum + fill.fee, 0)
  const slippage = fillsSlippage(trade.fills)
  const maker = tradeMaker(trade.fills, trade.copiedFrom)
  const flowRunId = tradeFlowRunId(trade.fills)
  const share = () => shareTrade(symbol, trade, hideMoney)
  const earlier = useEarlierTrades(trade.marketKey, trade.id, data)
  const gridSales = React.useMemo(() => {
    if (!trade.fills.some((fill) => fill.grid)) return null
    const trips = gridRoundTrips(trade.fills, trade.direction)
    return trade.fills
      .flatMap((fill) => {
        const trip = trips.get(fill.fillId)
        return trip ? [{ fill, trip }] : []
      })
      .reverse()
  }, [trade])
  return (
    <TradeFrame
      title={symbol}
      status={{ label: "Closed", dot: CLOSED_DOT }}
      footer={{
        kind: "trade-finished",
        defaults: ["chart", "delete"],
        actions: journalActions({
          busy: data.busy,
          onShowOnChart: () => actions.onShowOnChart(trade),
          onShare: share,
          onDelete: () => actions.onRemove(trade),
        }),
      }}
    >
      <DetailsCard
        summary={
          <>
            <FigureGroup title="Result">
              <FigureStat label="Made / lost" value={formatSignedUsd(trade.pnl)} tone={trade.pnl} valueClassName={hiddenPnl} />
              <FigureLine label="Return" value={`${trade.returnPct >= 0 ? "+" : ""}${trade.returnPct.toFixed(1)}%`} />
              <FigureLine
                label="Ended"
                value={`${tradeEndingLabel(trade)}${trade.stopPx !== null ? ` at ${formatPrice(trade.stopPx)}` : ""}`}
              />
            </FigureGroup>
            <FigureGroup title="The trade" small>
              <FigureLine label="Entry" value={formatPrice(trade.entryPx)} />
              <FigureLine label="Exit" value={formatPrice(trade.exitPx)} />
              <FigureLine label="Size" value={`${formatSize(trade.sz)} ${symbol}`} />
              <FigureLine label="Put in" value={formatUsd(trade.amountUsd)} />
              <FigureLine label="Fees" value={formatFeeUsd(fees)} />
              <FigureLine label="Slippage" value={slippage === null ? "-" : formatSignedUsd(slippage)} />
            </FigureGroup>
          </>
        }
        more={
          trade.overrode?.length
            ? {
                key: "rules",
                name: "Rules you skipped",
                count: trade.overrode.length,
                lines: (
                  <ul className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1 text-sm">
                    {trade.overrode.map((name) => (
                      <li key={name} className="text-foreground/75">{name}</li>
                    ))}
                  </ul>
                ),
              }
            : null
        }
      >
        <PropertyFact icon={<CoinsIcon />} label="Market" value={symbol} />
        <PropertyFact icon={<CircleDotIcon />} label="Status" value="Closed" />
        <PropertyFact icon={<TrendingUpIcon />} label="Side" value={trade.direction === "long" ? "Long" : "Short"} />
        <PropertyFact icon={<CalendarIcon />} label="Opened" value={<PropertyDate value={new Date(trade.openedAt)} time />} />
        <PropertyFact icon={<CalendarCheckIcon />} label="Closed" value={<PropertyDate value={new Date(trade.closedAt)} time />} />
        <PropertyFact icon={<HourglassIcon />} label="Held" value={formatDuration(trade.heldMs)} />
        <PropertyFact icon={<WalletIcon />} label="Wallet" value={data.walletName(trade.walletId)} />
        <MakerFact
          maker={maker}
          flowRunId={flowRunId}
          copiedFrom={trade.copiedFrom}
          copiedAddress={trade.copiedAddress}
        />
      </DetailsCard>
      <TradesCard
        sales={gridSales ? { key: "sales", name: "Grid sales", count: gridSales.length, lines: <FinishedGridSales sales={gridSales} /> } : null}
        fills={trade.fills}
        earlier={{ trades: earlier, onOpen: actions.onOpenTrade }}
      />
    </TradeFrame>
  )
}

function HistoryDetails({
  history,
  data,
  actions,
}: {
  history: UnmatchedTradeHistory
  data: Data
  actions: DetailsActions
}) {
  // Still open: the position itself is the record, with its grid or ladder.
  const held = history.open
    ? data.positions.find((one) => one.walletId === history.walletId && one.marketKey === history.marketKey)
    : undefined
  const earlier = useEarlierTrades(history.marketKey, null, data)
  if (held) return <PositionDetails position={held} data={data} actions={actions} />
  const symbol = symbolOf(data, history.marketKey)
  return (
    <TradeFrame
      title={symbol}
      status={{ label: history.open ? "Open, history incomplete" : "History incomplete", dot: history.open ? MADE_MONEY_DOT : CLOSED_DOT }}
      footer={
        history.open
          ? undefined
          : {
              kind: "trade-history",
              defaults: ["delete"],
              actions: journalActions({ busy: data.busy, onDelete: () => actions.onRemove(history) }),
            }
      }
    >
      <DetailsCard
        summary={
          <p className="text-sm text-muted-foreground">
            {history.fills.length.toLocaleString()} saved {history.fills.length === 1 ? "fill" : "fills"} whose
            matching entry or exit is missing, so they do not make a whole trade.
          </p>
        }
      >
        <PropertyFact icon={<CoinsIcon />} label="Market" value={symbol} />
        <PropertyFact icon={<CircleDotIcon />} label="Status" value={history.open ? "Open, history incomplete" : "History incomplete"} />
        <PropertyFact icon={<CalendarIcon />} label="First fill" value={<PropertyDate value={new Date(history.firstAt)} time />} />
        <PropertyFact icon={<CalendarCheckIcon />} label="Last fill" value={<PropertyDate value={new Date(history.lastAt)} time />} />
        <PropertyFact icon={<WalletIcon />} label="Wallet" value={data.walletName(history.walletId)} />
        <MakerFact maker={tradeMaker(history.fills)} flowRunId={tradeFlowRunId(history.fills)} copiedFrom={undefined} />
      </DetailsCard>
      <TradesCard fills={history.fills} earlier={{ trades: earlier, onOpen: actions.onOpenTrade }} />
    </TradeFrame>
  )
}

/** "Who placed it", with a link to the bot's run or the copied trader's page. */
function MakerFact({
  maker,
  flowRunId,
  copiedFrom,
  copiedAddress,
}: {
  maker: TradeMaker
  flowRunId: string | null
  copiedFrom: string | undefined
  copiedAddress?: string
}) {
  const link =
    maker === "bot" && flowRunId ? (
      <a href={botsRecordHref("bots", flowRunId)} className="underline underline-offset-4 hover:text-foreground">
        Bot
      </a>
    ) : maker === "copied" && copiedAddress ? (
      <a href={traderHref(copiedAddress)} className="underline underline-offset-4 hover:text-foreground">
        {copiedFrom}
      </a>
    ) : null
  return (
    <PropertyFact icon={<UserIcon />} label="Placed by" value={link ?? TRADE_MAKER_LABELS[maker]} />
  )
}

/**
 * A grid's settings, as a group at the foot of Summary. No Range, Take profit
 * or Times the whole grid sold (Tyler, 11 Nov 2026: "Remove all these datas
 * ... theyre not useful").
 */
function GridSetup({ grid }: { grid: SmartGrid }) {
  const plan = grid.plan
  return (
    <FigureGroup title="Grid" small>
      <FigureLine label="Direction" value={plan.direction === "short" ? "Sells first" : "Buys first"} />
      <FigureLine label="Levels" value={String(plan.levels.length)} />
      <FigureLine label="Spacing" value={GRID_SPACING_LABELS[plan.spacing]} />
      <FigureLine label="Share of the wallet" value={`${plan.potPct}%`} />
      <FigureLine label="Leverage" value={`${plan.leverage}x`} />
      <FigureLine label="Started" value={formatDateTime(new Date(grid.createdAt))} />
    </FigureGroup>
  )
}

/** A DCA ladder's steps, top to bottom, with whether each has bought. */
function LadderSteps({ ladder }: { ladder: SmartLadder }) {
  const plan = ladder.plan
  const status: Record<string, string> = {
    waiting: "Waiting",
    filled: "Bought",
    sold: "Sold",
    skipped: "Skipped",
    cancelled: "Off",
  }
  return (
    <>
      <FigureGroup title="Setup" small>
        <FigureLine label="Leverage" value={`${plan.leverage}x`} />
        <FigureLine
          label="Take profit"
          value={plan.takeProfit?.pct ? `${plan.takeProfit.pct}%` : "None"}
        />
        <FigureLine label="Started" value={formatDateTime(new Date(ladder.createdAt))} />
      </FigureGroup>
      <ul className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1.5 text-[13px]">
        {plan.rungs.map((rung, index) => (
          <li key={index} className={cn("flex items-baseline gap-2", rung.dead && "opacity-60")}>
            <span className="min-w-0 flex-1 truncate text-foreground/75">
              Step {index + 1} at {formatPrice(rung.px)}
            </span>
            <span className="shrink-0 text-xs text-muted-foreground">{formatUsd(rung.px * rung.sz)}</span>
            <TradeBadge tone={rung.status === "filled" ? "made" : undefined}>{status[rung.status] ?? rung.status}</TradeBadge>
          </li>
        ))}
      </ul>
    </>
  )
}

/**
 * A working grid or ladder's sales. Until the server's full read lands, the
 * finished trades the page already holds on this coin count too
 * (rules/instant-first.md). Once it lands, its fills hold those trades' fills
 * as well, so they are not counted twice.
 */
function useSmartOrderSales(
  order: SmartGrid | SmartLadder | null,
  fills: readonly LiveFill[],
  whole: boolean,
  trades: readonly LiveTrade[]
) {
  return React.useMemo(() => (order ? smartOrderSales(order, fills, whole ? [] : trades) : null), [order, fills, whole, trades])
}

/** Every sale a working grid or ladder has made, from the fills read for it. */
function SalesList({
  sales,
  whole,
  capped,
  failed,
  onRetry,
}: {
  sales: ReturnType<typeof smartOrderSales>
  whole: boolean
  capped: boolean
  failed: boolean
  onRetry: () => void
}) {
  const hiddenPnl = useHiddenPnlClass()
  return (
    <>
      <FigureGroup title="Total">
        <FigureStat
          label={whole ? "Made by every sale" : "Made by the sales so far"}
          value={formatSignedUsd(sales.total)}
          tone={sales.total}
          valueClassName={hiddenPnl}
          note={
            sales.unpriced > 0
              ? `${sales.unpriced} ${sales.unpriced === 1 ? "sale" : "sales"} the exchange gave no figure for are not in this total.`
              : null
          }
        />
      </FigureGroup>
      {failed ? (
        <ErrorRow message="The older sales could not be read. These are only the newest." onRetry={onRetry} className="py-2 text-xs" />
      ) : null}
      {capped ? (
        <p className="text-xs text-muted-foreground">Only the newest 20,000 fills were read, so the oldest sales are not here.</p>
      ) : null}
      {sales.sells.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing sold yet.</p>
      ) : (
        <ul className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1.5 text-[13px]">
          {sales.sells.map((sale) => (
            <li key={sale.fillId} className="flex items-baseline gap-2">
              <span className="min-w-0 flex-1 truncate text-foreground/75">
                {formatDateTime(new Date(sale.at))}
                {sale.level ? <span className="text-muted-foreground"> · {sale.level}</span> : null}
              </span>
              <PnlAmount className={cn("shrink-0 font-medium tabular-nums", sale.money === null ? "text-muted-foreground" : moneyTone(sale.money))}>
                {sale.money === null ? "-" : formatSignedUsd(sale.money)}
              </PnlAmount>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

/** A finished trade's own grid sales, read straight off its fills. */
function FinishedGridSales({
  sales,
}: {
  sales: readonly { fill: LiveFill; trip: NonNullable<ReturnType<ReturnType<typeof gridRoundTrips>["get"]>> }[]
}) {
  const hiddenPnl = useHiddenPnlClass()
  const total = sales.reduce((sum, sale) => sum + sale.trip.money, 0)
  return (
    <>
      <FigureGroup title="Total">
        <FigureStat label="Made by every sale" value={formatSignedUsd(total)} tone={total} valueClassName={hiddenPnl} />
      </FigureGroup>
      <ul className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1.5 text-[13px]">
        {sales.map(({ fill, trip }) => (
          <li key={fill.fillId} className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate text-foreground/75">
              {formatDateTime(new Date(fill.at))}
              {trip.name ? <span className="text-muted-foreground"> · {trip.name}</span> : null}
            </span>
            <PnlAmount className={cn("shrink-0 font-medium tabular-nums", moneyTone(trip.money))}>
              {formatSignedUsd(trip.money)}
            </PnlAmount>
          </li>
        ))}
      </ul>
    </>
  )
}

type FillColumn = "trade" | "date" | "value" | "fee"

const NARROW_HIDDEN = "@max-[18rem]:hidden"
/** "11/10/26" and "9:27 PM" (Tyler, 11 Nov 2026: "Use this format for the date 01/23/26 5:12 AM"). */
const FILL_DAY = new Intl.DateTimeFormat("en-US", { month: "2-digit", day: "2-digit", year: "2-digit" })
const FILL_TIME = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" })

/**
 * Every buy and sell as a table, newest first, the first hundred until asked
 * for all (Tyler, 11 Nov 2026: "revamp the buy and sales card", with a
 * picture). Trade is a green dot for a buy or a red one for a sell and how
 * much of the coin, Date reads "11/10/26 9:27 PM", Value is what the coins
 * cost or fetched, and Fee is grey, blank under a cent. Its text is 10% under
 * the usual 12px (Tyler: "Maybe try resize the font by 10%"). Each heading
 * sorts. The table goes to the block's edges, right under its tabs.
 */
function FillsTable({ fills }: { fills: readonly LiveFill[] }) {
  const [all, setAll] = React.useState(false)
  const table = React.useRef<HTMLDivElement>(null)
  const { sort, direction, toggleSort } = useTableSort<FillColumn>("date", "desc", () => "desc")
  const sorted = React.useMemo(() => {
    const way = direction === "asc" ? 1 : -1
    const key = (fill: LiveFill) =>
      sort === "trade" ? fill.sz : sort === "value" ? Math.abs(fill.px * fill.sz) : sort === "fee" ? fill.fee : fill.at
    return [...fills].sort((left, right) =>
      sort === "trade" && left.side !== right.side
        ? way * (left.side === "buy" ? -1 : 1)
        : way * (key(left) - key(right))
    )
  }, [fills, sort, direction])
  const shown = all ? sorted : sorted.slice(0, FIRST_FILLS)
  const head = (label: string, column: FillColumn, width: string, right = false) => (
    <TableHead className={cn(width, "px-1", right && "text-right", column === "fee" && NARROW_HIDDEN)}>
      <TableSortButton
        active={sort === column}
        direction={direction}
        onClick={() => toggleSort(column)}
        className={cn("gap-0.5 whitespace-nowrap text-[0.675rem] sm:text-[0.675rem]", right && "ml-auto")}
      >
        {label}
      </TableSortButton>
    </TableHead>
  )
  return (
    <>
      {fills.length === 0 ? (
        <p className="text-sm text-muted-foreground">No fills on hand for this trade.</p>
      ) : (
        // In a panel under 18rem wide Fee drops out, or every cell was cut short.
        <div
          ref={table}
          className="@container -mx-4 -mt-3 -mb-4 [&_thead_tr]:bg-transparent"
        >
          <Table className="table-fixed text-[0.675rem] [&_td]:overflow-hidden [&_td]:text-ellipsis [&_td:first-child]:pl-4 [&_td:last-child]:pr-4 [&_th]:overflow-hidden [&_th:first-child]:pl-4 [&_th:last-child]:pr-4 [&_tbody_tr:first-child_td]:pt-2 [&_tbody_tr:last-child_td]:pb-2">
            <TableHeader>
              <TableRow>
                {/* Widths per panel width: all four from 18rem, Fee gone
                    under it, and under 13rem the size too, so the dot, the
                    day and the money still fit a 12% panel uncut. */}
                {head("Trade", "trade", "w-[26%] @max-[18rem]:w-[30%] @max-[13rem]:w-[18%]")}
                {head("Date", "date", "w-[34%] @max-[18rem]:w-[38%] @max-[13rem]:w-[44%]")}
                {head("Value", "value", "w-[20%] @max-[18rem]:w-[32%] @max-[13rem]:w-[38%]", true)}
                {head("Fee", "fee", "w-[20%]", true)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((fill) => {
                const at = new Date(fill.at)
                return (
                  <TableRow key={fill.fillId} className="border-0 hover:bg-transparent">
                    <TableCell className="py-1.5 pr-1">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span
                          role="img"
                          aria-label={fill.side === "buy" ? "Buy" : "Sell"}
                          className={cn("size-2 shrink-0 rounded-full", fill.side === "buy" ? "bg-emerald-500" : "bg-red-500")}
                        />
                        <span className="min-w-0 truncate font-mono text-[0.675rem] tabular-nums @max-[13rem]:hidden">{formatSize(fill.sz)}</span>
                      </span>
                    </TableCell>
                    <TableCell className="px-1 py-1.5 text-[0.675rem] whitespace-normal">
                      {/* One line where it fits; the time wraps under the day where it does not. */}
                      <span className="whitespace-nowrap">{FILL_DAY.format(at)}</span>{" "}
                      <span className="whitespace-nowrap">{FILL_TIME.format(at)}</span>
                    </TableCell>
                    <TableCell className="px-1 py-1.5 text-right font-mono text-[0.675rem] tabular-nums">
                      {formatUsd(Math.abs(fill.px * fill.sz))}
                    </TableCell>
                    <TableCell className={cn("py-1.5 pl-1 text-right font-mono text-[0.675rem] text-muted-foreground tabular-nums", NARROW_HIDDEN)}>
                      {/* Nothing under a cent (Tyler, 11 Nov 2026: "remove the under 0.01 label"). */}
                      {Math.abs(fill.fee) < 0.005 ? null : formatFeeUsd(fill.fee)}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}
      {fills.length > FIRST_FILLS ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="justify-self-start"
          onClick={() => {
            // Folding a long list would leave the reader far below it.
            if (all) bringTopBack(table.current)
            setAll(!all)
          }}
        >
          {all ? "Show fewer" : `Show all ${fills.length.toLocaleString()}`}
        </Button>
      ) : null}
    </>
  )
}

const MONEY_CHART: ChartConfig = { total: { label: "Total", color: "var(--foreground)" } }

/** What the coin's earlier trades add up to over time, then each one. */
function EarlierTrades({ trades: earlier, onOpen }: { trades: readonly LiveTrade[]; onOpen: (trade: LiveTrade) => void }) {
  const hiddenPnl = useHiddenPnlClass()
  const [all, setAll] = React.useState(false)
  const list = React.useRef<HTMLUListElement>(null)
  const total = earlier.reduce((sum, trade) => sum + trade.pnl, 0)
  const line = React.useMemo(
    () =>
      [...earlier].reverse().reduce<{ at: number; total: number }[]>(
        (points, trade) => {
          points.push({ at: trade.closedAt, total: (points.at(-1)?.total ?? 0) + trade.pnl })
          return points
        },
        []
      ),
    [earlier]
  )
  return (
    <>
      {earlier.length === 0 ? (
        <p className="text-sm text-muted-foreground">No earlier trades on this coin.</p>
      ) : (
        <>
          <FigureGroup title="All of them">
            <FigureStat label="Made / lost" value={formatSignedUsd(total)} tone={total} valueClassName={hiddenPnl} />
            <FigureLine
              label="Made money"
              value={`${earlier.filter((trade) => trade.pnl > 0).length} of ${earlier.length}`}
            />
          </FigureGroup>
          {line.length > 1 ? (
            <ChartContainer config={MONEY_CHART} className={cn("aspect-auto h-20 w-full", hiddenPnl)} aria-label="Money from these trades added up, oldest to newest">
              <AreaChart data={line} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                <YAxis hide domain={["dataMin", "dataMax"]} />
                <ReferenceLine y={0} stroke="var(--muted-foreground)" strokeOpacity={0.5} strokeDasharray="4 4" />
                <Area
                  type="linear"
                  dataKey="total"
                  isAnimationActive={false}
                  stroke="var(--color-total)"
                  strokeWidth={1.5}
                  fill="var(--color-total)"
                  fillOpacity={0.06}
                />
              </AreaChart>
            </ChartContainer>
          ) : null}
          <ul ref={list} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-0.5 text-[13px]">
            {(all ? earlier : earlier.slice(0, FIRST_EARLIER)).map((trade) => (
              <li key={trade.id}>
                <button
                  type="button"
                  className="flex w-full items-baseline gap-2 rounded-md px-1 py-1 text-left hover:bg-muted"
                  onClick={() => onOpen(trade)}
                >
                  <span className="min-w-0 flex-1 truncate text-foreground/75">
                    {formatDateTime(new Date(trade.closedAt))}
                    <span className="text-muted-foreground"> · {trade.direction === "long" ? "Long" : "Short"}</span>
                  </span>
                  <PnlAmount className={cn("shrink-0 font-medium tabular-nums", moneyTone(trade.pnl))}>
                    {formatSignedUsd(trade.pnl)}
                  </PnlAmount>
                </button>
              </li>
            ))}
          </ul>
          {earlier.length > FIRST_EARLIER ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="justify-self-start"
              onClick={() => {
                if (all) bringTopBack(list.current)
                setAll(!all)
              }}
            >
              {all ? "Show fewer" : `Show all ${earlier.length.toLocaleString()}`}
            </Button>
          ) : null}
        </>
      )}
    </>
  )
}
