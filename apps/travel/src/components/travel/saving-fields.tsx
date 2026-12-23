import * as React from "react"

import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * A text field that saves itself: when it is left, or on Enter, if the text
 * changed. A refused save keeps what was typed and the error toast says why
 * (UI standard, "Settings"), unless `putBack` is set. Escape puts back the
 * saved text. Text being typed is never replaced by a reload.
 */
export function SavingInput({
  value,
  onSave,
  putBack = false,
  ...props
}: Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "onBlur" | "defaultValue"> & {
  value: string
  /** Resolves false when the save was refused, so the typed text stays. */
  onSave: (next: string) => Promise<boolean>
  /** A refused save shows the saved value again, for an amount or a length (Travel polish 2, parts 1 and 2). */
  putBack?: boolean
}) {
  // What was typed, or null while the box shows the saved value. `over` is the value a finished save replaced.
  const [draft, setDraft] = React.useState<{ text: string; over?: string } | null>(null)
  // Saved text stays until the new value arrives, or the old one would show again for a moment.
  if (draft?.over !== undefined && draft.over !== value) setDraft(null)
  // The save on its way. Enter then leaving the field is one save, and text typed meanwhile saves after it.
  const sending = React.useRef<{ draft: typeof draft; done: Promise<void> } | null>(null)
  function commit() {
    const before = sending.current
    if (!draft || draft.over !== undefined || before?.draft === draft) return
    if (!before && draft.text === value) {
      setDraft(null)
      return
    }
    async function send(mine: { text: string }) {
      if (before) await before.done
      const ok = await onSave(mine.text)
      if (sending.current?.draft === mine) sending.current = null
      // Anything typed since stays.
      if (ok) setDraft((was) => (was === mine ? { ...mine, over: value } : was))
      else if (putBack) setDraft((was) => (was === mine ? null : was))
    }
    sending.current = { draft, done: send(draft) }
  }
  return (
    <Input
      {...props}
      value={draft?.text ?? value}
      onChange={(event) => setDraft({ text: event.target.value })}
      onBlur={() => commit()}
      onKeyDown={(event) => {
        props.onKeyDown?.(event)
        if (event.key === "Enter") {
          event.preventDefault()
          commit()
        }
        if (event.key === "Escape" && draft && draft.over === undefined && draft.text !== value) {
          event.preventDefault()
          event.stopPropagation()
          setDraft(null)
        }
      }}
    />
  )
}

/** The same for a few lines of text. Enter makes a new line; leaving the box saves. */
export function SavingTextarea({
  value,
  onSave,
  ...props
}: Omit<React.ComponentProps<typeof Textarea>, "value" | "onChange" | "onBlur" | "defaultValue"> & {
  value: string
  onSave: (next: string) => Promise<boolean>
}) {
  const [draft, setDraft] = React.useState(value)
  const [saved, setSaved] = React.useState(value)
  if (value !== saved) {
    setSaved(value)
    setDraft(value)
  }
  return (
    <Textarea
      {...props}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        if (draft !== value) void onSave(draft)
      }}
    />
  )
}

/**
 * A name written in place, in the heading it stands in: the open activity's
 * and the trip's. It is as wide as its words and shortens with the heading,
 * or with `wrap` runs over as many lines as it needs. Click it and type: Enter
 * or leaving it saves, Escape puts it back, and an emptied name goes back to
 * the saved one. A refused save keeps what was typed and the error toast says
 * why.
 */
export function NameInPlace({
  value,
  maxLength,
  readOnly,
  wrap = false,
  onSave,
}: {
  value: string
  maxLength: number
  readOnly: boolean
  wrap?: boolean
  /** Resolves false when the save was refused, so the typed name stays. */
  onSave: (name: string) => Promise<boolean>
}) {
  const [draft, setDraft] = React.useState<string | null>(null)
  async function commit() {
    const name = (draft ?? "").replace(/\s+/g, " ").trim()
    if (draft === null || !name || name === value) {
      setDraft(null)
      return
    }
    if (await onSave(name)) setDraft(null)
  }
  const box = {
    "aria-label": "Name",
    value: draft ?? value,
    maxLength,
    readOnly,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(event.target.value),
    onBlur: () => void commit(),
    onKeyDown: (event: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (event.key === "Enter") {
        event.preventDefault()
        event.currentTarget.blur()
      }
      if (event.key === "Escape" && draft !== null) {
        event.preventDefault()
        event.stopPropagation()
        setDraft(null)
      }
    },
    // The heading's own words, not a box: grey while pointed at or typed in, as the details' lines are, with
    // the keyboard ring drawn inside so the header never cuts it off.
    className: cn(
      "max-w-full min-w-0 rounded-md bg-transparent px-1.5 [font:inherit] [field-sizing:content] outline-none",
      wrap ? "block resize-none py-0.5 break-words" : "h-8 truncate",
      !readOnly && "hover:bg-muted focus:bg-muted",
      focusRingInset
    ),
  }
  return wrap ? <textarea {...box} rows={1} /> : <input {...box} />
}
