import { FieldProblem } from "@/components/directory/public/field-problem"
import { CharacterCount } from "@/components/shared/character-count"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"

/**
 * One box of a visitor's form: its label, how much of its cap is used, and
 * what is wrong with it once it has been left. The caps are the server's own,
 * so a long paste stops at the box instead of coming back as the validator's
 * words.
 */
export function FormTextField({
  id,
  label,
  hint,
  max,
  value,
  onChange,
  problem = null,
  onBlur,
  ...input
}: {
  id: string
  label: string
  hint?: string
  max: number
  value: string
  onChange: (value: string) => void
  problem?: string | null
  onBlur?: () => void
  type?: string
  autoComplete?: string
  placeholder?: string
  disabled: boolean
}) {
  return (
    <div className="relative grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <FieldLabel htmlFor={id} hint={hint}>
          {label}
        </FieldLabel>
        <CharacterCount value={value} max={max} />
      </div>
      <Input
        id={id}
        maxLength={max}
        value={value}
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem ? `${id}-problem` : undefined}
        onBlur={onBlur}
        onChange={(event) => onChange(event.target.value)}
        {...input}
      />
      <FieldProblem id={id} problem={problem} />
    </div>
  )
}
