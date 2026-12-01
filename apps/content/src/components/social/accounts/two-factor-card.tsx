import * as React from "react"
import { CopyIcon, Loader2Icon, Trash2Icon } from "lucide-react"

import { ActionRow } from "@/components/crm/crm-record-menu"
import { TextPickRow } from "@/components/dashboard-page/text-pick-row"
import { PickGroup } from "@/components/shared/notes/pick-rows"
import { Hint } from "@/components/social/hint"
import { Button } from "@/components/ui/button"
import {
  getRedditAccountsErrorMessage,
  loadRedditAccountCode,
  setRedditAccountTwoFactor,
  type CurrentCode,
} from "@/lib/api/social/reddit-accounts"
import { showErrorToast } from "@/lib/toast/error-toast"

/** How often the code is read again while it is on screen; it changes every 30 seconds. */
const REFRESH_MS = 1_000

/**
 * An account's authenticator code. With a secret saved it shows the current
 * six digits, the seconds left and Copy, read again every second; the secret
 * itself never comes back. Without one, a row whose box takes it, saved when
 * the box is left or on Enter, and removing it asks once on the same row.
 */
export function TwoFactorCard({
  accountId,
  saved,
  onChanged,
}: {
  accountId: string
  /** True when a secret is already saved. */
  saved: boolean
  onChanged: () => Promise<void>
}) {
  const [code, setCode] = React.useState<CurrentCode | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [confirming, setConfirming] = React.useState(false)

  React.useEffect(() => {
    if (!saved) return
    let live = true
    const read = () =>
      loadRedditAccountCode(accountId).then(
        (next) => {
          if (live) setCode(next)
        },
        () => {}
      )
    void read()
    const timer = setInterval(() => void read(), REFRESH_MS)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [accountId, saved])

  async function remove() {
    if (!confirming) {
      setConfirming(true)
      return
    }
    setBusy(true)
    try {
      await setRedditAccountTwoFactor(accountId, null)
      setCode(null)
      setConfirming(false)
      await onChanged()
    } catch (error) {
      showErrorToast(getRedditAccountsErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function copy() {
    if (!code) return
    try {
      await navigator.clipboard.writeText(code.code)
    } catch {
      showErrorToast("This browser would not copy. Select the code and copy it by hand.")
    }
  }

  // Grey grouped rows, as the ⋮'s General tab is: the ⋮ holds no white cards (Tyler, 1 Dec 2026: "wrong ui").
  if (!saved) {
    return (
      <PickGroup
        title="Two-factor code"
        after={
          <p className="px-0.5 text-xs text-muted-foreground">
            The secret Reddit shows when two-factor is switched on, under &quot;can&apos;t scan the code&quot;. It is kept
            encrypted and never shown again.
          </p>
        }
      >
        <TextPickRow
          id={`two-factor-${accountId}`}
          label="Authenticator secret"
          value=""
          type="password"
          placeholder="The letters, or the otpauth:// link"
          onSave={async (text) => {
            if (!text.trim()) return false
            try {
              await setRedditAccountTwoFactor(accountId, text)
              await onChanged()
              return true
            } catch (error) {
              showErrorToast(getRedditAccountsErrorMessage(error))
              return false
            }
          }}
        />
      </PickGroup>
    )
  }

  return (
    <>
      <PickGroup
        title="Two-factor code"
        after={
          <p className="px-0.5 text-xs text-muted-foreground">
            The same code an authenticator app shows. It is also beside the phone&apos;s screen when the account runs on a
            phone.
          </p>
        }
      >
        <div className="flex min-h-11 items-center gap-3 px-3 py-1.5 text-sm">
          <span className="shrink-0 text-muted-foreground">Code</span>
          <span className="flex min-w-0 flex-1 items-baseline justify-end gap-2">
            <span className="font-mono text-base tracking-widest tabular-nums">{code?.code ?? "······"}</span>
            <span className="text-xs text-muted-foreground tabular-nums">{code ? `${code.secondsLeft}s` : "Reading"}</span>
          </span>
          <Hint label="Copy the code">
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Copy the code" onClick={() => void copy()}>
              <CopyIcon />
            </Button>
          </Hint>
        </div>
      </PickGroup>
      <div className="grid">
        <ActionRow
          destructive
          icon={busy ? <Loader2Icon className="size-4 animate-spin" /> : <Trash2Icon className="size-4" />}
          disabled={busy}
          onClick={() => void remove()}
        >
          {confirming ? "Remove it for good?" : "Remove the secret"}
        </ActionRow>
      </div>
    </>
  )
}
