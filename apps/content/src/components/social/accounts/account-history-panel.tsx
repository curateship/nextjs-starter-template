import * as React from "react"

import { DetailNote } from "@/components/dashboard-page/detail-rows"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { getBansErrorMessage, loadAccountHistory, type AccountEventView } from "@/lib/api/bans"
import { ACCOUNT_EVENT_WORDS } from "@/lib/bans/options"
import { formatDateTime } from "@/lib/format/format-time"

/**
 * Everything that happened to an account, newest first (Bans task, part 14):
 * added, moved, banned, appealed, the appeal's answer, let run again,
 * retired with its reason, and cleaned up.
 */
export function AccountHistoryPanel({ accountId }: { accountId: string }) {
  const [state, setState] = React.useState<{ entries: AccountEventView[] | null; error: string | null }>({ entries: null, error: null })
  const [attempt, setAttempt] = React.useState(0)

  React.useEffect(() => {
    let live = true
    loadAccountHistory(accountId).then(
      (entries) => {
        if (live) setState({ entries, error: null })
      },
      (error: unknown) => {
        if (live) setState({ entries: null, error: getBansErrorMessage(error) })
      }
    )
    return () => {
      live = false
    }
  }, [accountId, attempt])

  if (state.error) return <ErrorRow message={state.error} onRetry={() => setAttempt((count) => count + 1)} />
  if (!state.entries) return <LoadingRow label="Reading the history" />
  if (!state.entries.length) {
    return <DetailNote>Nothing has been recorded about this account yet. Lines start from when Content began keeping them.</DetailNote>
  }
  return (
    <ul className="grid gap-2.5">
      {state.entries.map((entry) => (
        <li key={entry.id} className="grid gap-0.5 text-sm">
          <span className="flex flex-wrap items-baseline justify-between gap-x-2">
            <span className="font-medium">{ACCOUNT_EVENT_WORDS[entry.kind] ?? entry.kind}</span>
            <span className="text-xs text-muted-foreground">{formatDateTime(entry.at)}</span>
          </span>
          {entry.detail ? <span className="text-xs text-muted-foreground">{entry.detail}</span> : null}
        </li>
      ))}
    </ul>
  )
}
