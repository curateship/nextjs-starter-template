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
  open = true,
  onOpened,
  onFailed,
  onClose,
  onAdded,
}: {
  request: AddAccountRequest
  /** Shut, it stays with what was typed, for the next click. */
  open?: boolean
  /** The window is on the screen, so the button that asked for it stops spinning. */
  onOpened: () => void
  /** What it offers could not be read, so there is nothing to open. */
  onFailed: () => void
  onClose: () => void
  onAdded: () => Promise<void>
}) {
  const [page, setPage] = React.useState<RedditAccountsPage | null>(null)
  const calls = React.useRef({ onOpened, onFailed })
  React.useEffect(() => {
    calls.current = { onOpened, onFailed }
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
        calls.current.onFailed()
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
      open={open}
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
