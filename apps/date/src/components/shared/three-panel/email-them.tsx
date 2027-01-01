import * as React from "react"
import { MailIcon } from "lucide-react"

import { CutAtLimitNote } from "@/components/crm/cut-at-limit-note"
import { HeldEmail } from "@/components/crm/new-email-button"
import { holdNewEmail, listenReplySent, useReplySent, useReplyStore } from "@/components/crm/reply-store"
import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView, RecordAction } from "@/components/shared/record-footer"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { canEmailFromSite, getCrmErrorMessage } from "@/lib/api/crm/inbox"
import { CRM_MAX_BODY_LENGTH } from "@/lib/crm/crm"
import { showErrorToast } from "@/lib/toast/error-toast"

type Recipient = { name: string; email: string; subject: string }

/** What is typed to each address, kept while the dashboard is open: a click away loses nothing. */
const drafts = new Map<string, { subject: string; body: string }>()
listenReplySent((event) => {
  if (event.kind === "new-email") drafts.delete(event.to)
})

/** Their address in the admin's own mail app. */
export const mailAppHref = ({ email, subject }: { email: string; subject: string }) =>
  `mailto:${encodeURIComponent(email).replace("%40", "@")}?subject=${encodeURIComponent(subject)}`

/**
 * Writes to somebody who used a form on the site (Tyler's polish pick, 31 Dec
 * 2026). It goes out from the site's own address, and the conversation is kept
 * in CRM's Inbox. A site with no address for mail to arrive at opens the
 * admin's mail app instead.
 */
export const emailAction = (recipient: Recipient): RecordAction => ({
  tick: "email",
  label: "Email them",
  short: "Email",
  icon: MailIcon,
  primary: true,
  before: async () => {
    try {
      if (await canEmailFromSite()) return true
      window.location.assign(mailAppHref(recipient))
    } catch (error) {
      showErrorToast(getCrmErrorMessage(error))
    }
    return false
  },
  view: (dropdown) => <EmailView {...dropdown} {...recipient} />,
})

function EmailView({ back, onLeave, onClose, name, email, subject }: ActionView & Recipient) {
  const [draft, setDraft] = React.useState(() => drafts.get(email) ?? { subject, body: "" })
  const held = useReplyStore().newEmail
  const mine = held?.input.to === email
  useReplySent((event) => {
    if (event.kind === "new-email" && event.to === email) onClose()
  })
  const change = (part: Partial<typeof draft>) => {
    const next = { ...draft, ...part }
    drafts.set(email, next)
    setDraft(next)
  }
  const send = () => {
    if (held) return showErrorToast("Another email is about to go. Send this one once it has gone.")
    if (!draft.subject.trim() || !draft.body.trim()) return showErrorToast("Fill in the subject and the message.")
    holdNewEmail({ to: email, name, subject: draft.subject, body: draft.body })
  }
  return (
    <DropdownView
      title={`Email ${name}`}
      tip="It goes out from your site's address. The conversation is in CRM, Inbox, and their answer lands there too."
      back={back}
      onLeave={onLeave}
      onSubmit={send}
      footer={<FormButtons submitLabel="Send" busy={mine} onCancel={onLeave} />}
    >
      <p className="truncate text-sm text-muted-foreground">To {email}</p>
      <div className="grid gap-1.5">
        <FieldLabel htmlFor="email-them-subject">Subject</FieldLabel>
        <Input
          id="email-them-subject"
          value={draft.subject}
          maxLength={2000}
          readOnly={mine}
          onChange={(event) => change({ subject: event.target.value })}
        />
      </div>
      <div className="grid gap-1.5">
        <FieldLabel htmlFor="email-them-body">Message</FieldLabel>
        <Textarea
          id="email-them-body"
          rows={7}
          autoFocus
          value={draft.body}
          maxLength={CRM_MAX_BODY_LENGTH}
          readOnly={mine}
          className="min-h-36 resize-none"
          onChange={(event) => change({ body: event.target.value })}
        />
        <CutAtLimitNote length={draft.body.length} limit={CRM_MAX_BODY_LENGTH} />
      </div>
      {mine ? <HeldEmail /> : null}
    </DropdownView>
  )
}
