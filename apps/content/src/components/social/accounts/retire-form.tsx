import * as React from "react"

import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { isRetiredReason, RETIRED_REASON_LABELS, RETIRED_REASONS, type RetiredReason } from "@/lib/bans/options"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * Retire asks why (Bans task, part 15): banned, sold, given up, or other with
 * a short note. A lost account can then be told apart from a dropped one.
 * Clean up after a ban fills in Banned by itself.
 */
export function RetireForm({
  back,
  onLeave,
  onClose,
  title,
  submitLabel,
  describeError,
  onRetire,
}: ActionView & {
  /** "Retire u/name". */
  title: string
  submitLabel: string
  describeError: (error: unknown) => string
  onRetire: (why: { reason: RetiredReason; note: string }) => Promise<unknown>
}) {
  const id = React.useId()
  const [reason, setReason] = React.useState<RetiredReason | "">("")
  const [note, setNote] = React.useState("")
  const [invalid, setInvalid] = React.useState(false)
  const [run, busy] = useAsyncAction(describeError)

  function retire() {
    if (!reason) {
      setInvalid(true)
      showErrorToast("Pick why it is retired: banned, sold, given up, or other.")
      return
    }
    void run(async () => {
      await onRetire({ reason, note: reason === "other" ? note.trim() : "" })
      onClose()
    })
  }

  return (
    <DropdownView
      back={back}
      title={title}
      tip="A retired account leaves every list and picker, never posts and never warms up. Its comments stay. To bring it back, set Filter's Show to Retired."
      dirty={Boolean(reason || note)}
      busy={busy}
      onLeave={onLeave}
      onSubmit={retire}
      footer={<FormButtons submitLabel={submitLabel} busy={busy} destructive onCancel={onClose} />}
    >
      <div className="grid gap-4">
        <div className="grid gap-2">
          <Label htmlFor={`${id}-reason`}>Why</Label>
          <Select
            value={reason}
            onValueChange={(value) => {
              setReason(isRetiredReason(value) ? value : "")
              setInvalid(false)
            }}
          >
            <SelectTrigger id={`${id}-reason`} className="w-full" aria-invalid={invalid || undefined}>
              <SelectValue placeholder="Pick a reason" />
            </SelectTrigger>
            <SelectContent>
              {RETIRED_REASONS.map((value) => (
                <SelectItem key={value} value={value}>
                  {RETIRED_REASON_LABELS[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {reason === "other" ? (
          <div className="grid gap-2">
            <Label htmlFor={`${id}-note`}>A short note</Label>
            <Input id={`${id}-note`} value={note} maxLength={200} placeholder="Lost the email" onChange={(event) => setNote(event.target.value)} />
          </div>
        ) : null}
      </div>
    </DropdownView>
  )
}
