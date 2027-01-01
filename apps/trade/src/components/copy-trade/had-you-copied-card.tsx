import * as React from "react"
import { BanIcon, CircleDollarSignIcon, HistoryIcon, ListChecksIcon, PercentIcon } from "lucide-react"

import type { useTraderCopies } from "@/components/copy-trade/use-trader-copies"
import { PanelCard } from "@/components/shared/panel-card"
import { BesideDollars, ShortChange } from "@/components/copy-trade/short-figure"
import { PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { ErrorRow } from "@/components/ui/error-row"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { awayText } from "@/lib/copy-trade/sort-copies"
import { formatWholeUsd } from "@/lib/trade/format"
import { moneyTone } from "@/lib/trade/money-tone"
import { cn } from "@/lib/utils"

/**
 * "If you had copied": the trader's last 30 days put through the same rules a
 * copy follows. It says what it can't know, because it always looks a little
 * better than the real thing.
 */
export function HadYouCopiedCard({ copies: read }: { copies: ReturnType<typeof useTraderCopies> }) {
  const id = React.useId()
  const { copies, error, retry, typed, onType } = read
  const had = copies?.had ?? null
  return (
    <PanelCard
      storageId="copy-trade-trader-had"
      icon={<HistoryIcon />}
      title="If you had copied"
      meta="last 30 days"
      tip="Your other choices come from the trade rules new copies start with, in the left ⋮. A size in percent counts as the dollars here. It can't know how much leverage the trader used or how busy a coin was, so it skips nothing for those."
    >
      {copies === null ? (
        error ? (
          <ErrorRow message={error} onRetry={retry} />
        ) : (
          <LoadingRow label="Working it out" />
        )
      ) : had === null ? (
        <p className="text-sm text-muted-foreground">
          Trade has not read this trader's trades one by one. Open the trader in the middle to read them.
        </p>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor={id} className="min-w-0 font-normal">
              Dollars per trade
            </Label>
            <Input
              id={id}
              inputMode="decimal"
              autoComplete="off"
              className="h-8 w-28 min-w-16 shrink text-right"
              value={typed}
              onChange={(event) => onType(event.target.value)}
            />
          </div>
          <PropertyRows>
            <PropertyFact
              icon={<PercentIcon />}
              label="You would have made"
              value={
                <span className="flex min-w-0 items-center gap-1.5 truncate">
                  <ShortChange percent={had.made} className={cn("shrink-0", moneyTone(had.made))} />
                  <BesideDollars value={had.madeUsd} />
                </span>
              }
            />
            <PropertyFact
              icon={<CircleDollarSignIcon />}
              label="Of the most at once"
              value={formatWholeUsd(had.maxOpenUsd)}
            />
            <PropertyFact icon={<ListChecksIcon />} label="Trades copied" value={had.copied.toLocaleString("en-US")} />
            <PropertyFact icon={<BanIcon />} label="Trades skipped" value={had.skipped.toLocaleString("en-US")} />
          </PropertyRows>
          <p className="text-xs text-muted-foreground">
            {had.priceAway === null
              ? "With Hyperliquid's fee taken off. A copy fills later than the trader, so the real result is usually lower."
              : `With Hyperliquid's fee taken off, and each price ${awayText(had.priceAway)} from the trader's, as your copies of them really filled.`}
          </p>
        </div>
      )}
    </PanelCard>
  )
}
