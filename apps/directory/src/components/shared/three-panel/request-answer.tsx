import * as React from "react"
import { CheckIcon, MessageSquareTextIcon, ReplyIcon, XIcon } from "lucide-react"
import { toast } from "sonner"

import { ActionQuestion } from "@/components/shared/action-question"
import { CharacterCount } from "@/components/shared/character-count"
import { PanelCard } from "@/components/shared/panel-card"
import type { RecordAction } from "@/components/shared/record-footer"
import { FieldLabel } from "@/components/ui/field-label"
import { Textarea } from "@/components/ui/textarea"

/**
 * How anything somebody sent in is answered, on every dashboard (Tyler's
 * polish pick, 31 Dec 2026): a card to write a note back in, then Reject and
 * Approve in the footer. Reject asks first, because it can't be taken back.
 */

/**
 * The notes being written, kept by request for as long as the list is open.
 * The right panel starts afresh for each row, and a half-written note used to
 * go with it. Dropped once that request is answered.
 */
export function useKeptNotes() {
  const [notes, setNotes] = React.useState<ReadonlyMap<string, string>>(() => new Map())
  return {
    /** One request's note and how to change it, for its record on the right. */
    noteFor: (id: string) => ({
      note: notes.get(id) ?? "",
      setNote: (note: string) => setNotes((was) => new Map(was).set(id, note)),
    }),
    drop: (ids: readonly string[]) => setNotes((was) => new Map([...was].filter(([id]) => !ids.includes(id)))),
  }
}

export type KeptNote = ReturnType<ReturnType<typeof useKeptNotes>["noteFor"]>

/** The note that goes back with the answer. */
export function NoteBackCard({
  note,
  setNote,
  max = 500,
  onlyWithReject = false,
  busy = false,
}: KeptNote & {
  max?: number
  /** Approving sends no note, so the card says so. */
  onlyWithReject?: boolean
  busy?: boolean
}) {
  const id = React.useId()
  return (
    <PanelCard storageId="request-note" icon={<ReplyIcon />} title="A note back">
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor={id}>{onlyWithReject ? "Emailed if you reject" : "Emailed either way"}</FieldLabel>
          <CharacterCount value={note} max={max} />
        </div>
        <Textarea id={id} rows={3} maxLength={max} value={note} disabled={busy} onChange={(event) => setNote(event.target.value)} />
      </div>
    </PanelCard>
  )
}

/** The note that went back, on one already answered. Nothing when none did. */
export function SentNoteCard({ note }: { note: string | null | undefined }) {
  return note ? (
    <PanelCard storageId="request-note-sent" icon={<MessageSquareTextIcon />} title="The note that was sent">
      <p className="text-sm whitespace-pre-line wrap-anywhere">{note}</p>
    </PanelCard>
  ) : null
}

/** Reject, then Approve: always buttons, before what can always be done to the record. */
export function answerActions({
  approve,
  reject,
  busy = false,
  describeError,
}: {
  approve: { label?: string; short?: string; act: () => void }
  /** `title` names the request, and `description` says what follows and who is emailed. */
  reject: { label?: string; title: string; description: string; work: () => Promise<unknown> }
  busy?: boolean
  describeError: (error: unknown) => string
}): RecordAction[] {
  const no = reject.label ?? "Reject"
  return [
    {
      tick: "reject",
      label: no,
      icon: XIcon,
      pinned: true,
      busy,
      view: (dropdown) => (
        <ActionQuestion
          {...dropdown}
          title={reject.title}
          description={reject.description}
          confirmLabel={no}
          destructive
          describeError={describeError}
          work={reject.work}
        />
      ),
    },
    { tick: "approve", label: approve.label ?? "Approve", short: approve.short, icon: CheckIcon, primary: true, pinned: true, busy, act: approve.act },
  ]
}

/** The answer is saved, and the person it is for wasn't reached. `missed` is how many weren't, of several answered at once. */
export const warnNotEmailed = (missed = 1) =>
  toast.warning(`Saved, but ${missed === 1 ? "the email" : `${missed} emails`} didn't go. Tell them yourself.`)
