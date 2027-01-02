import * as React from "react"

import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** What the field shows for a value: nothing for none. */
const asText = (value: number | null) => (value === null ? "" : String(value))

/**
 * A whole-number field that can stay empty or invalid while it is being edited.
 *
 * Only a value inside the supplied limits is passed to `onChange`. Invalid text
 * stays on screen, the field is marked, and leaving it explains that the last
 * valid value remains in use. This preserves what was typed instead of snapping
 * to zero, a limit, or an older value midway through a correction.
 *
 * With `emptyMeans`, empty is an answer of its own, such as "No limit": the
 * field shows those words while it is empty, its value is then `null`, and
 * `onChange` is handed `null`.
 */
export function NumberField({
  id,
  label,
  hint,
  value,
  min,
  max,
  disabled,
  className,
  labelClassName,
  inputClassName,
  onChange,
  onCommit,
  invalid = false,
  emptyMeans,
}: {
  id: string
  label: string
  hint?: string
  min: number
  max: number
  disabled?: boolean
  className?: string
  labelClassName?: string
  inputClassName?: string
  onCommit?: () => void
  /** Marked from outside: a fine number that clashes with another field. */
  invalid?: boolean
} & (
  | { emptyMeans?: undefined; value: number; onChange: (value: number) => void }
  | {
      /** What an empty field stands for, shown in grey while it is empty: "No limit". */
      emptyMeans: string
      value: number | null
      onChange: (value: number | null) => void
    }
)) {
  const [draft, setDraft] = React.useState(asText(value))
  const [lastValue, setLastValue] = React.useState(value)
  if (value !== lastValue) {
    setLastValue(value)
    setDraft(asText(value))
  }

  /** The number typed, null for an empty field that may be empty, and undefined for anything else. */
  const read = (typed: string): number | null | undefined => {
    if (!typed.trim()) return emptyMeans === undefined ? undefined : null
    const typedNumber = Number(typed)
    return Number.isInteger(typedNumber) && typedNumber >= min && typedNumber <= max ? typedNumber : undefined
  }
  const valid = read(draft) !== undefined

  return (
    <div className={cn("grid gap-2", className)}>
      <FieldLabel htmlFor={id} hint={hint} className={labelClassName}>
        {label}
      </FieldLabel>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={draft}
        placeholder={emptyMeans}
        disabled={disabled}
        className={inputClassName}
        aria-invalid={!valid || invalid || undefined}
        onChange={(event) => {
          const next = event.target.value
          setDraft(next)
          const nextNumber = read(next)
          // Null only reaches a field that said empty is an answer.
          if (nextNumber !== undefined) (onChange as (value: number | null) => void)(nextNumber)
        }}
        onBlur={() => {
          if (!valid) {
            showErrorToast(
              emptyMeans === undefined
                ? `Enter a whole number from ${min} to ${max} for ${label}. The last valid value is still in use.`
                : `Enter a whole number from ${min} to ${max} for ${label}, or leave it empty. The last valid value is still in use.`
            )
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && valid) onCommit?.()
        }}
      />
    </div>
  )
}
