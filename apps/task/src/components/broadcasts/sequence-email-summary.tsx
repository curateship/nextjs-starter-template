import * as React from "react"

import {
  EngagementRates,
  ProgressBar,
  RecentSends,
  Stat,
  StatTiles,
} from "@/components/broadcasts/send-summary-parts"
import { ErrorRow } from "@/components/ui/error-row"
import {
  getSequenceErrorMessage,
  loadSequenceEmailDeliveries,
  loadSequenceEmailSentByDay,
} from "@/lib/api/email/sequences"
import { formatCount } from "@/lib/format/format-number"
import { useRecentSends } from "@/lib/hooks/use-recent-sends"
import type { SequenceEmailStats } from "@/server/email/sequence-stats"

/**
 * Where one email of a sequence has got to, drawn above it in the right panel
 * as a newsletter's send summary is (Tyler, 12 Dec 2026: "each individual
 * email should have its stats block too like the broadcast stats").
 *
 * The subject on top with the sequence and when the email goes, then how many
 * it went to out of everyone in the sequence, the bar, three counts, the
 * rates, and the addresses it went to, newest first, under the day they went.
 * A sequence has no on switch, so there is no Pause or Resume.
 */
export function SequenceEmailSummary({
  sequenceId,
  sequenceName,
  emailId,
  subject,
  when,
  stats,
  people,
}: {
  sequenceId: string
  sequenceName: string
  emailId: string
  subject: string
  /** When it goes, as the email's header says it: "Right away", "3 days later". */
  when: string
  stats: SequenceEmailStats
  /** Everyone started on the sequence, test runs left out. */
  people: number
}) {
  const sends = useRecentSends(
    (options) => loadSequenceEmailDeliveries(sequenceId, emailId, options),
    getSequenceErrorMessage,
    `${sequenceId}:${emailId}`
  )
  // Each day's count for the headings over Recent sends. A failed read leaves
  // the headings without counts rather than showing numbers that are wrong.
  const [sentByDay, setSentByDay] = React.useState<Record<string, number> | null>(null)
  React.useEffect(() => {
    let cancelled = false
    loadSequenceEmailSentByDay(sequenceId, emailId)
      .then((next) => {
        if (!cancelled) setSentByDay(next)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [sequenceId, emailId])

  return (
    // The email's scroll area scrolls it, so it has no scroll box of its own.
    // Every grid's one column may shrink below its longest word, so a long
    // address truncates instead of pushing the panel wider.
    <div className="@container">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-4">
        {sends.error ? <ErrorRow message={sends.error} /> : null}

        <div className="grid min-w-0 gap-0.5">
          <h3 className="truncate text-sm font-semibold">{subject.trim() || "No subject yet"}</h3>
          <p className="truncate text-xs text-muted-foreground">
            {sequenceName} · {when}
          </p>
        </div>

        {/* Out of everyone in the sequence: the one total an email of it has,
            since people join at any time and some stop before they reach it. */}
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
          <p className="text-xs text-muted-foreground">
            Sent to{" "}
            <span className="font-semibold text-foreground tabular-nums">{formatCount(stats.sent)}</span>{" "}
            of {formatCount(people)} people in the sequence
          </p>
          <ProgressBar sent={stats.sent} failed={stats.failed} total={Math.max(people, stats.sent + stats.failed)} />
        </div>
        <StatTiles>
          <Stat label="Failed" value={stats.failed} />
          <Stat label="Waiting" value={stats.waiting} />
          <Stat label="People" value={people} />
        </StatTiles>
        <EngagementRates
          sent={stats.sent}
          rates={[
            { label: "Open", count: stats.opened, tone: "default" },
            { label: "Click", count: stats.clicked, tone: "positive" },
            { label: "Bounce", count: stats.bounced, tone: "warning" },
            { label: "Unsub", count: stats.unsubscribed, tone: "critical" },
          ]}
        />
      </div>

      <RecentSends
        deliveries={sends.deliveries}
        sentByDay={sentByDay}
        hasMore={sends.hasMore}
        loadingMore={sends.loadingMore}
        onLoadMore={() => void sends.loadMore()}
      />
    </div>
  )
}
