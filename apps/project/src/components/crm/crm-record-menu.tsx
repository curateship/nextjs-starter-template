import * as React from "react"

import { PickRow } from "@/components/shared/notes/pick-rows"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useSyncedDraft } from "@/lib/hooks/use-synced-draft"
import { dropdownAction } from "@/lib/layout/dropdown-look"

/*
 * Rows for a record's ⋮. The shell's own records have had none since 30 Dec
 * 2026: their fields are lines in Details (`property-text-row.tsx`) and their
 * actions are in the footer (`record-footer.tsx`). These stay because Trade,
 * Directory, Pomodoro and Content still draw them.
 */

/**
 * A ghost row under the groups, as every record ⋮ in the design ends. It
 * passes its ref and any other props on, so it can open a box of its own as
 * a popover's trigger (the newsletter's "Send a test").
 */
export const ActionRow = React.forwardRef<
  HTMLButtonElement,
  { icon: React.ReactNode; destructive?: boolean } & Omit<React.ComponentProps<"button">, "type">
>(function ActionRow({ icon, destructive = false, children, ...props }, ref) {
  return (
    <Button
      ref={ref}
      type="button"
      variant="ghost"
      className={
        destructive ? `${dropdownAction} text-destructive hover:text-destructive` : dropdownAction
      }
      {...props}
    >
      {icon}
      {children}
    </Button>
  )
})

/** A typed value: the row shows it, or "None", and its small box holds the field. Leaving the field saves it. */
export function TextPickRow({
  label,
  value,
  placeholder,
  multiline = false,
  inputMode,
  onCommit,
}: {
  label: string
  value: string
  placeholder?: string
  multiline?: boolean
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"]
  onCommit: (value: string) => void
}) {
  const [text, setText] = useSyncedDraft(value)
  const id = React.useId()
  const commit = () => {
    const next = text.trim()
    if (next !== value.trim()) onCommit(next)
  }
  return (
    <PickRow label={label} value={value.trim() || "None"} empty={!value.trim()}>
      <div className="grid gap-1.5">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {multiline ? (
          <Textarea
            id={id}
            autoFocus
            rows={3}
            value={text}
            placeholder={placeholder}
            className="resize-none"
            onChange={(event) => setText(event.target.value)}
            onBlur={commit}
          />
        ) : (
          <Input
            id={id}
            autoFocus
            value={text}
            placeholder={placeholder}
            inputMode={inputMode}
            onChange={(event) => setText(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur()
            }}
          />
        )}
      </div>
    </PickRow>
  )
}
