import * as React from "react"

import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { showErrorToast } from "@/lib/toast/error-toast"

/** The names offered under a workout's name box: one click fills it in (Tyler, 1 Jan 2027, pick 110). */
export const WORKOUT_NAMES = ["Push", "Pull", "Legs", "Upper", "Lower"] as const

/** A dropdown that asks for one name. `suggestions` are buttons under the box that fill it in. */
export function NameView({
  title,
  label,
  start = "",
  placeholder,
  maxLength,
  submitLabel,
  suggestions = [],
  busy,
  onSave,
  children,
  ...dropdown
}: ActionView & {
  title: string
  label: string
  start?: string
  placeholder?: string
  maxLength: number
  submitLabel: string
  suggestions?: readonly string[]
  busy: boolean
  /** Answers whether it was saved. */
  onSave: (name: string) => Promise<boolean>
  /** Anything asked before the name, such as the weekday. */
  children?: React.ReactNode
}) {
  const id = React.useId()
  const [name, setName] = React.useState(start)
  const [invalid, setInvalid] = React.useState(false)
  return (
    <DropdownView
      title={title}
      back={dropdown.back}
      dirty={name.trim() !== start}
      busy={busy}
      onLeave={dropdown.onLeave}
      onSubmit={() => {
        const typed = name.trim().replace(/\s+/g, " ")
        if (!typed) {
          setInvalid(true)
          return showErrorToast("Give it a name first.")
        }
        void onSave(typed).then((done) => done && dropdown.onClose())
      }}
      footer={<FormButtons submitLabel={submitLabel} busy={busy} onCancel={dropdown.onClose} />}
    >
      {children}
      <div className="grid gap-2">
        <Label htmlFor={id}>{label}</Label>
        <Input
          id={id}
          value={name}
          maxLength={maxLength}
          autoFocus
          placeholder={placeholder}
          aria-invalid={invalid || undefined}
          onFocus={(event) => event.target.select()}
          onChange={(event) => {
            setName(event.target.value)
            setInvalid(false)
          }}
        />
      </div>
      {suggestions.length ? (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Names to pick from">
          {suggestions.map((suggestion) => (
            <Button key={suggestion} type="button" variant="outline" size="sm" onClick={() => setName(suggestion)}>
              {suggestion}
            </Button>
          ))}
        </div>
      ) : null}
    </DropdownView>
  )
}
