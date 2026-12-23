import * as React from "react"

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover"
import { mailboxOf } from "@/lib/account-emails/mailbox"
import { providerNote } from "@/lib/account-emails/tasks"
import { inPickOrder, pickNotes, type PickedProfile } from "@/lib/account-emails/words"
import { getEmailsErrorMessage, loadEmailsPage } from "@/lib/api/account-emails"
import { useLoad } from "@/lib/hooks/use-load"
import { cn } from "@/lib/utils"

/** At most this many saved emails under the box, so the list never needs to scroll inside the window. */
const SHOWN = 6

/**
 * The add-account window's Email box (Emails task, part 11). Typing shows the
 * saved emails that match, each with what it would mean for an account of
 * this network beside it, as the phone pickers do: "banned on Reddit once",
 * "Young", "Linked to a banned email", "Mailbox disabled". One that would be
 * refused is listed greyed with the reason, and the server refuses it too
 * (`refuseEmailFor`). A new address is simply typed: it makes its email when
 * the account is added.
 *
 * Emails made on the profile the account goes on come first, one made on
 * another proxy says so, and YouTube says it needs a Google account and lists
 * Gmail first (Emails task 02, parts 6 and 9).
 */
export function EmailPickField({
  id,
  value,
  onChange,
  platform,
  profile = null,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  /** The network the new account is on, which decides what is refused. */
  platform: string
  /** The browser profile picked for it, or null on a phone or before one is picked. */
  profile?: PickedProfile | null
}) {
  const saved = useLoad(loadEmailsPage, getEmailsErrorMessage)
  const [open, setOpen] = React.useState(false)
  const emails = inPickOrder(saved.data?.emails ?? [], platform, profile)
  const typed = value.trim().toLowerCase()
  const matches = emails.filter((email) => !typed || email.address.toLowerCase().includes(typed)).slice(0, SHOWN)
  const picked = typed ? emails.find((email) => mailboxOf(email.address) === mailboxOf(value)) : undefined
  const notes = picked ? pickNotes(picked, platform, profile) : null

  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>Email</Label>
      <Popover open={open && matches.length > 0} onOpenChange={setOpen}>
        <PopoverAnchor asChild>
          <Input
            id={id}
            type="email"
            autoComplete="off"
            placeholder="The email it signs up with"
            value={value}
            aria-invalid={notes?.refusal ? true : undefined}
            aria-describedby={notes ? `${id}-notes` : undefined}
            onFocus={() => setOpen(true)}
            onChange={(event) => {
              onChange(event.target.value)
              setOpen(true)
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") setOpen(false)
            }}
          />
        </PopoverAnchor>
        <PopoverContent
          align="start"
          className="w-(--radix-popover-trigger-width) min-w-72 p-1.5"
          // The box keeps the typing; the list only offers.
          onOpenAutoFocus={(event) => event.preventDefault()}
          onInteractOutside={(event) => {
            if (event.target instanceof Node && document.getElementById(id)?.contains(event.target)) event.preventDefault()
          }}
        >
          <ul className="grid" aria-label="Saved emails">
            {matches.map((email) => {
              const { refusal, notes: lines } = pickNotes(email, platform, profile)
              return (
                <li key={email.id}>
                  <button
                    type="button"
                    className={cn(
                      "grid w-full min-w-0 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      refusal && "text-muted-foreground"
                    )}
                    onClick={() => {
                      onChange(email.address)
                      setOpen(false)
                    }}
                  >
                    <span className="truncate">{email.address}</span>
                    <span className={cn("truncate text-xs", refusal ? "text-destructive" : "text-muted-foreground")}>
                      {[`${email.accounts.length} ${email.accounts.length === 1 ? "account" : "accounts"}`, ...lines].join(", ")}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </PopoverContent>
      </Popover>
      {providerNote(platform) ? <p className="text-sm text-muted-foreground">{providerNote(platform)}.</p> : null}
      {notes && (notes.refusal || notes.notes.length) ? (
        <p id={`${id}-notes`} className={cn("text-sm", notes.refusal ? "text-destructive" : "text-amber-600 dark:text-amber-400")}>
          {notes.refusal ?? `This email: ${notes.notes.join(", ").replace(/\.$/, "")}.`}
        </p>
      ) : saved.error ? (
        <p className="text-sm text-muted-foreground">The saved emails could not be read, so none are offered. A typed email still works.</p>
      ) : null}
    </div>
  )
}
