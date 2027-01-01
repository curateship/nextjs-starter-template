import * as React from "react"

import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { formatDate } from "@/lib/format/format-time"

/**
 * "Mark Sam as Not a fit?", with "Email them too" left unticked every time: an
 * email nobody meant to send can't be taken back. It shows the whole email.
 * Somebody already emailed is never emailed twice, so for them the box gives
 * way to the day it went. The dashboards and the owners' windows ask the same.
 */
export function RefusalQuestion({
  name,
  label,
  words,
  emailedAt,
  busy,
  onClose,
  onConfirm,
}: {
  name: string
  label: string
  words: string
  emailedAt: Date | string | null
  busy: boolean
  onClose: () => void
  onConfirm: (emailThem: boolean) => void
}) {
  const [emailThem, setEmailThem] = React.useState(false)
  return (
    <QuestionDropdown
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Mark ${name} as ${label}?`}
      description={
        emailedAt ? `They were emailed on ${formatDate(emailedAt)}, and are not emailed again.` : "They only find out if you email them."
      }
      confirmLabel={label}
      destructive={false}
      loading={busy}
      onConfirm={() => onConfirm(!emailedAt && emailThem)}
    >
      {emailedAt ? null : (
        <div className="flex items-center gap-2">
          <Checkbox id="refusal-email" checked={emailThem} disabled={busy} onCheckedChange={(next) => setEmailThem(next === true)} />
          <Label htmlFor="refusal-email" className="font-normal">
            Email them too
          </Label>
        </div>
      )}
      <p className="rounded-lg border bg-muted/50 p-3 text-sm">{words}</p>
    </QuestionDropdown>
  )
}
