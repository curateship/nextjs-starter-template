import * as React from "react"

import { CharacterCount } from "@/components/shared/character-count"
import { PropertyBoxRow, type PropertyTone } from "@/components/shared/property-rows"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useEscaped } from "@/lib/hooks/use-escaped"
import { useSyncedDraft } from "@/lib/hooks/use-synced-draft"

type TextField = {
  /** What the field starts on. */
  value: string
  /** Behind an "i" beside the field's name. */
  tip?: string
  placeholder?: string
  /** Drawn before the field, such as "$". */
  before?: string
  multiline?: boolean
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"]
  maxLength?: number
  /** Takes the keyboard as the box opens; false for a second field. */
  focus?: boolean
  /** Says how much of `maxLength` is used, beside the field's name. */
  counted?: boolean
} & (
  | {
      /** Trimmed, and only when it changed. False puts the old words back. */
      onCommit: (value: string) => void | boolean
      onType?: undefined
    }
  | {
      onCommit?: undefined
      /** Every key as it is typed, for a record that saves itself while it is typed in (`useFormAutoSave`). `value` holds the words. */
      onType: (value: string) => void
    }
)

/**
 * A typed value as a line of a record's Details: the line shows it, or
 * "None", and its box holds the field (`TextBox`).
 */
export function PropertyTextRow({
  icon,
  label,
  shown,
  tone,
  wraps,
  busy,
  id,
  open,
  onOpenChange,
  name = label,
  ...field
}: {
  icon: React.ReactNode
  label: string
  /** What the line reads, when it isn't the value itself: "$1,200". */
  shown?: string
  tone?: PropertyTone
  /** The record's own name goes onto a second line before it is cut. */
  wraps?: boolean
  busy?: boolean
  /** The line's own id, for whatever scrolls to it. */
  id?: string
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** The name over the field, when it can say more than the line has room for. */
  name?: string
} & TextField) {
  const words = (shown ?? field.value).trim()
  return (
    <PropertyBoxRow
      id={id}
      icon={icon}
      label={label}
      value={words || "None"}
      tone={tone ?? (words ? "plain" : "empty")}
      wraps={wraps}
      busy={busy}
      open={open}
      onOpenChange={onOpenChange}
    >
      <TextBox {...field} name={name} />
    </PropertyBoxRow>
  )
}

/**
 * The field in a small box, a line's or a table cell's. Leaving it, Enter or
 * closing the box saves it, and Escape keeps the old words. With `onType` it
 * hands over every key instead, for a record that saves itself.
 */
export function TextBox({
  name,
  value,
  tip,
  placeholder,
  before,
  multiline = false,
  inputMode,
  maxLength,
  focus = true,
  counted = false,
  onCommit,
  onType,
  onEnter,
}: {
  /** Over the field. */
  name: string
  /** What Enter does with the words, in place of saving and letting go of the field. A table's cell goes down a row. */
  onEnter?: (value: string) => void
} & TextField) {
  const [text, setText] = useSyncedDraft(value)
  const fieldId = React.useId()
  const escaped = useEscaped()
  const commit = () => {
    if (!onCommit) return
    const next = text.trim()
    if (escaped.current) {
      setText(value)
      return
    }
    if (next !== value.trim() && onCommit(next) === false) setText(value)
  }
  const type = onType ?? setText
  const field = {
    id: fieldId,
    autoFocus: focus,
    value: onType ? value : text,
    placeholder,
    maxLength,
    onBlur: commit,
  }
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <FieldLabel htmlFor={fieldId} hint={tip}>
          {name}
        </FieldLabel>
        {counted && maxLength ? <CharacterCount value={field.value} max={maxLength} /> : null}
      </div>
      {multiline ? (
        <Textarea {...field} rows={3} className="resize-none" onChange={(event) => type(event.target.value)} />
      ) : (
        <div className="flex items-center gap-1.5">
          {before ? <span className="text-sm text-muted-foreground">{before}</span> : null}
          <Input
            {...field}
            inputMode={inputMode}
            onChange={(event) => type(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return
              if (onEnter) onEnter(text.trim())
              else event.currentTarget.blur()
            }}
          />
        </div>
      )}
    </div>
  )
}
