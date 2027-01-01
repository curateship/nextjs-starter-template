import * as React from "react"
import { KeyRoundIcon } from "lucide-react"

import { FormButtons, ViewDropdown } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { Hint } from "@/components/social/hint"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { getMediumErrorMessage, pasteMediumSignInLink } from "@/lib/api/social/medium"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { isMediumSignInLink } from "@/lib/social/medium/options"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * Paste sign-in link (part 2). Medium signs people in with a link it emails,
 * not a password, and pressing that link in an everyday browser signs that
 * browser in, which is the wrong one. Pasted here, the link is opened inside
 * the account's own browser profile, and who is signed in is read straight
 * after. Only an https link on medium.com is taken.
 *
 * In a Medium account's footer on Accounts, and beside Respond as in the
 * Medium module.
 */
export function MediumSignInForm({ back, onLeave, onClose, accountId, onQueued }: ActionView & { accountId: string; onQueued?: () => void }) {
  const id = React.useId()
  const [link, setLink] = React.useState("")
  const [tried, setTried] = React.useState(false)
  const [run, busy] = useAsyncAction(getMediumErrorMessage)
  const wrong = tried && !isMediumSignInLink(link)

  function submit() {
    setTried(true)
    if (!isMediumSignInLink(link)) {
      showErrorToast("Paste the link from Medium's email. It starts with https://medium.com/.")
      return
    }
    void run(async () => {
      await pasteMediumSignInLink(accountId, link.trim())
      onClose()
      onQueued?.()
    })
  }

  return (
    <DropdownView
      back={back}
      title="Paste a sign-in link"
      tip="Ask Medium to email you a sign-in link for this account, copy the link out of the email, and paste it here straight away. It opens inside this account's own browser, so your everyday browser stays signed out of it."
      dirty={Boolean(link.trim())}
      busy={busy}
      onLeave={onLeave}
      onSubmit={submit}
      footer={<FormButtons submitLabel="Open in its browser" busy={busy} onCancel={onClose} />}
    >
      <div className="grid gap-2">
        <Label htmlFor={id}>Medium&apos;s sign-in link</Label>
        <Input
          id={id}
          value={link}
          autoFocus
          aria-invalid={wrong || undefined}
          placeholder="https://medium.com/m/callback/email?token=..."
          onChange={(event) => setLink(event.target.value)}
          onBlur={() => setTried(link.trim() !== "")}
        />
      </div>
    </DropdownView>
  )
}

export function MediumSignInButton({
  accountId,
  name,
  onQueued,
}: {
  accountId: string
  /** "@sam", or "Not signed in". */
  name: string
  onQueued?: () => void
}) {
  const [open, setOpen] = React.useState(false)
  const label = `Paste a Medium sign-in link for ${name}`
  return (
    <>
      <Hint label={label}>
        <Button type="button" variant="ghost" size="icon" aria-label={label} onClick={() => setOpen(true)}>
          <KeyRoundIcon className="size-4" />
        </Button>
      </Hint>
      {open ? (
        <ViewDropdown
          label="Paste a sign-in link"
          onClose={() => setOpen(false)}
          view={(dropdown) => <MediumSignInForm {...dropdown} accountId={accountId} onQueued={onQueued} />}
        />
      ) : null}
    </>
  )
}
