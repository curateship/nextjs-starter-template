import * as React from "react"

import { BusyLabel } from "@/components/pomodoro/busy-label"
import { CharactersLeft } from "@/components/pomodoro/characters-left"
import { Button } from "@/components/ui/button"
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { InlineError } from "@/components/ui/inline-error"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { PROFILE_REPORT_RATE_LIMITED } from "@/lib/pomodoro/profile-reports"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * The one Report window: a profile, a group, a shared file and a line of room
 * chat all open it. Nothing is picked for the reporter, so a report always
 * arrives under a reason somebody chose. Send without one says so under the
 * box and puts the focus there.
 */
export function ReportDialog<Reason extends string>({
  open,
  onOpenChange,
  title,
  reasons,
  noteMax,
  send,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** "Report Sarah's message". */
  title: string
  reasons: readonly { id: Reason; label: string }[]
  /** Room for a few words of their own, this long. Left out, there is no box. */
  noteMax?: number
  /** Sends it. The window closes after, and stays open when this throws. */
  send: (reason: Reason, note: string) => Promise<unknown>
  /** Who reads it and who is told. */
  children: React.ReactNode
}) {
  const [reason, setReason] = React.useState<Reason | null>(null)
  const [note, setNote] = React.useState("")
  const [missing, setMissing] = React.useState(false)
  const [sending, setSending] = React.useState(false)
  // Each opening starts empty, even though the window stays mounted.
  const [shownOpen, setShownOpen] = React.useState(open)
  if (shownOpen !== open) {
    setShownOpen(open)
    if (open) {
      setReason(null)
      setNote("")
      setMissing(false)
    }
  }
  const trigger = React.useRef<HTMLButtonElement>(null)
  const id = React.useId()

  const submit = async () => {
    if (sending) return
    if (!reason) {
      setMissing(true)
      trigger.current?.focus()
      return
    }
    setSending(true)
    try {
      await send(reason, note.trim())
      // The same quiet close whatever happened on the server, so nothing here
      // tells a reader that a handle exists or that they reported before.
      onOpenChange(false)
    } catch (cause) {
      const text = cause instanceof Error ? cause.message : ""
      showErrorToast(text.includes("RATE_LIMITED") ? PROFILE_REPORT_RATE_LIMITED : "That report could not be sent. Try again.")
    } finally {
      setSending(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!sending) onOpenChange(next)
      }}
    >
      <DialogContent variant="admin">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <form
            id={`${id}-form`}
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              void submit()
            }}
          >
            <div className="grid gap-2">
              <Label htmlFor={`${id}-reason`}>What is wrong?</Label>
              <Select
                value={reason ?? ""}
                onValueChange={(value) => {
                  setReason(value as Reason)
                  setMissing(false)
                }}
              >
                <SelectTrigger
                  ref={trigger}
                  id={`${id}-reason`}
                  aria-invalid={missing || undefined}
                  aria-describedby={missing ? `${id}-problem` : undefined}
                >
                  <SelectValue placeholder="Pick a reason" />
                </SelectTrigger>
                <SelectContent>
                  {reasons.map((option) => (
                    <SelectItem key={option.id} value={option.id}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {missing ? <InlineError id={`${id}-problem`}>Pick a reason first.</InlineError> : null}
            </div>
            {noteMax ? (
              <div className="grid gap-2">
                <FieldLabel htmlFor={`${id}-note`} hint="Leave it empty if the reason says enough.">
                  Anything to add?
                </FieldLabel>
                <Textarea id={`${id}-note`} value={note} maxLength={noteMax} onChange={(event) => setNote(event.target.value)} />
                <CharactersLeft value={note} max={noteMax} />
              </div>
            ) : null}
            <p className="text-sm text-muted-foreground">{children}</p>
          </form>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" disabled={sending} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form={`${id}-form`} disabled={sending}>
            <BusyLabel busy={sending} doing="Sending…">
              Send report
            </BusyLabel>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
