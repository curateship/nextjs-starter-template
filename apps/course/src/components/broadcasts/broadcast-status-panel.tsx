import * as React from "react"
import { PauseIcon, PlayIcon } from "lucide-react"

import {
  EngagementRates,
  ProgressBar,
  RecentSends,
  Stat,
  StatTiles,
} from "@/components/broadcasts/send-summary-parts"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import {
  getBroadcastErrorMessage,
  loadBroadcastDeliveries,
  loadBroadcastStats,
  pauseBroadcastSend,
  resumeBroadcastSend,
  type BroadcastDetail,
  type BroadcastStats,
  type BroadcastStatus,
} from "@/lib/api/email/broadcasts"
import { nextBatchTime } from "@/lib/broadcasts/drip"
import { formatCount } from "@/lib/format/format-number"
import { formatDateTime } from "@/lib/format/format-time"
import { useRecentSends } from "@/lib/hooks/use-recent-sends"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const STATUS_LABELS: Record<BroadcastStatus, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  sending: "Sending",
  paused: "Paused",
  sent: "Sent",
}

/**
 * Where a newsletter has got to, drawn above its email in the right panel
 * once it has started going out: sending, paused or sent. Never drawn for a
 * draft or a scheduled newsletter, so it has no "not sent yet" state.
 *
 * The subject and its state sit on top with Pause or Resume beside them, then
 * how many went out and when the next batch goes, the bar, four counts, and
 * the addresses it went to, newest first, under the day they went.
 */
export function BroadcastStatusPanel({
  broadcast,
  segmentNames,
  onUpdated,
}: {
  broadcast: BroadcastDetail
  /** Every saved segment's name by id, so an audience can be named, not hinted at. */
  segmentNames: Record<string, string>
  onUpdated: (detail: BroadcastDetail) => void
}) {
  const [statusBusy, setStatusBusy] = React.useState(false)

  const remaining = Math.max(
    0,
    broadcast.totalRecipients - broadcast.totalSent - broadcast.totalFailed
  )
  // Read the newest page again whenever the counts move, which is the signal
  // that another batch went out.
  const sentSoFar = broadcast.totalSent + broadcast.totalFailed
  const sends = useRecentSends(
    (options) => loadBroadcastDeliveries(broadcast.id, options),
    getBroadcastErrorMessage,
    `${broadcast.id}:${sentSoFar}`
  )
  const [stats, setStats] = React.useState<BroadcastStats | null>(null)
  React.useEffect(() => {
    let cancelled = false
    // The opens, clicks and each day's count, read with the list. A failed
    // read leaves them out rather than showing numbers that are wrong.
    loadBroadcastStats(broadcast.id)
      .then((next) => {
        if (!cancelled) setStats(next)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [broadcast.id, sentSoFar])

  const toggleStatus = async () => {
    setStatusBusy(true)
    try {
      const detail =
        broadcast.status === "sending"
          ? await pauseBroadcastSend(broadcast.id)
          : await resumeBroadcastSend(broadcast.id)
      onUpdated(detail)
    } catch (statusError) {
      showErrorToast(getBroadcastErrorMessage(statusError))
    } finally {
      setStatusBusy(false)
    }
  }

  const canToggle = broadcast.status === "sending" || broadcast.status === "paused"
  const toggleLabel = broadcast.status === "sending" ? "Pause sending" : "Resume sending"

  return (
    // The email's scroll area scrolls it, so it has no scroll box of its own.
    // Every grid's one column may shrink below its longest word, so a long
    // address truncates instead of pushing the panel wider.
    <div className="@container">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-4">
        {sends.error ? <ErrorRow message={sends.error} /> : null}

        <div className="flex items-start gap-3">
          <div className="grid min-w-0 flex-1 gap-0.5">
            <h3 className="truncate text-sm font-semibold">
              {broadcast.subject || broadcast.name}
            </h3>
            <p className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
              <span
                className={cn("size-1.5 shrink-0 rounded-full", STATUS_DOT[broadcast.status])}
                aria-hidden
              />
              <span className="truncate">
                {STATUS_LABELS[broadcast.status]} · {audienceName(broadcast.audienceFilter, segmentNames)}
              </span>
            </p>
          </div>
          {canToggle ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-lg"
                  aria-label={toggleLabel}
                  disabled={statusBusy}
                  onClick={() => void toggleStatus()}
                >
                  {broadcast.status === "sending" ? (
                    <PauseIcon className="size-4" />
                  ) : (
                    <PlayIcon className="size-4" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>{toggleLabel}</TooltipContent>
            </Tooltip>
          ) : null}
        </div>

        {broadcast.pausedReason ? (
          <p className="text-xs text-muted-foreground">{broadcast.pausedReason}</p>
        ) : null}

        <SendProgress broadcast={broadcast} />
        <StatTiles>
          <Stat label="Failed" value={broadcast.totalFailed} />
          <Stat label="Remaining" value={remaining} />
          <Stat label="Total" value={broadcast.totalRecipients} />
          <Stat label="Batch" value={broadcast.batchesSent} />
        </StatTiles>
        <EngagementRates
          sent={stats?.sent ?? 0}
          rates={
            stats && [
              { label: "Open", count: stats.opened, tone: "default" },
              { label: "Click", count: stats.clicked, tone: "positive" },
              { label: "Bounce", count: stats.bounced, tone: "warning" },
            ]
          }
        />
      </div>

      <RecentSends
        deliveries={sends.deliveries}
        sentByDay={stats?.sentByDay ?? null}
        hasMore={sends.hasMore}
        loadingMore={sends.loadingMore}
        onLoadMore={() => void sends.loadMore()}
      />
    </div>
  )
}

/** How far a send has got: "6,959 of 15,060 sent", one line saying when, and the bar. */
function SendProgress({ broadcast }: { broadcast: BroadcastDetail }) {
  // Only while it is actually sending: a paused newsletter has a stale next
  // time on it, and promising a batch that is not coming is worse than silence.
  const nextBatch =
    broadcast.status === "sending" ? nextBatchTime(broadcast.next_batch_at) : null
  const timing = nextBatch
    ? { label: "Next batch", value: nextBatch }
    : broadcast.status === "sent" && broadcast.sent_at
      ? { label: "Finished", value: formatDateTime(broadcast.sent_at) }
      : null

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-1 text-xs text-muted-foreground">
        <p>
          <span className="font-semibold text-foreground tabular-nums">
            {formatCount(broadcast.totalSent)}
          </span>{" "}
          of {formatCount(broadcast.totalRecipients)} sent
        </p>
        {timing ? (
          <p>
            {timing.label} <span className="font-medium text-foreground">{timing.value}</span>
          </p>
        ) : null}
      </div>
      <ProgressBar
        sent={broadcast.totalSent}
        failed={broadcast.totalFailed}
        total={broadcast.totalRecipients}
      />
    </div>
  )
}

/**
 * Who it goes to, as short as the line under the subject allows: the segment's
 * own name ("VIP"), the tags, or everyone.
 */
function audienceName(
  filter: BroadcastDetail["audienceFilter"],
  segmentNames: Record<string, string>
) {
  switch (filter.kind) {
    case "all":
      return "Everyone subscribed"
    case "tags":
      return filter.tags.join(", ")
    case "segment":
      return segmentNames[filter.segmentId] ?? "A deleted segment"
  }
}

/** The dot beside the status: green while it goes out, red when paused. */
const STATUS_DOT: Record<BroadcastStatus, string> = {
  draft: "bg-muted-foreground/50",
  scheduled: "bg-muted-foreground/50",
  sending: "bg-emerald-500 dark:bg-emerald-400",
  paused: "bg-destructive",
  sent: "bg-emerald-500 dark:bg-emerald-400",
}
