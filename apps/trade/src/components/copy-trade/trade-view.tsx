import * as React from "react"

import { BacktestFocusLayer } from "@/components/backtest/backtest-focus-layer"
import { BacktestMarksLayer, type ChartFillMark } from "@/components/backtest/backtest-marks-layer"
import { READING_LINES } from "@/components/copy-trade/trader-trades"
import { useTraderReading } from "@/components/copy-trade/use-trader"
import { ChartWait, TradeWindowBody, type WindowFigure } from "@/components/trade/trade-window/trade-window"
import { TradeWindowChart } from "@/components/trade/trade-window/trade-window-chart"
import { ErrorRow } from "@/components/ui/error-row"
import { getCopyTradeErrorMessage, loadCandlesOf, loadTradeOf, loadTradeOfAMove } from "@/lib/api/trade/copy-trade"
import type { CopiedTrade } from "@/lib/copy-trade/copies"
import { awayText, speedText } from "@/lib/copy-trade/sort-copies"
import { tradePercent, type ChartedTrade } from "@/lib/copy-trade/trader"
import type { LatestMove } from "@/lib/copy-trade/trader-moves"
import { marketSymbolOf } from "@/lib/copy-trade/trader-names"
import { formatDateTime, formatDuration } from "@/lib/format/format-time"
import { useLoad } from "@/lib/hooks/use-load"
import { formatChange, formatPrice, formatWholeUsd } from "@/lib/trade/format"
import { moneyTone } from "@/lib/trade/money-tone"
import { tradeTime } from "@/lib/trade/trade-time"

/** What the big window shows for one of Copy trade's trades: a trader's, a copy's, or one behind Latest trades. */

const madeFigure = (label: string, percent: number | null): WindowFigure => ({
  label,
  value: percent === null ? "Not known" : formatChange(percent / 100),
  tone: percent === null ? undefined : moneyTone(percent),
})

const timeFigures = ({ openedAt, closedAt }: { openedAt: number; closedAt: number | null }): WindowFigure[] => [
  { label: "Opened", value: tradeTime(openedAt) },
  // When it closed is on its line in the list.
  closedAt === null
    ? { label: "Closed", value: "Still open" }
    : { label: "Held", value: formatDuration(closedAt - openedAt) },
]

type Drawn = {
  marketId: string
  openedAt: number
  closedAt: number | null
  entryPx: number
  exitPx: number | null
  /** Above nothing when it made money, which colours the line from in to out. */
  made: number | null
}

/** A trade on Hyperliquid: an arrow for each order, and a dotted line from in to out. */
function TradeOrdersChart({ trade, marks }: { trade: Drawn; marks: readonly ChartFillMark[] }) {
  const trip = {
    n: 1,
    entryAt: trade.openedAt,
    entryPx: trade.entryPx,
    exitAt: trade.closedAt,
    exitPx: trade.exitPx,
    pnl: trade.made ?? 0,
  }
  return (
    <TradeWindowChart
      coin={marketSymbolOf(trade.marketId)}
      openedAt={trade.openedAt}
      closedAt={trade.closedAt}
      load={(span) => loadCandlesOf({ marketId: trade.marketId, ...span })}
      describeError={getCopyTradeErrorMessage}
    >
      {(surface) => (
        <>
          <BacktestMarksLayer surface={surface} fills={marks} />
          <BacktestFocusLayer surface={surface} trades={[trip]} focus={[trip]} />
        </>
      )}
    </TradeWindowChart>
  )
}

const markOf = (
  order: { side: "buy" | "sell"; px: number; sz: number; at: number },
  ...more: string[]
): ChartFillMark => ({
  at: order.at,
  side: order.side,
  px: order.px,
  sz: order.sz,
  label: `${order.side === "buy" ? "Bought" : "Sold"} ${formatWholeUsd(order.px * order.sz)} at ${formatPrice(order.px)}`,
  detail: [formatDateTime(new Date(order.at)), ...more],
})

function ChartedTradeView({ trade }: { trade: ChartedTrade }) {
  const marks = React.useMemo(() => trade.orders.map((order) => markOf(order)), [trade.orders])
  const open = trade.closedAt === null
  return (
    <TradeWindowBody
      figures={[
        ...(trade.pnl === null ? [] : [madeFigure("Made / lost", tradePercent({ pnl: trade.pnl, usd: trade.usd }))]),
        ...timeFigures(trade),
        { label: "In at", value: formatPrice(trade.entryPx) },
        ...(open || trade.exitPx === null ? [] : [{ label: "Out at", value: formatPrice(trade.exitPx) }]),
        { label: "Size", value: formatWholeUsd(trade.usd) },
      ]}
    >
      <TradeOrdersChart trade={{ ...trade, made: trade.pnl }} marks={marks} />
    </TradeWindowBody>
  )
}

/** A finished trade out of a trader's list. Give it the trade's id as its `key`. */
export function TraderTradeView({ address, id }: { address: string; id: string }) {
  const { data, error, retry } = useLoad(
    async () => ({ trade: await loadTradeOf(address, id) }),
    getCopyTradeErrorMessage
  )
  if (data?.trade) return <ChartedTradeView trade={data.trade} />
  if (data) return <p className="p-6 text-center text-sm text-muted-foreground">Trade no longer keeps this one.</p>
  return error ? <ErrorRow message={error} onRetry={retry} /> : <ChartWait label="Reading the trade" />
}

/** A trade a copy made, beside what the trader got. */
export function CopiedTradeView({ trade }: { trade: CopiedTrade }) {
  const marks = React.useMemo(
    () =>
      trade.orders.map((order) =>
        markOf(
          order,
          ...(order.traderPx === null ? [] : [`The trader ${order.side === "buy" ? "paid" : "got"} ${formatPrice(order.traderPx)}`]),
          ...(order.traderAt === null ? [] : [`${speedText(Math.max(0, order.at - order.traderAt))} after them`])
        )
      ),
    [trade.orders]
  )
  return (
    <TradeWindowBody
      figures={[
        ...(trade.yours === null ? [] : [madeFigure("Yours", trade.yours)]),
        ...(trade.trader === null ? [] : [madeFigure("The trader", trade.trader)]),
        ...(trade.leftCopy
          ? [
              { label: "Opened", value: tradeTime(trade.openedAt) },
              { label: "Closed", value: "Left the copy" },
            ]
          : timeFigures(trade)),
        ...(trade.laterMs === null ? [] : [{ label: "Later by", value: speedText(trade.laterMs) }]),
        ...(trade.priceAway === null ? [] : [{ label: "Price away", value: awayText(trade.priceAway) }]),
      ]}
      note={
        trade.leftCopy
          ? "You closed this one yourself, or stopped the copy and kept it. What it made after that is not in the copy's result."
          : null
      }
    >
      <TradeOrdersChart trade={{ ...trade, made: trade.yours }} marks={marks} />
    </TradeWindowBody>
  )
}

/**
 * The trade a line of Latest trades started or ended. That line holds no
 * prices, so the trade is looked up in what Trade keeps of the trader. The
 * trader is read first when it isn't there. Give it the move's own `key`.
 */
export function MoveTradeView({ move }: { move: LatestMove }) {
  const { data, error, retry } = useLoad(
    async () => ({ trade: await loadTradeOfAMove(move) }),
    getCopyTradeErrorMessage
  )
  if (data?.trade) return <ChartedTradeView trade={data.trade} />
  if (data) return <MoveAfterReading move={move} />
  return error ? <ErrorRow message={error} onRetry={retry} /> : <ChartWait label="Reading the trade" />
}

function MoveAfterReading({ move }: { move: LatestMove }) {
  const reading = useTraderReading(move.address)
  const { data } = useLoad(
    async () => ({ after: reading.finished, trade: reading.finished ? await loadTradeOfAMove(move) : null }),
    getCopyTradeErrorMessage,
    { keys: [reading.finished] }
  )
  if (data?.trade) return <ChartedTradeView trade={data.trade} />
  const looked = reading.state === "read" && data?.after === reading.finished
  return (
    <TradeWindowBody
      figures={[
        ...(move.percent === null ? [] : [madeFigure("Made / lost", move.percent)]),
        { label: move.kind === "opened" ? "Opened" : "Closed", value: tradeTime(move.at) },
      ]}
      note={
        reading.state === "read"
          ? looked
            ? "Hyperliquid's record of this trade has a gap, so its buys and sells can't be marked."
            : null
          : READING_LINES[reading.state]
      }
    >
      <TradeWindowChart
        coin={marketSymbolOf(move.marketId)}
        openedAt={move.at}
        closedAt={move.at}
        load={(span) => loadCandlesOf({ marketId: move.marketId, ...span })}
        describeError={getCopyTradeErrorMessage}
      >
        {() => null}
      </TradeWindowChart>
    </TradeWindowBody>
  )
}
