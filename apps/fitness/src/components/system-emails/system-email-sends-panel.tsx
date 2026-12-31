import * as React from "react"

import { LoadMoreButton } from "@/components/shared/load-more-button"
import { ErrorRow } from "@/components/ui/error-row"
import { InlineError } from "@/components/ui/inline-error"
import { LoadingRow } from "@/components/ui/loading-row"
import {
  getSystemEmailErrorMessage,
  loadSystemEmailSends,
  type SystemEmailSendItem,
} from "@/lib/api/email/system-emails"
import type { SystemEmailKind } from "@/lib/system-emails/kinds"
import { formatDateTime, formatRecentDay } from "@/lib/format/format-time"
import { cn } from "@/lib/utils"

const PAGE_SIZE = 25

/**
 * Who has actually been sent one of the app's own emails, newest first, for
 * the Sends group of its Details. It is read when it is first drawn, so a
 * folded group reads nothing.
 *
 * There is no progress bar and no pause button, because nobody sends one of
 * these: the app does, whenever somebody registers or forgets a password. So
 * the only question worth answering is "did it go out, and to whom".
 */
export function SystemEmailSends({
  kind,
  /** Bumped after a test send, which is what brings the new row into the list. */
  refreshToken,
}: {
  kind: SystemEmailKind
  refreshToken: number
}) {
  const [sends, setSends] = React.useState<SystemEmailSendItem[]>([])
  const [hasMore, setHasMore] = React.useState(false)
  const [loadingMore, setLoadingMore] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [reloads, setReloads] = React.useState(0)
  const [loadedRequest, setLoadedRequest] = React.useState<string | null>(null)

  const requestKey = `${kind}:${refreshToken}:${reloads}`
  const loading = loadedRequest !== requestKey
  const visibleError = loadedRequest === requestKey ? error : null

  React.useEffect(() => {
    let cancelled = false
    loadSystemEmailSends(kind, { limit: PAGE_SIZE })
      .then((page) => {
        if (cancelled) return
        setSends(page.sends)
        setHasMore(page.hasMore)
        setError(null)
      })
      .catch((loadError) => {
        if (cancelled) return
        setError(getSystemEmailErrorMessage(loadError))
      })
      .finally(() => {
        if (!cancelled) setLoadedRequest(requestKey)
      })
    return () => {
      cancelled = true
    }
  }, [kind, requestKey])

  const loadMore = async () => {
    if (loadingMore || !hasMore) return
    setLoadingMore(true)
    try {
      const page = await loadSystemEmailSends(kind, {
        limit: PAGE_SIZE,
        offset: sends.length,
      })
      setSends((current) => [...current, ...page.sends])
      setHasMore(page.hasMore)
      setError(null)
    } catch (loadError) {
      setError(getSystemEmailErrorMessage(loadError))
    } finally {
      setLoadingMore(false)
    }
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      {visibleError ? (
        <ErrorRow
          message={visibleError}
          onRetry={() => {
            setError(null)
            setReloads((count) => count + 1)
          }}
        />
      ) : null}

      {loading && sends.length === 0 ? (
        <LoadingRow label="Loading recent sends…" />
      ) : !visibleError && sends.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nobody has been sent this yet.</p>
      ) : null}

      {sends.length > 0 ? (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-2.5">
          {sends.map((send) => (
            <li key={send.id} className="grid grid-cols-[minmax(0,1fr)] gap-0.5 text-sm">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    send.status === "sent" ? "bg-emerald-500 dark:bg-emerald-400" : "bg-destructive"
                  )}
                  aria-hidden
                />
                <span className="min-w-0 flex-1 truncate">{send.toEmail}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{formatRecentDay(send.created_at)}</span>
              </div>
              {/* The time still shows on a failure. "It did not work" is only
                  half the answer; "at 2pm, and here is why" is the other half. */}
              {send.status === "failed" ? (
                <InlineError className="pl-3.5">
                  {formatDateTime(send.created_at)}: {send.error ?? "Did not go through"}
                </InlineError>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {hasMore ? (
        <LoadMoreButton className="justify-self-start" loading={loadingMore} onClick={() => void loadMore()} />
      ) : null}
    </div>
  )
}
