import { CharacterCount } from "@/components/shared/character-count"
import { FieldLabel } from "@/components/ui/field-label"
import { Textarea } from "@/components/ui/textarea"
import { JOB_DESCRIPTION_MAX } from "@/lib/jobs/job-fields"

/** The description's box, with the one Ontario rule about its words. */
export function JobDescriptionField({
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
        <CharacterCount value={value} max={JOB_DESCRIPTION_MAX} />
      </div>
      <Textarea
        id={id}
        rows={rows}
        maxLength={JOB_DESCRIPTION_MAX}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
      <p className="text-xs text-muted-foreground">Ontario employers can't ask for Canadian experience.</p>
    </div>
  )
}
