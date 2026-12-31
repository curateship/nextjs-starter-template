import * as React from "react"
import { BarChart3Icon } from "lucide-react"

import { PanelCard } from "@/components/shared/panel-card"
import { ErrorRow } from "@/components/ui/error-row"
import { Meter, type MeterProps } from "@/components/ui/meter"
import { getSequenceErrorMessage, loadSequenceStats } from "@/lib/api/email/sequences"
import { sequenceRate } from "@/lib/broadcasts/sequence-progress"
import { cn } from "@/lib/utils"
import type { SequenceStats } from "@/server/email/sequence-stats"

/**
 * A sequence's numbers, read once when its panel opens (Tyler, 22 Nov 2026:
 * "there's no statistics at all or any sort of progression indicators").
 * `stats` is null while loading and after a failed read. A failed read hands
 * back its reason and a way to read again, so the card can say so instead of
 * sitting on empty tiles.
 */
export function useSequenceStats(sequenceId: string) {
  const [attempt, setAttempt] = React.useState(0)
  // What was read is kept with the read it answers, so an answer for another
  // sequence, or for a read since tried again, is never drawn.
  const key = `${sequenceId}:${attempt}`
  const [read, setRead] = React.useState<{ key: string; stats: SequenceStats | null; error: string | null } | null>(
    null
  )
  React.useEffect(() => {
    let live = true
    loadSequenceStats(sequenceId)
      .then((stats) => live && setRead({ key, stats, error: null }))
      .catch((failure) => live && setRead({ key, stats: null, error: getSequenceErrorMessage(failure) }))
    return () => {
      live = false
    }
  }, [sequenceId, key])
  const current = read?.key === key ? read : null
  const reload = React.useCallback(() => setAttempt((count) => count + 1), [])
  return { stats: current?.stats ?? null, error: current?.error ?? null, reload }
}

/**
 * The first card, drawn to Tyler's design (23 Nov 2026, "redesign stats
 * card"): two tiles for People and Finished, then one bar per rate. Rates are
 * out of the emails that went, so "48%" opened means 48 of every 100 sent.
 */
export function SequenceStatsCard({
  stats,
  error,
  onRetry,
}: {
  stats: SequenceStats | null
  /** Why the numbers could not be read. Null while loading and once read. */
  error: string | null
  onRetry: () => void
}) {
  const sent = stats?.totals.sent ?? 0
  const people = stats?.people ?? 0
  const finished = stats?.finished ?? 0
  const rates: { label: string; count: number; tone: MeterProps["tone"] }[] = [
    { label: "Open", count: stats?.totals.opened ?? 0, tone: "default" },
    { label: "Click", count: stats?.totals.clicked ?? 0, tone: "positive" },
    { label: "Bounce", count: stats?.totals.bounced ?? 0, tone: "warning" },
    { label: "Unsub", count: stats?.totals.unsubscribed ?? 0, tone: "critical" },
  ]
  const number = (value: number) => (stats ? value.toLocaleString("en-US") : "-")
  if (error) {
    return (
      <PanelCard icon={<BarChart3Icon />} storageId="crm-sequence-stats" title="Statistics">
        <ErrorRow message={error} onRetry={onRetry} className="py-4" />
      </PanelCard>
    )
  }
  return (
    <PanelCard icon={<BarChart3Icon />} storageId="crm-sequence-stats" title="Statistics">
      <div className="grid gap-4">
        <div className="grid grid-cols-2 gap-2">
          <div className="grid content-start gap-0.5 rounded-lg bg-muted/60 p-3">
            <span className="text-xs text-muted-foreground">People</span>
            <span className="text-2xl font-semibold tabular-nums">{number(people)}</span>
            <span className="text-xs text-muted-foreground">enrolled</span>
          </div>
          <div className="grid content-start gap-0.5 rounded-lg bg-muted/60 p-3">
            <span className="text-xs text-muted-foreground">Finished</span>
            <span className="flex min-w-0 items-baseline gap-1 overflow-hidden whitespace-nowrap">
              <span className="text-2xl font-semibold tabular-nums">{number(finished)}</span>
              <span className="min-w-0 truncate text-xs tabular-nums text-muted-foreground">/{number(people)}</span>
            </span>
            <Meter
              value={finished}
              max={people}
              label="Finished"
              valueText={`${finished} of ${people} finished`}
              className="mt-1.5 bg-background"
            />
          </div>
        </div>
        <dl className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-2.5">
          {rates.map((rate) => (
            <React.Fragment key={rate.label}>
              <dt className="text-sm text-muted-foreground">{rate.label}</dt>
              <Meter value={sent ? rate.count : 0} max={sent || 1} tone={rate.tone} label={rate.label} />
              <dd className={cn("text-right text-sm font-semibold tabular-nums", !stats && "text-muted-foreground")}>
                {stats ? sequenceRate(rate.count, sent) : "-"}
              </dd>
            </React.Fragment>
          ))}
        </dl>
      </div>
    </PanelCard>
  )
}
