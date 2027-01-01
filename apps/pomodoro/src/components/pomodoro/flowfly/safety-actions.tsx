import * as React from "react"
import { ShieldAlertIcon, TriangleAlertIcon } from "lucide-react"

import { CheckedField } from "@/components/pomodoro/flowfly/flowfly-forms"
import { FormButtons, FormSection, WIDE_DROPDOWN } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView, RecordAction } from "@/components/shared/record-footer"
import { FieldLabel } from "@/components/ui/field-label"
import { InlineError } from "@/components/ui/inline-error"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { getSafetyErrorMessage, loadPomodoroWarnings, suspendPomodoroMembers, warnPomodoroMembers } from "@/lib/api/pomodoro/admin-safety"
import { formatDateTime } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { SUSPENSION_CHOICES, WARNING_STARTER } from "@/lib/pomodoro/safety"

/**
 * Warn and Suspend (admin task 05), the same two wherever they are offered: an
 * open member, a report and a line of a room's chat. See
 * `workspace/docs/admin-safety-tools.md`.
 */
type Person = { id: string; name: string }
type Done = () => unknown

export const warnAction = (person: Person, onDone?: Done, label = "Warn"): RecordAction => ({
  tick: "warn",
  label,
  short: "Warn",
  icon: TriangleAlertIcon,
  width: WIDE_DROPDOWN,
  view: (dropdown) => <WarnView {...dropdown} person={person} onDone={onDone} />,
})

export const suspendAction = (person: Person, onDone?: Done, label = "Suspend"): RecordAction => ({
  tick: "suspend",
  label,
  short: "Suspend",
  icon: ShieldAlertIcon,
  view: (dropdown) => <SuspendView {...dropdown} person={person} onDone={onDone} />,
})

function WarnView({ person, onDone, back, onLeave, onClose }: ActionView & { person: Person; onDone?: Done }) {
  const [message, setMessage] = React.useState(WARNING_STARTER)
  const [problem, setProblem] = React.useState<string | null>(null)
  const [run, busy] = useAsyncAction(getSafetyErrorMessage)
  const past = useLoad(() => loadPomodoroWarnings(person.id), getSafetyErrorMessage, { keys: [person.id] })

  const send = () => {
    if (!message.trim()) return setProblem("Write the warning first.")
    void run(async () => {
      await warnPomodoroMembers([person.id], message.trim())
      await onDone?.()
      onClose()
    })
  }

  return (
    <DropdownView
      title={`Warn ${person.name}`}
      tip="They get it in the bell and by email. It never says which admin sent it."
      back={back}
      dirty={message !== WARNING_STARTER}
      busy={busy}
      onLeave={onLeave}
      onSubmit={send}
      footer={<FormButtons submitLabel="Send warning" busy={busy} onCancel={onLeave} />}
    >
      <CheckedField label="What they read" problem={problem}>
        {(field) => (
          <Textarea
            {...field}
            rows={4}
            maxLength={500}
            value={message}
            onChange={(event) => {
              setMessage(event.target.value)
              setProblem(null)
            }}
          />
        )}
      </CheckedField>
      <FormSection title="Earlier warnings">
        {/* A failed read is said, never shown as "None": this might not be the first. */}
        {past.error ? (
          <InlineError>Earlier warnings could not be loaded.</InlineError>
        ) : !past.data ? (
          <p className="text-sm text-muted-foreground">Reading…</p>
        ) : past.data.length ? (
          <ul className="grid gap-3">
            {past.data.map((warning) => (
              <li key={warning.id} className="grid gap-0.5 text-sm">
                <span className="text-xs text-muted-foreground">{formatDateTime(warning.createdAt)}</span>
                <span>{warning.message}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">None. This would be the first.</p>
        )}
      </FormSection>
    </DropdownView>
  )
}

function SuspendView({ person, onDone, back, onLeave, onClose }: ActionView & { person: Person; onDone?: Done }) {
  const [length, setLength] = React.useState<string>("7")
  const [reason, setReason] = React.useState("")
  const [problem, setProblem] = React.useState<string | null>(null)
  const [run, busy] = useAsyncAction(getSafetyErrorMessage)
  const lengthId = React.useId()
  const choice = SUSPENSION_CHOICES.find((item) => item.value === length) ?? SUSPENSION_CHOICES[1]

  const suspend = () => {
    if (!reason.trim()) return setProblem("Say why. They read it on every refusal.")
    void run(async () => {
      await suspendPomodoroMembers([person.id], choice.days, reason.trim())
      await onDone?.()
      onClose()
    })
  }

  return (
    <DropdownView
      title={`Suspend ${person.name} from rooms`}
      tip="They cannot join, open or chat in any room, and are taken out of one they are in. Their own timer, tasks and history work as normal. End it any time under Bans."
      back={back}
      dirty={reason.trim() !== ""}
      busy={busy}
      onLeave={onLeave}
      onSubmit={suspend}
      footer={<FormButtons submitLabel="Suspend" destructive busy={busy} onCancel={onLeave} />}
    >
      <div className="grid gap-1.5">
        <FieldLabel htmlFor={lengthId}>How long</FieldLabel>
        <Select value={length} onValueChange={setLength}>
          <SelectTrigger id={lengthId} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SUSPENSION_CHOICES.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <CheckedField label="Reason they read" problem={problem}>
        {(field) => (
          <Input
            {...field}
            maxLength={300}
            value={reason}
            placeholder="Repeated abuse in room chat."
            onChange={(event) => {
              setReason(event.target.value)
              setProblem(null)
            }}
          />
        )}
      </CheckedField>
    </DropdownView>
  )
}
