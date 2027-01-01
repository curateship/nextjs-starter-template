import * as React from "react"
import { ChartCandlestickIcon, ListIcon } from "lucide-react"

import { BigWindow } from "@/components/shared/big-window"
import type { RecordStatus } from "@/components/shared/record-status"
import { PnlAmount } from "@/components/trade/pnl-amount"
import { Button } from "@/components/ui/button"
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { MADE_MONEY_DOT } from "@/lib/trade/money-tone"
import { cn } from "@/lib/utils"

/** One line of the window's list. */
export type WindowTrade = {
  id: string
  coin: string
  /** Null for a Journal row whose start was never seen. */
  direction: "long" | "short" | null
  /** Under the coin: when it was, and whose where the list holds several people's. */
  line: string
  result: { words: string; tone?: string } | null
  status: RecordStatus
}

/** How a trade stands, by what it made. Null is one nobody can count yet. */
export function tradeStatus(made: number | null, open = false): RecordStatus {
  if (open) return { label: "Still open", dot: "bg-muted-foreground" }
  if (made === null || made === 0) return { label: "Closed", dot: "bg-muted-foreground" }
  return made > 0 ? { label: "Made money", dot: MADE_MONEY_DOT } : { label: "Lost money", dot: "bg-destructive" }
}

/** A chart is read once the arrow keys have rested on a trade this long. */
const REST_MS = 180

/** Where the arrow keys already mean something. */
const TYPES = "input, textarea, select, [contenteditable=true], [role=combobox], [role=slider]"

/**
 * A trade in the big window (Tyler, 1 Jan 2027: "clicking on a trade open a
 * modal like this ... with trade list on the left and chart on the right").
 *
 * - **Left:** the list the click came from, in the same order. A click or the
 *   up and down keys pick another trade.
 * - **Right:** `children` for the picked one: its figures in a line, then its
 *   chart.
 * - **On a phone** it shows one of the two, and a button in the header swaps
 *   them.
 */
export function TradeWindow({
  trades,
  picked,
  onPick,
  onClose,
  line,
  unlisted = "Trade",
  after,
  ownMoney = false,
  headerEnd,
  children,
}: {
  trades: readonly WindowTrade[]
  /** The open trade's id, or null while the window is shut. */
  picked: string | null
  onPick: (id: string) => void
  onClose: () => void
  /** Under the title: whose trades these are. */
  line: string
  /** The title of a trade the list hasn't got, as one opened from a link can be. */
  unlisted?: string
  /** Under the list: Load more. */
  after?: React.ReactNode
  /** These are the reader's own results, which Hide P&L blurs. */
  ownMoney?: boolean
  headerEnd?: React.ReactNode
  children: (id: string) => React.ReactNode
}) {
  const open = picked !== null
  // The last trade stays drawn while the window fades away.
  const [last, setLast] = React.useState(picked)
  if (picked !== null && picked !== last) setLast(picked)
  const [listShows, setListShows] = React.useState(false)
  if (!open && listShows) setListShows(false)
  const shown = useRested(picked ?? last, open)
  const trade = trades.find((one) => one.id === shown)
  const list = React.useRef<HTMLUListElement>(null)
  const row = () => list.current?.querySelector<HTMLElement>('[aria-current="true"]')

  React.useEffect(() => {
    const now = row()
    now?.scrollIntoView?.({ block: "nearest" })
    if (list.current?.contains(document.activeElement)) now?.focus({ preventScroll: true })
  }, [picked])

  return (
    <BigWindow
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={trade ? [trade.coin, trade.direction].filter(Boolean).join(" ") : unlisted}
      status={trade?.status}
      line={line}
      headerEnd={
        <>
          {headerEnd}
          <Button type="button" variant="outline" size="sm" className="@3xl:hidden" onClick={() => setListShows(!listShows)}>
            {listShows ? <ChartCandlestickIcon /> : <ListIcon />}
            {listShows ? "Chart" : "Trades"}
          </Button>
        </>
      }
      narrowShows={listShows ? "left" : "middle"}
      // The picked trade takes the keyboard, where the list is in sight.
      onOpenAutoFocus={(event) => {
        const now = row()
        if (!now?.offsetParent) return
        event.preventDefault()
        now.focus()
      }}
      onKeyDown={(event) => {
        const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0
        if (!step || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
        if (event.target instanceof Element && event.target.closest(TYPES)) return
        event.preventDefault()
        const next = trades[trades.findIndex((one) => one.id === picked) + step]
        if (next) onPick(next.id)
      }}
      left={{
        label: "Trades",
        content: (
          <ScrollArea className="min-h-0 flex-1">
            <ul ref={list} className="grid grid-cols-[minmax(0,1fr)] gap-0.5 p-2">
              {trades.map((one) => (
                <WindowRow
                  key={one.id}
                  trade={one}
                  open={one.id === picked}
                  ownMoney={ownMoney}
                  onPick={() => {
                    setListShows(false)
                    onPick(one.id)
                  }}
                />
              ))}
            </ul>
            {after ? <div className="grid justify-items-center pb-3">{after}</div> : null}
          </ScrollArea>
        ),
      }}
    >
      {shown === null ? null : children(shown)}
    </BigWindow>
  )
}

/** The id it is given, once that has stopped changing. The first one after opening comes at once. */
function useRested(id: string | null, open: boolean): string | null {
  const [rested, setRested] = React.useState({ id, open })
  if (open !== rested.open) setRested({ id, open })
  React.useEffect(() => {
    if (rested.id === id) return
    const timer = window.setTimeout(() => setRested({ id, open }), REST_MS)
    return () => window.clearTimeout(timer)
  }, [id, open, rested.id])
  return rested.id
}

function WindowRow({
  trade,
  open,
  ownMoney,
  onPick,
}: {
  trade: WindowTrade
  open: boolean
  ownMoney: boolean
  onPick: () => void
}) {
  const side = trade.direction === null ? null : trade.direction === "long" ? "Long" : "Short"
  return (
    // A Journal can hold thousands of trades: the ones out of sight are not laid out.
    <li className="[contain-intrinsic-size:auto_3.25rem] [content-visibility:auto]">
      <button
        type="button"
        aria-current={open ? "true" : undefined}
        tabIndex={open ? 0 : -1}
        onClick={onPick}
        className={cn(
          "grid w-full min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 rounded-lg px-2.5 py-1.5 text-left text-sm",
          open ? "bg-muted" : "hover:bg-muted/60",
          focusRingInset
        )}
      >
        <span aria-hidden className={cn("size-1.5 rounded-full", trade.status.dot)} />
        <span className="truncate">
          <span className="font-medium">{trade.coin}</span>
          {side ? <span className="text-muted-foreground">{` ${side}`}</span> : null}
        </span>
        {trade.result ? <Made own={ownMoney} {...trade.result} /> : <span />}
        <span className="col-span-2 col-start-2 truncate text-xs text-muted-foreground">{trade.line}</span>
      </button>
    </li>
  )
}

function Made({ own, words, tone }: { own: boolean; words: string; tone?: string }) {
  const className = cn("tabular-nums", tone)
  return own ? <PnlAmount className={className}>{words}</PnlAmount> : <span className={className}>{words}</span>
}

export type WindowFigure = { label: string; value: string; tone?: string; hideable?: boolean }

/** The picked trade's figures in one line, and its chart under them. */
export function TradeWindowBody({
  figures,
  note,
  children,
}: {
  figures: readonly WindowFigure[]
  /** Why something about it is missing. */
  note?: string | null
  children: React.ReactNode
}) {
  return (
    <>
      <ScrollArea className="shrink-0 border-b">
        <dl className="flex w-max items-center gap-x-5 px-5 py-2.5 text-sm whitespace-nowrap">
          {figures.map(({ label, value, tone, hideable }) => (
            <div key={label} className="flex items-baseline gap-1.5">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-medium">
                <Made own={hideable === true} words={value} tone={tone} />
              </dd>
            </div>
          ))}
        </dl>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
      {note ? (
        <p role="status" className="shrink-0 border-b px-5 py-2 text-sm text-muted-foreground">
          {note}
        </p>
      ) : null}
      <div className="relative flex min-h-0 flex-1 flex-col">{children}</div>
    </>
  )
}

/** In the chart's place while it is read. */
export function ChartWait({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      className="h-full min-h-0 w-full flex-1 bg-muted/30 motion-safe:animate-pulse motion-reduce:bg-muted/20"
    />
  )
}
