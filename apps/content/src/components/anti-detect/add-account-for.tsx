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
export function AddAccountFor({
  request,
  onOpened,
  onClose,
  onAdded,
}: {
  request: AddAccountRequest
  /** The window is on the screen, so the button that asked for it stops spinning. */
  onOpened: () => void
  onClose: () => void
  onAdded: () => Promise<void>
}) {
  const [page, setPage] = React.useState<RedditAccountsPage | null>(null)
  const calls = React.useRef({ onOpened, onClose })
  React.useEffect(() => {
    calls.current = { onOpened, onClose }
  })
  React.useEffect(() => {
    let live = true
    loadRedditAccounts(false).then(
      (next) => {
        if (!live) return
        setPage(next)
        calls.current.onOpened()
      },
      (failure: unknown) => {
        if (!live) return
        showErrorToast(getRedditAccountsErrorMessage(failure))
        calls.current.onClose()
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
