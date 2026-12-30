import { OtherNamesFields } from "@/components/directory-people/other-names-fields"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import {
  PERSON_NAME_AFTER_MAX,
  PERSON_NAME_BEFORE_MAX,
  PERSON_NAME_MAX,
  personName,
  type OtherName,
} from "@/lib/directory-people/person-fields"

type Names = { firstName: string; lastName: string; nameBefore: string; nameAfter: string; otherNames: OtherName[] }

/**
 * A person's names (task people/01, Parts 2 and 4): first and last, what goes
 * before and after ("Dr." and "DDS"), and the other names every search reads.
 */
export function NamesFields({
  value,
  idPrefix = "person",
  disabled = false,
  onChange,
}: {
  value: Names
  idPrefix?: string
  disabled?: boolean
  onChange: (patch: Partial<Names>) => void
}) {
  const missing = !personName(value)
  const box = (key: "firstName" | "lastName" | "nameBefore" | "nameAfter", label: string, max: number, example: string, hint?: string) => (
    <div className="grid content-start gap-2">
      <FieldLabel htmlFor={`${idPrefix}-${key}`} hint={hint}>
        {label}
      </FieldLabel>
      <Input
        id={`${idPrefix}-${key}`}
        autoComplete="off"
        maxLength={max}
        placeholder={example}
        value={value[key]}
        disabled={disabled}
        aria-invalid={(missing && (key === "firstName" || key === "lastName")) || undefined}
        onChange={(event) => onChange({ [key]: event.target.value })}
      />
    </div>
  )
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3">
        {box("firstName", "First name", PERSON_NAME_MAX, "Anna")}
        {box("lastName", "Last name", PERSON_NAME_MAX, "Lee")}
        {box("nameBefore", "Before", PERSON_NAME_BEFORE_MAX, "Dr.", "Shown before the name. Lists still sort by the last name.")}
        {box("nameAfter", "After", PERSON_NAME_AFTER_MAX, "DDS", "Shown after the name and a comma.")}
      </div>
      <div className="grid gap-2">
        <FieldLabel hint="A nickname, a maiden name or another spelling. Every search finds them by it, shown or not.">
          Other names
        </FieldLabel>
        <OtherNamesFields names={value.otherNames} disabled={disabled} onChange={(otherNames) => onChange({ otherNames })} />
      </div>
    </div>
  )
}
