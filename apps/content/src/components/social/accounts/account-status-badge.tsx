import { TriangleAlertIcon } from "lucide-react"

import { StatusLabel, type StatusTone } from "@/components/shared/status-label"
import { Hint } from "@/components/social/hint"
import { accountStatusText, SIGNED_OUT_WARNING, type AccountStatus, type AccountStatusView } from "@/lib/social/account-status"

const STATUS_TONES: Record<AccountStatus, StatusTone> = {
  warming_up: "quiet",
  ready: "coming",
  working: "live",
  at_risk: "waiting",
  banned: "wrong",
}

/** An account's colour: its badge in every list, its record's dot and its bar on Overview. "unknown" is one the app can't tell yet. */
export const accountTone = (status: AccountStatus | "unknown" | null): StatusTone => (status && status !== "unknown" ? STATUS_TONES[status] : "quiet")

/**
 * An account's status as a badge, the same on every dashboard. Said in words,
 * so the colour is never the only thing telling them apart.
 *
 * `line` is the account's own amber line, said where "Signed out" is: another
 * account with its password, or what it has no copy of (Features/16, Parts 10
 * and 12). The list works it out and leaves it empty when a more serious line
 * is showing, so the two never show together. A list too narrow for the whole
 * line has a sign in its place, and pointing at it says the line.
 */
export function AccountStatusBadge({ view, line = null }: { view: AccountStatusView; line?: string | null }) {
  const amber = view.warning === SIGNED_OUT_WARNING ? SIGNED_OUT_WARNING : line
  return (
    <span className="flex min-w-0 items-center gap-1.5 whitespace-nowrap">
      <StatusLabel tone={accountTone(view.status)}>{accountStatusText(view)}</StatusLabel>
      {amber ? (
        <Hint label={amber}>
          <span className="flex min-w-0 items-center text-xs text-amber-700 dark:text-amber-300">
            <TriangleAlertIcon aria-hidden className="size-3.5 shrink-0 @6xl:hidden" />
            <span className="sr-only @6xl:not-sr-only @6xl:truncate">{amber}</span>
          </span>
        </Hint>
      ) : null}
    </span>
  )
}
