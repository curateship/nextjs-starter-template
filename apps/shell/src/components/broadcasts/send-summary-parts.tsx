import * as React from "react"

import { LoadMoreButton } from "@/components/shared/load-more-button"
import { Meter, type MeterProps } from "@/components/ui/meter"
import type { BroadcastDeliveryItem } from "@/lib/api/email/broadcasts"
import { sequenceRate } from "@/lib/broadcasts/sequence-progress"
import { formatCount } from "@/lib/format/format-number"
import { formatClockTime, formatMonthDay } from "@/lib/format/format-time"
import { cn } from "@/lib/utils"

/**
 * The pieces of a send summary, shared by a newsletter's
 * (`BroadcastStatusPanel`) and a sequence email's (`SequenceEmailSummary`)
 * so the two read alike: the tiles, the sent bar, the rate bars and the
 * Recent sends list under its day headings.
 */

/**
 * Recent sends: the addresses under the day they went, each day with how many
 * went that whole day, not just the rows loaded so far (Tyler, 10 Dec 2026:
 * "The dates should be to the left ... and show how many it sent on that
 * date"). A failed send has its reason on a line of its own.
 */
export function RecentSends({
  deliveries,
  sentByDay,
  hasMore,
  loadingMore,
  onLoadMore,
}: {
  deliveries: BroadcastDeliveryItem[]
  /** Null until read, and then the day headings carry no count. */
  sentByDay: Record<string, number> | null
  hasMore: boolean
  loadingMore: boolean
  onLoadMore: () => void
}) {
  if (deliveries.length === 0) return null
  const groups = groupByDay(deliveries)
  return (
    <div className="flex flex-col gap-1 border-t p-4">
      <h4 className="text-[0.6875rem] font-medium tracking-wide text-muted-foreground uppercase">
        Recent sends
      </h4>
      {groups.map((group) => (
        <section key={group.key} className="flex flex-col gap-1 pt-2" aria-label={`Sent ${group.label}`}>
          <div className="flex items-center gap-1.5 text-[0.6875rem] font-medium tracking-wide text-muted-foreground uppercase">
            <span className="text-foreground">{group.label}</span>
            {sentByDay?.[group.key] !== undefined ? (
              <span className="tabular-nums">· {formatCount(sentByDay[group.key])} sent</span>
            ) : null}
          </div>
          <ul className="flex flex-col">
            {group.rows.map((delivery) => (
              <li key={delivery.id} className="grid grid-cols-[minmax(0,1fr)] py-1.5 text-xs">
                <div className="flex items-center gap-2.5">
                  <span
                    className={cn(
                      "size-1.5 shrink-0 rounded-full",
                      delivery.status === "sent" ? "bg-emerald-500 dark:bg-emerald-400" : "bg-destructive"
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
        <LoadMoreButton className="mt-1 self-start" loading={loadingMore} onClick={onLoadMore} />
      ) : null}
    </div>
  )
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

export type EngagementRate = { label: string; count: number; tone: MeterProps["tone"] }

/**
 * Open, Click and the rest, each out of the emails that went, drawn as the
 * sequence Statistics card draws them ("48%" opened means 48 of every 100
 * sent). Opens are a hidden image, so a mail client that blocks pictures
 * leaves an email that was read counted as unopened. `rates` is null while
 * the numbers load, and every share then reads "-".
 */
export function EngagementRates({ sent, rates }: { sent: number; rates: EngagementRate[] | null }) {
  const known = rates !== null
  const shown: EngagementRate[] =
    rates ?? [
      { label: "Open", count: 0, tone: "default" },
      { label: "Click", count: 0, tone: "positive" },
      { label: "Bounce", count: 0, tone: "warning" },
    ]
  return (
    // The count beside each share shows only when the panel has room for it.
    <dl className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2 @[15rem]:grid-cols-[auto_minmax(0,1fr)_auto_auto] @[15rem]:gap-x-3">
      {shown.map((rate) => (
        <React.Fragment key={rate.label}>
          <dt className="text-xs text-muted-foreground">{rate.label}</dt>
          <Meter value={sent ? rate.count : 0} max={sent || 1} tone={rate.tone} label={rate.label} />
          <dd className="hidden text-right text-xs text-muted-foreground tabular-nums @[15rem]:block">
            {known ? formatCount(rate.count) : null}
          </dd>
          <dd
            className={cn(
              "w-9 text-right text-xs font-semibold tabular-nums",
              !known && "text-muted-foreground"
            )}
          >
            {known ? sequenceRate(rate.count, sent) : "-"}
          </dd>
        </React.Fragment>
      ))}
    </dl>
  )
}

/**
 * The count tiles, four across when there is room, two by two or one under
 * another in a narrow panel, so "Remaining" and "15,060" always fit whole.
 */
export function StatTiles({ children }: { children: React.ReactNode }) {
  return <dl className="grid grid-cols-[repeat(auto-fit,minmax(4.5rem,1fr))] gap-1.5">{children}</dl>
}

export function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md bg-muted/60 px-2.5 py-2 whitespace-nowrap">
      <dt className="text-[0.6875rem] text-muted-foreground">{label}</dt>
      <dd className="text-sm font-semibold tabular-nums">{formatCount(value)}</dd>
    </div>
  )
}

/** The sent bar: green for what went, red after it for what did not. */
export function ProgressBar({ sent, failed, total }: { sent: number; failed: number; total: number }) {
  const safeTotal = Math.max(total, 1)
  const sentWidth = Math.min(100, (sent / safeTotal) * 100)
  const failedWidth = Math.min(100 - sentWidth, (failed / safeTotal) * 100)

  return (
    <div
      className="flex h-2 w-full overflow-hidden rounded-full bg-muted"
      role="img"
      aria-label={`${sent} of ${total} sent, ${failed} did not go through`}
    >
      <div className="bg-emerald-500 dark:bg-emerald-400" style={{ width: `${sentWidth}%` }} />
      <div className="bg-destructive" style={{ width: `${failedWidth}%` }} />
    </div>
  )
}
