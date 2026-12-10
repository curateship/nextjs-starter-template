import * as React from "react"
import { PauseIcon, PlayIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { LoadMoreButton } from "@/components/shared/load-more-button"
import { ErrorRow } from "@/components/ui/error-row"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import {
  getBroadcastErrorMessage,
  loadBroadcastDeliveries,
  loadBroadcastStats,
  pauseBroadcastSend,
  resumeBroadcastSend,
  type BroadcastDeliveryItem,
  type BroadcastDetail,
  type BroadcastStats,
  type BroadcastStatus,
} from "@/lib/api/email/broadcasts"
import { Meter, type MeterProps } from "@/components/ui/meter"
import { sequenceRate } from "@/lib/broadcasts/sequence-progress"
import { appendOlderPage, mergeNewestPage } from "@/lib/broadcasts/delivery-list"
import { nextBatchTime } from "@/lib/broadcasts/drip"
import { formatClockTime, formatDateTime, formatMonthDay } from "@/lib/format/format-time"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const DELIVERY_PAGE_SIZE = 25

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
  // The rows shown and whether older ones are left, kept together so a fresh
  // first page can be laid over what Load more already brought in.
  const [list, setList] = React.useState<{ rows: BroadcastDeliveryItem[]; hasMore: boolean }>({
    rows: [],
    hasMore: false,
  })
  const deliveries = list.rows
  const hasMore = list.hasMore
  const [loadingMore, setLoadingMore] = React.useState(false)
  const [statusBusy, setStatusBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const remaining = Math.max(
    0,
    broadcast.totalRecipients - broadcast.totalSent - broadcast.totalFailed
  )
  // Read the newest page again whenever the counts move, which is the signal
  // that another batch went out. The list is newest first, so the new rows go
  // on top and every row Load more already brought in stays where it was.
  const sentSoFar = broadcast.totalSent + broadcast.totalFailed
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
    loadBroadcastDeliveries(broadcast.id, { limit: DELIVERY_PAGE_SIZE })
      .then((page) => {
        if (cancelled) return
        setList((current) => mergeNewestPage(current, page))
        setError(null)
      })
      .catch((loadError) => {
        if (cancelled) return
        setError(getBroadcastErrorMessage(loadError))
      })
    return () => {
      cancelled = true
    }
  }, [broadcast.id, sentSoFar])

  const loadMore = async () => {
    if (loadingMore || !hasMore) return
    setLoadingMore(true)
    try {
      const page = await loadBroadcastDeliveries(broadcast.id, {
        limit: DELIVERY_PAGE_SIZE,
        offset: deliveries.length,
      })
      setList((current) => appendOlderPage(current, page))
      setError(null)
    } catch (loadError) {
      setError(getBroadcastErrorMessage(loadError))
    } finally {
      setLoadingMore(false)
    }
  }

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
  const groups = groupByDay(deliveries)

  return (
    // The email's scroll area scrolls it, so it has no scroll box of its own.
    // Every grid's one column may shrink below its longest word, so a long
    // address truncates instead of pushing the panel wider.
    <div className="@container">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-4">
        {error ? <ErrorRow message={error} /> : null}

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
        {/* Four across when there is room, two by two or one under another
            in a narrow panel, so "Remaining" and "15,060" always fit whole. */}
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(4.5rem,1fr))] gap-1.5">
          <Stat label="Failed" value={broadcast.totalFailed} />
          <Stat label="Remaining" value={remaining} />
          <Stat label="Total" value={broadcast.totalRecipients} />
          <Stat label="Batch" value={broadcast.batchesSent} />
        </dl>
        <EngagementRates stats={stats} />
      </div>

      {deliveries.length > 0 ? (
        <div className="flex flex-col gap-1 border-t p-4">
          <h4 className="text-[0.6875rem] font-medium tracking-wide text-muted-foreground uppercase">
            Recent sends
          </h4>
          {groups.map((group) => (
            <section key={group.key} className="flex flex-col gap-1 pt-2" aria-label={`Sent ${group.label}`}>
              {/* The day on the left with how many went that whole day, not
                  just the rows loaded so far (Tyler, 10 Dec 2026: "The dates
                  should be to the left ... and show how many it sent on that
                  date"). */}
              <div className="flex items-center gap-1.5 text-[0.6875rem] font-medium tracking-wide text-muted-foreground uppercase">
                <span className="text-foreground">{group.label}</span>
                {stats?.sentByDay[group.key] !== undefined ? (
                  <span className="tabular-nums">· {NUMBER.format(stats.sentByDay[group.key])} sent</span>
                ) : null}
              </div>
              <ul className="flex flex-col">
                {group.rows.map((delivery) => (
                  <li key={delivery.id} className="grid grid-cols-[minmax(0,1fr)] py-1.5 text-xs">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={cn(
                          "size-1.5 shrink-0 rounded-full",
                          delivery.status === "sent"
                            ? "bg-emerald-500 dark:bg-emerald-400"
                            : "bg-destructive"
                        )}
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1 truncate">{delivery.toEmail}</span>
                      <span className="shrink-0 text-muted-foreground tabular-nums">
                        {formatClockTime(delivery.created_at)}
                      </span>
                    </div>
                    {delivery.status === "failed" ? (
                      // The reason gets a line of its own, whole, under the address.
                      <p className="pl-4 text-[0.6875rem] text-destructive">
                        {delivery.error ?? "Did not go through"}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {hasMore ? (
            <LoadMoreButton
              className="mt-1 self-start"
              loading={loadingMore}
              onClick={() => void loadMore()}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

const NUMBER = new Intl.NumberFormat("en-US")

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
            {NUMBER.format(broadcast.totalSent)}
          </span>{" "}
          of {NUMBER.format(broadcast.totalRecipients)} sent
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

/**
 * The rows cut into days, newest first. Each row shows only its clock time, so
 * the day sits above the rows it covers; a list that runs past midnight gets a
 * second heading rather than two rows that both read 10:17 AM.
 */
function groupByDay(rows: BroadcastDeliveryItem[]) {
  const groups: { key: string; label: string; rows: BroadcastDeliveryItem[] }[] = []
  for (const row of rows) {
    const key = localDayKey(row.created_at)
    const last = groups[groups.length - 1]
    if (last && last.key === key) last.rows.push(row)
    else groups.push({ key, label: formatMonthDay(row.created_at), rows: [row] })
  }
  return groups
}

/** "2026-12-10" for the day in this browser's timezone, as `sentByDay` keys it. */
function localDayKey(value: string) {
  const at = new Date(value)
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`
}

/**
 * Open, Click and Bounce, each out of the emails that went, drawn as the
 * sequence Statistics card draws them so the two read alike ("48%" opened
 * means 48 of every 100 sent). Opens are a hidden image, so a mail client
 * that blocks pictures leaves an email that was read counted as unopened.
 */
function EngagementRates({ stats }: { stats: BroadcastStats | null }) {
  const sent = stats?.sent ?? 0
  const rates: { label: string; count: number; tone: MeterProps["tone"] }[] = [
    { label: "Open", count: stats?.opened ?? 0, tone: "default" },
    { label: "Click", count: stats?.clicked ?? 0, tone: "positive" },
    { label: "Bounce", count: stats?.bounced ?? 0, tone: "warning" },
  ]
  return (
    // The count beside each share shows only when the panel has room for it.
    <dl className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2 @[15rem]:grid-cols-[auto_minmax(0,1fr)_auto_auto] @[15rem]:gap-x-3">
      {rates.map((rate) => (
        <React.Fragment key={rate.label}>
          <dt className="text-xs text-muted-foreground">{rate.label}</dt>
          <Meter value={sent ? rate.count : 0} max={sent || 1} tone={rate.tone} label={rate.label} />
          <dd className="hidden text-right text-xs text-muted-foreground tabular-nums @[15rem]:block">
            {stats ? NUMBER.format(rate.count) : null}
          </dd>
          <dd
            className={cn(
              "w-9 text-right text-xs font-semibold tabular-nums",
              !stats && "text-muted-foreground"
            )}
          >
            {stats ? sequenceRate(rate.count, sent) : "-"}
          </dd>
        </React.Fragment>
      ))}
    </dl>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md bg-muted/60 px-2.5 py-2 whitespace-nowrap">
      <dt className="text-[0.6875rem] text-muted-foreground">{label}</dt>
      <dd className="text-sm font-semibold tabular-nums">{NUMBER.format(value)}</dd>
    </div>
  )
}

function ProgressBar({
  sent,
  failed,
  total,
}: {
  sent: number
  failed: number
  total: number
}) {
  const safeTotal = Math.max(total, 1)
  const sentWidth = Math.min(100, (sent / safeTotal) * 100)
  const failedWidth = Math.min(100 - sentWidth, (failed / safeTotal) * 100)

  return (
    <div
      className="flex h-2 w-full overflow-hidden rounded-full bg-muted"
      role="img"
      aria-label={`${sent} of ${total} sent, ${failed} did not go through`}
    >
      <div
        className="bg-emerald-500 dark:bg-emerald-400"
        style={{ width: `${sentWidth}%` }}
      />
      <div className="bg-destructive" style={{ width: `${failedWidth}%` }} />
    </div>
  )
}
