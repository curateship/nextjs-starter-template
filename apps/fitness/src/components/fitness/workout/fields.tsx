import * as React from "react"

import { Textarea } from "@/components/ui/textarea"

/** A note that saves when the field is left, not on every key. */
export function NoteField({
  id,
  label,
  value,
  placeholder,
  maxLength = 500,
  onCommit,
}: {
  id: string
  label: string
  value: string
  placeholder?: string
  maxLength?: number
  onCommit: (note: string) => void
}) {
  const [draft, setDraft] = React.useState(value)
  const [lastValue, setLastValue] = React.useState(value)
  if (value !== lastValue) {
    setLastValue(value)
    setDraft(value)
  }
  return (
    <Textarea
      id={id}
      aria-label={label}
      rows={1}
      maxLength={maxLength}
      value={draft}
      placeholder={placeholder ?? "How did it feel?"}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        if (draft !== value) onCommit(draft)
      }}
    />
  )
}
