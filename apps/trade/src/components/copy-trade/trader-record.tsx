import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { ArrowLeftIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import type { CopyTradeSectionProps } from "@/components/copy-trade/copy-trade-dashboard"
import { TraderTradeChart } from "@/components/copy-trade/trader-chart"
import { TraderPanel } from "@/components/copy-trade/trader-panel"
import { READING_LINES, TraderTrades } from "@/components/copy-trade/trader-trades"
import { useTraderReading } from "@/components/copy-trade/use-trader"
import { DashboardCardHeader, dashboardCardHeadingClassName } from "@/components/shared/dashboard-card-header"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { getCopyTradeErrorMessage, loadTradeOf } from "@/lib/api/trade/copy-trade"
import { traderFiltersOf, type CopyTradeSearch } from "@/lib/copy-trade/copy-trade-search"
import { DEFAULT_TRADER_PERIOD } from "@/lib/copy-trade/rules"
import { tradePercent, type TraderList } from "@/lib/copy-trade/trader"
import { marketSymbolOf, shortAddress, traderName } from "@/lib/copy-trade/trader-names"
import { useLoad } from "@/lib/hooks/use-load"
import { formatChange } from "@/lib/trade/format"
import { moneyTone } from "@/lib/trade/money-tone"
import { cn } from "@/lib/utils"

/**
 * A trader opened in the middle: every finished trade, and one of them on its
 * coin's chart. Opening it reads the wallet's trades from Hyperliquid, as far
 * back as they are kept, and Trade keeps them from then on.
 */
export function TraderRecord({
  address,
  list,
  search,
  headingEnd,
  frame,
  go,
}: { address: string; list: TraderList } & CopyTradeSectionProps) {
  const router = useRouter()
  const refresh = React.useCallback(() => router.invalidate(), [router])
  const reading = useTraderReading(address)
  const known = list.rows.find((row) => row.address === address)
  const name = known ? traderName(known) : shortAddress(address)
  const tab = search.tab === "chart" ? "chart" : "trades"
  const change = (values: Partial<CopyTradeSearch>, how?: { push?: boolean }) => go({ ...search, ...values }, how)
  const openTrader = (other: string) =>
    change({ open: other, full: true, tab: undefined, trade: undefined }, { push: true })

  // The chart with no trade picked draws the newest one.
  const picked = tab === "chart" ? (search.trade ?? "newest") : null
  const opened = useLoad(
    async () =>
      picked ? { picked, found: await loadTradeOf(address, search.trade ?? null) } : null,
    getCopyTradeErrorMessage,
    { keys: [address, picked, reading.finished] }
  )
  const answered = picked !== null && opened.data?.picked === picked
  const shown = answered ? (opened.data?.found ?? null) : null
  const percent = shown ? tradePercent(shown.trade) : null

  return frame({
    ids: [address],
    openId: address,
    header: (
      <DashboardCardHeader className="gap-2">
        <PanelReopenButton side="left" label="Show the page" />
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Back to the traders"
          onClick={() => change({ full: undefined, tab: undefined, trade: undefined }, { push: true })}
        >
          <ArrowLeftIcon className="size-4" />
        </Button>
        <h2 className={cn(dashboardCardHeadingClassName, "min-w-0 shrink truncate")}>{name}</h2>
        <DashboardTabs
          className="flex-none"
          value={tab}
          onValueChange={(value) => change({ tab: value === "chart" ? "chart" : undefined })}
          tabs={[
            { value: "trades", label: "Trades" },
            { value: "chart", label: "Chart" },
          ]}
        />
        <div className="ml-auto flex min-w-0 shrink-0 items-center gap-1">
          {tab === "chart" && shown ? (
            <>
              <span className="hidden truncate pr-1 text-sm text-muted-foreground @3xl:inline">
                {`${marketSymbolOf(shown.trade.marketId)} ${shown.trade.direction} `}
                {percent === null ? null : (
                  <span className={moneyTone(shown.trade.pnl)}>{formatChange(percent / 100)}</span>
                )}
              </span>
              <StepButton label="Trade before this one" to={shown.older} onStep={(trade) => change({ trade })}>
                <ChevronLeftIcon className="size-4" />
              </StepButton>
              <StepButton label="Trade after this one" to={shown.newer} onStep={(trade) => change({ trade })}>
                <ChevronRightIcon className="size-4" />
              </StepButton>
            </>
          ) : tab === "trades" && reading.state === "reading" ? (
            <span role="status" className="hidden text-xs text-muted-foreground @3xl:inline">
              Reading trades from Hyperliquid
            </span>
          ) : null}
          {headingEnd}
        </div>
      </DashboardCardHeader>
    ),
    middle:
      tab === "trades" ? (
        <TraderTrades
          address={address}
          reading={reading.state}
          finished={reading.finished}
          onReadAgain={reading.again}
          openTradeId={search.trade}
          onOpenTrade={(trade) => change({ tab: "chart", trade }, { push: true })}
        />
      ) : shown ? (
        <TraderTradeChart key={shown.trade.id} trade={shown.trade} />
      ) : opened.error ? (
        <ErrorRow message={opened.error} onRetry={opened.retry} />
      ) : !answered ? (
        <LoadingRow label="Reading the trade" />
      ) : reading.state === "no-room" || reading.state === "failed" ? (
        <ErrorRow message={READING_LINES[reading.state]} onRetry={reading.again} />
      ) : (
        <p className="p-6 text-center text-sm text-muted-foreground">
          {reading.state === "reading"
            ? READING_LINES.reading
            : "No finished trade to draw in what Hyperliquid keeps of this wallet."}
        </p>
      ),
    right: {
      label: "Trader",
      content: (
        <TraderPanel
          address={address}
          period={traderFiltersOf(search).period ?? DEFAULT_TRADER_PERIOD}
          refreshes={`${reading.finished}`}
          folders={list.folders}
          onChanged={refresh}
          onOpenTrader={openTrader}
          onOpenCopy={(id) => go({ view: "copying", open: id, full: true }, { push: true })}
        />
      ),
    },
  })
}

function StepButton({
  label,
  to,
  onStep,
  children,
}: {
  label: string
  to: string | null
  onStep: (trade: string) => void
  children: React.ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          disabled={to === null}
          onClick={() => to && onStep(to)}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
