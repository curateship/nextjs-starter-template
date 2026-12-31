import * as React from "react"

import { CutAtLimitNote } from "@/components/crm/cut-at-limit-note"
import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { forwardConversation, getCrmErrorMessage } from "@/lib/api/crm/inbox"
import { showErrorToast } from "@/lib/toast/error-toast"

/** The most a note can hold. The server checks the same number. */
const FORWARD_NOTE_MAX = 5000

/**
 * Forward, from the conversation's footer (CRM task 20): an address, a note of
 * yours, and the whole conversation goes under it. Their answer comes back as
 * a conversation of its own, never into this one.
 */
export function ForwardView({
  threadId,
  back,
  onLeave,
  onClose,
  onSent,
}: ActionView & {
  threadId: string
  /** Reads the conversation again, so its "Forwarded to" line shows. */
  onSent: () => void
}) {
  const [to, setTo] = React.useState("")
  const [invalid, setInvalid] = React.useState(false)
  const [note, setNote] = React.useState("")
  const [sending, setSending] = React.useState(false)

  const send = async () => {
    if (sending) return
    if (!to.trim()) {
      setInvalid(true)
      showErrorToast("Type the address to forward it to.")
      return
    }
    setSending(true)
    try {
      await forwardConversation(threadId, to, note)
      onClose()
      onSent()
    } catch (error) {
      showErrorToast(getCrmErrorMessage(error))
    } finally {
      setSending(false)
    }
  }

  return (
    <DropdownView
      title="Forward this conversation"
      tip="Your note goes first, then every message in it. Their answer arrives as a conversation of its own."
      back={back}
      dirty={Boolean(to.trim() || note.trim())}
      busy={sending}
      onLeave={onLeave}
      onSubmit={() => void send()}
      footer={<FormButtons submitLabel="Forward" busy={sending} onCancel={onLeave} />}
    >
      <div className="grid gap-1.5">
        <FieldLabel htmlFor="crm-forward-to">To</FieldLabel>
        <Input
          id="crm-forward-to"
          type="email"
          autoFocus
          value={to}
          aria-invalid={invalid || undefined}
          placeholder="builder@example.com"
          onChange={(event) => {
            setTo(event.target.value)
            setInvalid(false)
          }}
        />
      </div>
      <div className="grid gap-1.5">
        <FieldLabel htmlFor="crm-forward-note">Your note</FieldLabel>
        <Textarea
          id="crm-forward-note"
          rows={4}
          value={note}
          maxLength={FORWARD_NOTE_MAX}
          className="resize-none"
          placeholder="Can you price the gas run on this one?"
          onChange={(event) => setNote(event.target.value)}
        />
        <CutAtLimitNote length={note.length} limit={FORWARD_NOTE_MAX} holder="one note" />
      </div>
    </DropdownView>
  )
}
