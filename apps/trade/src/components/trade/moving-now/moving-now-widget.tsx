import * as React from "react"

import { DashboardCardHeader } from "@/components/shared/dashboard-card-header"
import { Button } from "@/components/ui/button"
import { CardTitle } from "@/components/ui/card"
import { TableSurface } from "@/components/ui/table"
import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"
import { BARE_TABLE } from "@/components/trade/trade-table"
import { LoadingRow } from "@/components/ui/loading-row"
import {
  loadMovingNow,
  type MovingNowOpening,
  type MovingNowVenue,
} from "@/lib/api/trade/moving-now"
import { marketChartHref } from "@/lib/protocols/contracts"
import { formatChange, formatCompactUsd } from "@/lib/trade/format"
import { marketHistory } from "@/lib/trade/live-market"
import { moneyTone } from "@/lib/trade/money-tone"
import { StreamedVenue } from "./streamed-venue"
import {
  useMovingNowClock,
  useMovingNowLive,
  useMovingNowVenues,
} from "./use-moving-now"

export function MovingNowWidget({
  className,
  bare = false,
}: {
  className?: string
  /**
   * Drawn inside the Trade dashboard's widget card, which holds the title,
   * the count and the ⋮: no frame of its own, and no title row.
   */
  bare?: boolean
}) {
  const [opening, setOpening] = React.useState<MovingNowOpening | null>(null)
  const [failed, setFailed] = React.useState(false)
  const [attempt, setAttempt] = React.useState(0)
  React.useEffect(() => {
    let alive = true
    void loadMovingNow()
      .then((answer) => {
        if (alive) setOpening(answer)
      })
      .catch(() => {
        if (alive) setFailed(true)
      })
    return () => {
      alive = false
    }
  }, [attempt])
  return (
    <TableSurface className={cn("flex min-h-0 flex-col", className, bare && BARE_TABLE)}>
      {bare ? null : (
        <DashboardCardHeader>
          <CardTitle>Moving now</CardTitle>
        </DashboardCardHeader>
      )}
      <ScrollArea className="min-h-0 flex-1">
        <div className="p-3">
          {opening ? (
            <MovingNowList opening={opening} />
          ) : failed ? (
            <p>
              Markets could not load.{" "}
              <Button
                variant="ghost"
                onClick={() => {
                  setFailed(false)
                  setAttempt((value) => value + 1)
                }}
              >
                Try again
              </Button>
            </p>
          ) : (
            <LoadingRow label="Reading the market list" />
          )}
        </div>
      </ScrollArea>
    </TableSurface>
  )
}

/** The most dollars traded in the last full minute first. */
function busiestRows(venues: readonly MovingNowVenue[], now: number) {
  return venues
    .flatMap((venue) =>
      (venue.catalog?.rows ?? []).flatMap((row) => {
        const minute = marketHistory.window(row.key, now, 60)
        return minute
          ? [
              {
                key: row.key,
                name: `${row.symbol} · ${venue.protocolLabel}`,
                href: marketChartHref(row.key),
                minute,
              },
            ]
          : []
      })
    )
    .sort(
      (a, b) =>
        b.minute.traded - a.minute.traded || a.key.localeCompare(b.key)
    )
    .slice(0, 10)
}

function MovingNowList({ opening }: { opening: MovingNowOpening }) {
  const now = useMovingNowClock()
  const { venues, accept, retry, retrying, pending } =
    useMovingNowVenues(opening)
  useMovingNowLive(venues, retry)
  const rows = busiestRows(venues, now)
  return (
    <>
      {opening.venues.map((venue) => (
        <StreamedVenue key={venue.protocol} venue={venue} accept={accept} />
      ))}
      {rows.length ? (
        <ol className="grid gap-2">
          {rows.map((row) => (
            <li
              key={row.key}
              className="flex items-center justify-between gap-2 text-sm"
            >
              {row.href ? (
                <a className="truncate hover:underline" href={row.href}>
                  {row.name}
                </a>
              ) : (
                <span className="truncate">{row.name}</span>
              )}
              <span className="whitespace-nowrap tabular-nums">
                {formatCompactUsd(row.minute.traded)} est.{" "}
                <span className={moneyTone(row.minute.fraction)}>
                  {formatChange(row.minute.fraction)}
                </span>
              </span>
            </li>
          ))}
        </ol>
      ) : pending ? (
        <LoadingRow label="Reading the market list" />
      ) : (
        <p className="text-sm text-muted-foreground">
          Waiting for one uninterrupted minute of live figures.
        </p>
      )}
      {venues
        .filter((venue) => venue.message)
        .map((venue) => (
          <p key={venue.protocol} className="text-sm">
            {venue.protocolLabel} did not answer.{" "}
            <Button
              variant="ghost"
              aria-busy={retrying.has(venue.protocol)}
              aria-label={`Try ${venue.protocolLabel} again`}
              onClick={() => void retry(venue.protocol)}
            >
              Try again
            </Button>
          </p>
        ))}
    </>
  )
}
