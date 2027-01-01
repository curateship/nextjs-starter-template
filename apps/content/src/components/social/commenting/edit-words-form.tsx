import * as React from "react"

import { CharsOf } from "@/components/content-app/chars-of"
import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

/** Changing the words of a sent reply or a post that is up, where it was clicked. The account that sent it types the new ones over the old. */
export function EditWordsForm({
  words,
  title,
  label,
  tip,
  limit,
  lengthOf = (text) => text.length,
  onSave,
  back,
  onLeave,
  onClose,
}: ActionView & {
  words: string
  /** "Edit your reply". */
  title: string
  /** "The reply". */
  label: string
  tip: string
  /** The most the network takes, or null where it sets none. */
  limit: number | null
  /** How long words count as, where the network counts a link short. */
  lengthOf?: (text: string) => number
  /** Queues the edit. False when it was refused, having said why: the words stay in the box. */
  onSave: (text: string) => Promise<boolean>
}) {
  const [text, setText] = React.useState(words)
  const [saving, setSaving] = React.useState(false)
  const id = React.useId()
  const length = lengthOf(text.trim())
  return (
    <DropdownView
      title={title}
      tip={tip}
      back={back}
      dirty={text !== words}
      busy={saving}
      onLeave={onLeave}
      onSubmit={async () => {
        setSaving(true)
        try {
          if (await onSave(text.trim())) onClose()
        } finally {
          setSaving(false)
        }
      }}
      footer={<FormButtons submitLabel="Save changes" busy={saving} onCancel={onLeave} />}
    >
      <div className="grid gap-2">
        <Label htmlFor={id}>{label}</Label>
        <Textarea id={id} rows={4} value={text} aria-invalid={(limit !== null && length > limit) || undefined} onChange={(event) => setText(event.target.value)} />
        <p className="text-xs text-muted-foreground tabular-nums">
          {limit === null ? `${length} characters` : <CharsOf used={length} max={limit} />}
        </p>
      </div>
    </DropdownView>
  )
}
