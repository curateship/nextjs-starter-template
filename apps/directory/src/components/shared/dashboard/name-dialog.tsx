import * as React from "react"

import { FormDropdown } from "@/components/shared/clicked-dropdown"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

/**
 * Asks for one name: a new newsletter, a template, a renamed automation. A
 * dropdown hung from whatever was clicked to ask for it (Tyler, 30 Dec 2026:
 * "I want all modals to be dropdowns"); it kept its old name because the apps
 * use it.
 *
 * A typed name is work, so a click outside never throws it away. Enter
 * submits. The box turns red when it is left empty or a submit finds it
 * empty; saying why is the owner's job, in its `onSubmit`.
 */
export function NameDialog({
  open,
  title,
  description,
  inputId,
  value,
  onValueChange,
  maxLength,
  placeholder,
  dirty = Boolean(value.trim()),
  busy,
  submitLabel,
  onSubmit,
  onClose,
}: {
  open: boolean
  title: string
  /** Behind an "i" after the title. */
  description: React.ReactNode
  /** The window's card heading. Not drawn any more; apps still hand it in. */
  cardTitle?: string
  inputId: string
  value: string
  onValueChange: (value: string) => void
  maxLength: number
  placeholder: string
  /** Whether closing would throw something away. A typed name, by default. */
  dirty?: boolean
  busy: boolean
  submitLabel: string
  onSubmit: () => void
  onClose: () => void
  /** The window's width. Not used any more; apps still hand it in. */
  className?: string
}) {
  const [touched, setTouched] = React.useState(false)
  const [attempted, setAttempted] = React.useState(false)

  // Each opening starts clean. State follows a prop, so it adjusts during
  // render, not in an effect.
  const [wasOpen, setWasOpen] = React.useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setTouched(false)
      setAttempted(false)
    }
  }

  return (
    <FormDropdown
      open={open}
      title={title}
      tip={description}
      dirty={dirty}
      busy={busy}
      submitLabel={submitLabel}
      onSubmit={() => {
        if (busy) return
        setAttempted(true)
        onSubmit()
      }}
      onClose={onClose}
    >
      <div className="grid gap-2">
        <Label htmlFor={inputId}>Name</Label>
        <Input
          id={inputId}
          autoFocus
          maxLength={maxLength}
          value={value}
          placeholder={placeholder}
          onChange={(event) => onValueChange(event.target.value)}
          onBlur={() => setTouched(true)}
          aria-invalid={(!value.trim() && (touched || attempted)) || undefined}
        />
      </div>
    </FormDropdown>
  )
}
