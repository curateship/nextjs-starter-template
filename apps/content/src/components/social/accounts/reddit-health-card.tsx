import * as React from "react"
import { CalendarCheckIcon, KeyRoundIcon, ScanEyeIcon } from "lucide-react"

import { DetailNote } from "@/components/dashboard-page/detail-rows"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyDate, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordNotice } from "@/components/shared/record-status"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { getAccountErrorMessage, loadAccountHealth, type AccountHealth } from "@/lib/api/social/account"
import type { RedditAccountRow } from "@/lib/api/social/reddit-accounts"
import { profileCheckWords } from "@/lib/social/wording"
import { dismissErrorToast } from "@/lib/toast/error-toast"

/** How often to ask whether a check has finished, while one is under way. */
const POLL_MS = 3_000

/**
 * How Reddit sees one account: who its browser was last signed in as, when its
 * karma and age were read (both are in Last read), and whether a
 * stranger can see its profile (`workspace/docs/reddit/account-health.md`).
 *
 * One never taken says so in words, because a blank would read as an answer.
 * A reading is taken once a day by itself, and by Check now in the footer.
 */
export function RedditHealthCard({ account }: { account: RedditAccountRow }) {
  const [health, setHealth] = React.useState<AccountHealth | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  const read = React.useCallback(
    () =>
      loadAccountHealth(account.id).then(
        (next) => {
          setHealth(next)
          setError(null)
        },
        (failure: unknown) => setError(getAccountErrorMessage(failure))
      ),
    [account.id]
  )
  // The row comes new after Check now, so the card sees the check it started.
  React.useEffect(() => {
    void read()
  }, [read, account])

  const checking = Boolean(health?.checking)
  React.useEffect(() => {
    if (!checking) return
    const timer = setInterval(() => void read(), POLL_MS)
    return () => clearInterval(timer)
  }, [checking, read])

  const seen = health?.profileCheck ? profileCheckWords(health.profileCheck) : null
  return (
    <PanelCard icon={<ScanEyeIcon />} storageId="promo-reddit-health" title="How Reddit sees it" meta={checking ? "Checking" : undefined}>
      {error ? (
        <ErrorRow
          message={error}
          onRetry={() => {
            dismissErrorToast()
            setError(null)
            void read()
          }}
        />
      ) : !health ? (
        <LoadingRow label="Reading the account" />
      ) : (
        <>
          {seen?.concern ? <RecordNotice>{seen.text}</RecordNotice> : null}
          <PropertyRows>
            <PropertyFact
              icon={<KeyRoundIcon />}
              label="Signed in as"
              value={!health.stateReadAt ? "Not read yet" : health.handle ? `u/${health.handle}` : "Signed out"}
              tone={health.stateReadAt ? "plain" : "empty"}
            />
            <PropertyFact
              icon={<CalendarCheckIcon />}
              label="Karma read"
              value={health.karmaReadAt ? <PropertyDate value={health.karmaReadAt} /> : "Not yet"}
              tone={health.karmaReadAt ? "plain" : "empty"}
            />
            <PropertyFact
              icon={<ScanEyeIcon />}
              label="Stranger's look"
              value={health.profileCheck ? <PropertyDate value={health.profileCheck.readAt} /> : "Not yet"}
              tone={health.profileCheck ? "plain" : "empty"}
              tip="Whether someone signed out can see its profile. Looked at once a day, and with Check now."
            />
          </PropertyRows>
          {seen && !seen.concern ? <DetailNote>{seen.text}</DetailNote> : null}
          {health.profileCheck && health.handle && health.handle !== health.profileCheck.handle ? (
            <DetailNote>
              That was u/{health.profileCheck.handle}, not u/{health.handle} who is signed in now.
            </DetailNote>
          ) : null}
          {health.lastError && !checking ? <DetailNote>The last check did not finish. {health.lastError}</DetailNote> : null}
        </>
      )}
    </PanelCard>
  )
}
