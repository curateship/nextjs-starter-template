import { CharacterCount } from "@/components/shared/character-count"
import { FieldLabel } from "@/components/ui/field-label"
import { Textarea } from "@/components/ui/textarea"
import { REAL_ESTATE_WRITE_UP_MAX } from "@/lib/real-estate/real-estate-fields"

/** The description's box: plain words, and an empty line starts a new paragraph. */
export function RealEstateWriteUpField({
  id,
  value,
  rows,
  disabled,
  onChange,
}: {
  id: string
  value: string
  rows: number
  disabled?: boolean
  onChange: (value: string) => void
}) {
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <FieldLabel htmlFor={id} hint="An empty line starts a new paragraph.">
          Description
        </FieldLabel>
        <CharacterCount value={value} max={REAL_ESTATE_WRITE_UP_MAX} />
      </div>
      <Textarea
        id={id}
        rows={rows}
        maxLength={REAL_ESTATE_WRITE_UP_MAX}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  )
}
