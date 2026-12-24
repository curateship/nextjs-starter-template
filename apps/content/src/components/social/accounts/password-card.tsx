import * as React from "react"
import { Link } from "@tanstack/react-router"
import { EyeIcon, EyeOffIcon, Loader2Icon, Trash2Icon } from "lucide-react"

import { CopyIconButton } from "@/components/content-app/copy-icon-button"
import { ActionRow } from "@/components/crm/crm-record-menu"
import { TextPickRow } from "@/components/dashboard-page/text-pick-row"
import { PickGroup } from "@/components/shared/notes/pick-rows"
import { Hint } from "@/components/social/hint"
import { Button } from "@/components/ui/button"
import {
  getRedditAccountsErrorMessage,
  setRedditAccountPassword,
  showRedditAccountPassword,
  type RedditAccountRow,
} from "@/lib/api/social/reddit-accounts"
import { samePasswordNote } from "@/lib/social/account-status"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * An account's password, above its two-factor code in the ⋮'s Setup tab
 * (Features/16, Parts 7 and 12; `workspace/docs/accounts/passwords.md`).
 *
 * With none saved it is one row whose box takes the password, saved when the
 * box is left or on Enter. Once saved the row shows dots, the eye reads the
 * password from the server, and Copy shows while it is in view. A second row
 * takes a new one, and removing it asks once on the same row.
 *
 * A YouTube channel has no password of its own, so its row shows its Google
 * email's, read from the email's record, with a link to that email. Medium
 * signs in with an emailed link and has no card at all.
 */
export function PasswordCard({ account, onChanged }: { account: RedditAccountRow; onChanged: () => Promise<void> }) {
  const [shown, setShown] = React.useState<string | null>(null)
  const [reading, setReading] = React.useState(false)
  const [removing, setRemoving] = React.useState(false)
  const [confirming, setConfirming] = React.useState(false)
  // A new box after each save, so the password just typed does not stay in it.
  const [saves, setSaves] = React.useState(0)
  const { kept, saved } = account.password

  if (kept === "none") return null

  async function toggle() {
    if (shown !== null) {
      setShown(null)
      return
    }
    setReading(true)
    try {
      const { password } = await showRedditAccountPassword(account.id)
      // Gone since the list was read: the list reads again and says so.
      if (password) setShown(password)
      else await onChanged()
    } catch (error) {
      showErrorToast(getRedditAccountsErrorMessage(error))
    } finally {
      setReading(false)
    }
  }

  async function save(text: string) {
    if (!text.trim()) return false
    try {
      await setRedditAccountPassword(account.id, text)
      setShown(null)
      setConfirming(false)
      setSaves((count) => count + 1)
      await onChanged()
      return true
    } catch (error) {
      showErrorToast(getRedditAccountsErrorMessage(error))
      return false
    }
  }

  async function remove() {
    if (!confirming) {
      setConfirming(true)
      return
    }
    setRemoving(true)
    try {
      await setRedditAccountPassword(account.id, null)
      setShown(null)
      setConfirming(false)
      await onChanged()
    } catch (error) {
      showErrorToast(getRedditAccountsErrorMessage(error))
    } finally {
      setRemoving(false)
    }
  }

  const savedRow = (
    <div className="flex min-h-11 items-center gap-3 px-3 py-1.5 text-sm">
      <span className="shrink-0 text-muted-foreground">Password</span>
      <span className="flex min-w-0 flex-1 items-center justify-end gap-1">
        <span className="min-w-0 font-mono [overflow-wrap:anywhere]">{shown ?? "••••••••"}</span>
        {shown ? (
          <CopyIconButton text={shown} label="Copy the password" failed="This browser would not copy. Select the password and copy it by hand." />
        ) : null}
        <Hint label={shown === null ? "Show the password" : "Hide the password"}>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={reading}
            onClick={() => void toggle()}
            aria-label={shown === null ? "Show the password" : "Hide the password"}
          >
            {reading ? <Loader2Icon className="animate-spin" /> : shown === null ? <EyeIcon /> : <EyeOffIcon />}
          </Button>
        </Hint>
      </span>
    </div>
  )

  if (kept === "email") {
    const email = account.email
    return (
      <PickGroup
        title="Password"
        after={
          email ? (
            <p className="px-0.5 text-xs text-muted-foreground">
              A YouTube channel signs in with its Google email, so this is the password of{" "}
              <Link to="/admin/anti-detect" search={{ section: "emails", open: email.id }} className="font-medium text-foreground hover:underline">
                {email.address}
              </Link>
              {saved ? ". It is kept on that email, and changed there." : ". Save it on that email."}
            </p>
          ) : (
            <p className="px-0.5 text-xs text-muted-foreground">
              A YouTube channel signs in with its Google email. Type that email on General&apos;s Email row, and its password
              shows here.
            </p>
          )
        }
      >
        {email && saved ? (
          savedRow
        ) : (
          <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-0.5 px-3 py-2 text-sm">
            <span className="text-muted-foreground">Password</span>
            <span className="text-muted-foreground/70">{email ? "None saved" : "Link its Google email first"}</span>
          </div>
        )}
      </PickGroup>
    )
  }

  const shared = samePasswordNote(account.samePassword)
  return (
    <>
      <PickGroup
        title="Password"
        after={
          shared ? (
            <p className="px-0.5 text-xs text-amber-600 dark:text-amber-400">{shared}</p>
          ) : saved ? null : (
            <p className="px-0.5 text-xs text-muted-foreground">It is kept encrypted, and shows only after a click on its eye.</p>
          )
        }
      >
        {saved ? savedRow : null}
        <TextPickRow
          key={saves}
          id={`account-password-${account.id}`}
          label={saved ? "New password" : "Password"}
          value=""
          type="password"
          placeholder={saved ? "Type only to change it" : "The account's password"}
          onSave={save}
        />
      </PickGroup>
      {saved ? (
        <div className="grid">
          <ActionRow
            destructive
            icon={removing ? <Loader2Icon className="size-4 animate-spin" /> : <Trash2Icon className="size-4" />}
            disabled={removing}
            onClick={() => void remove()}
          >
            {confirming ? "Remove it for good?" : "Remove the password"}
          </ActionRow>
        </div>
      ) : null}
    </>
  )
}
