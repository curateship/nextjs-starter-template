import * as React from "react"

import { JournalMarksLayer } from "@/components/trade/journal-marks-layer"
import {
  tradeStatus,
  TradeWindow,
  TradeWindowBody,
  type WindowFigure,
  type WindowTrade,
} from "@/components/trade/trade-window/trade-window"
import { TradeWindowChart } from "@/components/trade/trade-window/trade-window-chart"
import { getCandlesErrorMessage, loadCandlesAroundTrade } from "@/lib/api/trade/candles"
import { formatDuration } from "@/lib/format/format-time"
import { marketSymbol } from "@/lib/protocols/contracts"
import { formatPrice, formatSignedUsd } from "@/lib/trade/format"
import { tradeEndingLabel, type LiveTrade, type UnmatchedTradeHistory } from "@/lib/trade/live-trades"
import { moneyTone } from "@/lib/trade/money-tone"
import { tradeTime } from "@/lib/trade/trade-time"

type JournalRow = { kind: "trade"; trade: LiveTrade } | { kind: "history"; history: UnmatchedTradeHistory }

const returned = (percent: number) => `${percent >= 0 ? "+" : ""}${percent.toFixed(1)}%`

/** The Journal's own list, in the order its table has, with the picked trade's chart beside it. */
export function JournalWindow({
  ids,
  trades,
  histories,
  walletName,
  picked,
  onPick,
  onClose,
}: {
  /** The table's rows, in its order. */
  ids: readonly string[]
  trades: readonly LiveTrade[]
  histories: readonly UnmatchedTradeHistory[]
  walletName: (walletId: string) => string
  picked: string | null
  onPick: (id: string) => void
  onClose: () => void
}) {
  const open = picked !== null
  const rows = React.useMemo(() => {
    const byId = new Map<string, JournalRow>()
    if (!open) return byId
    for (const trade of trades) byId.set(trade.id, { kind: "trade", trade })
    for (const history of histories) byId.set(history.id, { kind: "history", history })
    return byId
  }, [open, trades, histories])
  const list = React.useMemo(() => ids.flatMap((id) => {
    const row = rows.get(id)
    return row ? listed(id, row) : []
  }), [ids, rows])
  // Kept while the window fades away, when the list above is already empty.
  const now = picked === null ? undefined : rows.get(picked)
  const [last, setLast] = React.useState<JournalRow>()
  if (now && now !== last) setLast(now)
  const wallet = last ? walletName(last.kind === "trade" ? last.trade.walletId : last.history.walletId) : ""
  return (
    <TradeWindow trades={list} picked={picked} onPick={onPick} onClose={onClose} line={`Journal, ${wallet}`} ownMoney>
      {(id) => {
        const row = rows.get(id) ?? last
        if (!row) return null
        return row.kind === "trade" ? (
          <JournalTradeView key={id} trade={row.trade} />
        ) : (
          <HistoryView key={id} history={row.history} />
        )
      }}
    </TradeWindow>
  )
}

function listed(id: string, row: JournalRow): WindowTrade {
  if (row.kind === "trade") {
    const { trade } = row
    return {
      id,
      coin: marketSymbol(trade.marketKey),
      direction: trade.direction,
      line: tradeTime(trade.closedAt),
      result: { words: returned(trade.returnPct), tone: moneyTone(trade.pnl) },
      status: tradeStatus(trade.pnl),
    }
  }
  const { history } = row
  const szi = history.position?.szi ?? 0
  return {
    id,
    coin: marketSymbol(history.marketKey),
    direction: szi === 0 ? null : szi > 0 ? "long" : "short",
    line: tradeTime(history.lastAt),
    result: null,
    status: tradeStatus(null, history.open),
  }
}

function JournalTradeView({ trade }: { trade: LiveTrade }) {
  const figures: WindowFigure[] = [
    { label: "Made / lost", value: `${returned(trade.returnPct)}, ${formatSignedUsd(trade.pnl)}`, tone: moneyTone(trade.pnl), hideable: true },
    { label: "Ended", value: tradeEndingLabel(trade) },
    { label: "Opened", value: tradeTime(trade.openedAt) },
    { label: "Held", value: formatDuration(trade.heldMs) },
    { label: "In at", value: formatPrice(trade.entryPx) },
    { label: "Out at", value: formatPrice(trade.exitPx) },
  ]
  return (
    <TradeWindowBody figures={figures}>
      <TradeWindowChart
        coin={marketSymbol(trade.marketKey)}
        openedAt={trade.openedAt}
        closedAt={trade.closedAt}
        load={(span) => loadCandlesAroundTrade(trade.marketKey, span)}
        describeError={getCandlesErrorMessage}
      >
        {(surface) => (
          <JournalMarksLayer surface={surface} trades={[trade]} fills={[]} focusedTrade={trade} showArrows tradeLimit={null} />
        )}
      </TradeWindowChart>
    </TradeWindowBody>
  )
}

/** Buys and sells whose start or end was never seen: arrows, and no line between them. */
function HistoryView({ history }: { history: UnmatchedTradeHistory }) {
  return (
    <TradeWindowBody
      figures={[
        { label: "First", value: tradeTime(history.firstAt) },
        { label: "Last", value: tradeTime(history.lastAt) },
        { label: "Buys and sells", value: history.fills.length.toLocaleString("en-US") },
      ]}
      note={
        history.open
          ? "Still open. The Journal counts what it made once it closes."
          : "Its start or its end is missing, so what it made can't be counted."
      }
    >
      <TradeWindowChart
        coin={marketSymbol(history.marketKey)}
        openedAt={history.firstAt}
        closedAt={history.open ? null : history.lastAt}
        load={(span) => loadCandlesAroundTrade(history.marketKey, span)}
        describeError={getCandlesErrorMessage}
      >
        {(surface) => (
          <JournalMarksLayer
            surface={surface}
            trades={[]}
            fills={history.fills}
            positions={
              history.position
                ? [{ walletId: history.walletId, marketKey: history.marketKey, szi: history.position.szi }]
                : []
            }
            focusedTrade={null}
            showArrows
            tradeLimit={null}
          />
        )}
      </TradeWindowChart>
    </TradeWindowBody>
  )
}
