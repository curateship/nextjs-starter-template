import * as React from "react"

import { AddAccountDialog } from "@/components/social/accounts/add-account-dialog"
import { getRedditAccountsErrorMessage, loadRedditAccounts, type RedditAccountsPage } from "@/lib/api/social/reddit-accounts"
import type { Network } from "@/lib/social/networks"
import { runsOnValue } from "@/lib/social/runs-on"
import { showErrorToast } from "@/lib/toast/error-toast"

export type AddAccountRequest = { network: Network; profileId: string | null; email: string }

/**
 * Add account, opened from an email with the network, the profile and the
 * email already filled in (Emails task 02, parts 10 and 22). What a profile
 * may hold is read as it opens, so every rule of the window still applies: a
 * profile the network's rules leave out is not picked, and the window says why.
 */
export function AddAccountFor({ request, onClose, onAdded }: { request: AddAccountRequest; onClose: () => void; onAdded: () => Promise<void> }) {
  const [page, setPage] = React.useState<RedditAccountsPage | null>(null)
  const closeRef = React.useRef(onClose)
  React.useEffect(() => {
    closeRef.current = onClose
  })
  React.useEffect(() => {
    let live = true
    loadRedditAccounts(false).then(
      (next) => live && setPage(next),
      (failure: unknown) => {
        if (!live) return
        showErrorToast(getRedditAccountsErrorMessage(failure))
        closeRef.current()
      }
    )
    return () => {
      live = false
    }
  }, [])
  if (!page) return null
  const { network, profileId, email } = request
  const offered = page.freeProfiles[network].some((profile) => profile.id === profileId)
  return (
    <AddAccountDialog
      open
      initialPlatform={network}
      initialRunsOn={offered ? runsOnValue({ profileId, phoneId: null }) : ""}
      initialEmail={email}
      profiles={page.freeProfiles}
      ruleNotes={page.ruleNotes}
      phones={page.freePhones}
      voices={page.voices}
      onClose={onClose}
      onAdded={onAdded}
    />
  )
}
