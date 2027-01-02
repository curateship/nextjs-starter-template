import * as React from "react"
import { UserIcon } from "lucide-react"

import type { PickQuestion } from "@/components/shared/picked-value"
import { PropertyBoxRow } from "@/components/shared/property-rows"
import { StatusLabel, type StatusTone } from "@/components/shared/status-label"
import { FormCell, NoneCell } from "@/components/shared/table-cells"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { getContactErrorMessage, saveContact } from "@/lib/api/people/contacts"
import { type ContactSegmentStatus, segmentStatusLabels, segmentStatusPillClassName } from "@/lib/contacts/contact-segments"
import { useAsyncAction } from "@/lib/hooks/use-async-action"

/** A subscriber's values as a table and their own panel draw and change them. */

const TONES: Record<ContactSegmentStatus, StatusTone> = {
  subscribed: "live",
  unsubscribed: "quiet",
  bounced: "wrong",
  complained: "wrong",
  cold: "waiting",
}

/** Where somebody stands on the list, in the colours the whole CRM gives it. */
export function SubscriberStatus({ status }: { status: ContactSegmentStatus }) {
  return (
    <StatusLabel tone={TONES[status]} className={segmentStatusPillClassName[status]}>
      {segmentStatusLabels[status]}
    </StatusLabel>
  )
}

const isMailed = (status: ContactSegmentStatus) => status === "subscribed" || status === "cold"

/** Somebody who asked to stop is emailed again only after a question. */
export function putBackQuestion(who: string, from: ContactSegmentStatus, to: ContactSegmentStatus): PickQuestion | null {
  if (isMailed(from) || !isMailed(to)) return null
  const why =
    from === "unsubscribed"
      ? "They asked to stop getting these emails."
      : from === "complained"
        ? "They marked an email as spam."
        : "An email to this address bounced."
  return { title: `Put ${who} back on the list?`, description: `${why} They get the next one again.`, confirmLabel: "Put back" }
}

const NAME_MAX = 255

type FullName = { firstName: string; lastName: string }

/** A name is kept as a first and a last one, so its box has both. Either can be left empty. */
function NameBoxes({ id, name, onType }: { id: string; name: FullName; onType: (patch: Partial<FullName>) => void }) {
  return (
    <>
      <div className="grid gap-2">
        <FieldLabel htmlFor={`${id}-first`}>First name</FieldLabel>
        <Input
          id={`${id}-first`}
          autoFocus
          maxLength={NAME_MAX}
          value={name.firstName}
          onChange={(event) => onType({ firstName: event.target.value })}
        />
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor={`${id}-last`}>Last name</FieldLabel>
        <Input id={`${id}-last`} maxLength={NAME_MAX} value={name.lastName} onChange={(event) => onType({ lastName: event.target.value })} />
      </div>
    </>
  )
}

const wordsOf = (name: FullName) => [name.firstName.trim(), name.lastName.trim()].filter(Boolean).join(" ")

/** Their name in a table's cell. */
export function SubscriberNameCell({ email, name, onSave }: { email: string; name: FullName; onSave: (name: FullName) => Promise<unknown> }) {
  return (
    <FormCell<FullName>
      label={`Name of ${email}`}
      value={name}
      onSave={onSave}
      box={(draft, update) => <NameBoxes id="subscriber-name" name={draft} onType={update} />}
    >
      {(shown) => (wordsOf(shown) ? <span className="truncate">{wordsOf(shown)}</span> : <NoneCell />)}
    </FormCell>
  )
}

/** Their name as a line of Details, saved as its box closes. One that is refused opens again with what was typed. */
export function SubscriberNameRow({ email, name, onSaved }: { email: string; name: FullName; onSaved: () => Promise<void> }) {
  const [open, setOpen] = React.useState(false)
  const [draft, setDraft] = React.useState<FullName | null>(null)
  const [run, saving] = useAsyncAction(getContactErrorMessage)
  const close = async () => {
    setOpen(false)
    if (!draft || wordsOf(draft) === wordsOf(name)) return setDraft(null)
    const ok = await run(async () => {
      await saveContact({ email, ...draft })
      await onSaved()
    })
    if (ok) setDraft(null)
    else setOpen(true)
  }
  const shown = wordsOf(draft ?? name)
  return (
    <PropertyBoxRow
      icon={<UserIcon />}
      label="Name"
      value={shown || "None"}
      tone={shown ? "plain" : "empty"}
      busy={saving}
      open={open}
      onOpenChange={(next) => (next ? setOpen(true) : void close())}
    >
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          void close()
        }}
      >
        <NameBoxes id="contact-name" name={draft ?? name} onType={(patch) => setDraft((was) => ({ ...(was ?? name), ...patch }))} />
        <button type="submit" className="sr-only" tabIndex={-1}>
          Save
        </button>
      </form>
    </PropertyBoxRow>
  )
}
