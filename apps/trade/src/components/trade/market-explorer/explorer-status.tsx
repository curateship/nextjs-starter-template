import { Loader2Icon } from "lucide-react"

import { MinimumVolume } from "@/components/trade/minimum-volume"
import { Button } from "@/components/ui/button"
import type { ExplorerVenue } from "@/lib/api/trade/market-explorer"
import { getLiveAdapter } from "@/lib/protocols/live-registry"
import type { ProtocolId } from "@/lib/protocols/contracts"
import { liveVenueStatus } from "@/lib/trade/live-market"
import { MADE_MONEY, WARNING } from "@/lib/trade/money-tone"
import { cn } from "@/lib/utils"

function venueFreshness(venue: ExplorerVenue, now: number) {
  const catalog = venue.catalog
  if (!catalog) return "unavailable"
  if (getLiveAdapter(catalog.protocol)?.watchFigures) {
    const status = liveVenueStatus(catalog, now)
    return status === "stale" ? "reconnecting" : status
  }
  return catalog.priceRefresh
    ? `${catalog.priceRefresh.everyMs / 1000} sec`
    : "1 min"
}

/**
 * Inside View's Status card: how many markets are listed and why some are not,
 * the volume setting that hides them, and how each exchange is answering.
 */
export function ExplorerStatus({
  count,
  hidden,
  notes,
  minimumVolume,
  onMinimumVolumeSaved,
  venues,
  now,
  retrying,
  retry,
}: {
  count: number
  /** Markets under the account's minimum daily volume. */
  hidden: number
  /** Anything else worth saying, one sentence each. */
  notes: string[]
  minimumVolume: number
  onMinimumVolumeSaved: (minimumVolumeUsd: number) => void
  venues: readonly ExplorerVenue[]
  now: number
  retrying: ReadonlySet<ProtocolId>
  retry: (protocol: ProtocolId) => void
}) {
  return (
    <>
      <div className="grid gap-1 text-sm" aria-live="polite">
        <p className="tabular-nums">
          {count.toLocaleString()} markets
          {hidden > 0
            ? ` · ${hidden.toLocaleString()} hidden by volume setting`
            : ""}
        </p>
        {notes.map((note) => (
          <p key={note} className="text-xs text-muted-foreground">
            {note}
          </p>
        ))}
      </div>
      <div className="grid gap-2">
        <MinimumVolume saved={minimumVolume} onSaved={onMinimumVolumeSaved} />
        <p className="text-xs text-muted-foreground">
          This also hides markets on the Trade dashboard.
        </p>
      </div>
      <ul className="grid gap-2" aria-label="Market feeds">
        {venues.map((venue) => {
          const freshness = venueFreshness(venue, now)
          return (
            <li key={venue.protocol} className="grid gap-1 text-sm">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className={cn(
                    "size-1.5 shrink-0 rounded-full bg-current",
                    venue.message
                      ? "text-destructive"
                      : ["connecting", "reconnecting"].includes(freshness)
                        ? WARNING
                        : MADE_MONEY
                  )}
                />
                <span className="min-w-0 flex-1 truncate">
                  {venue.protocolLabel}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {freshness}
                </span>
              </div>
              {venue.message ? (
                <div className="flex items-center gap-2 pl-3.5">
                  <p className="min-w-0 flex-1 text-xs text-destructive">
                    {venue.message}
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    aria-busy={retrying.has(venue.protocol)}
                    aria-label={`Try ${venue.protocolLabel} again`}
                    onClick={() => retry(venue.protocol)}
                  >
                    {retrying.has(venue.protocol) ? (
                      <Loader2Icon className="animate-spin" />
                    ) : null}
                    Try again
                  </Button>
                </div>
              ) : venue.catalog?.priceRefresh ? (
                <p className="pl-3.5 text-xs text-muted-foreground">
                  Prices refresh for the busiest{" "}
                  {venue.catalog.priceRefresh.mostMarkets} markets.
                </p>
              ) : null}
            </li>
          )
        })}
      </ul>
    </>
  )
}
