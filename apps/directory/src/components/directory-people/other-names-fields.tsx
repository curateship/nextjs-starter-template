import { PlusIcon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { PERSON_NAME_MAX, PERSON_OTHER_NAMES_MAX, type OtherName } from "@/lib/directory-people/person-fields"

/** A person's other names, each shown on their page or only searched (task people/01, Part 4): in Admin and on "Your page". */
export function OtherNamesFields({
  names,
  showLabel = "Show on their page",
  disabled = false,
  onChange,
}: {
  names: OtherName[]
  /** What the tick beside each name says, which differs for the person themselves. */
  showLabel?: string
  disabled?: boolean
  onChange: (names: OtherName[]) => void
}) {
  const setOther = (index: number, patch: Partial<OtherName>) =>
    onChange(names.map((other, at) => (at === index ? { ...other, ...patch } : other)))
  return (
    <>
      {names.map((other, index) => (
        <div key={index} className="grid gap-2">
          <div className="flex items-center gap-2">
            <Input
              value={other.name}
              maxLength={PERSON_NAME_MAX}
              autoComplete="off"
              disabled={disabled}
              aria-label={`Other name ${index + 1}`}
              onChange={(event) => setOther(index, { name: event.target.value })}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={disabled}
              aria-label={`Remove ${other.name || `other name ${index + 1}`}`}
              onClick={() => onChange(names.filter((_, at) => at !== index))}
            >
              <XIcon className="size-4" />
            </Button>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={other.shown}
              disabled={disabled}
              onCheckedChange={(checked) => setOther(index, { shown: checked === true })}
            />
            {showLabel}
          </label>
        </div>
      ))}
      {names.length < PERSON_OTHER_NAMES_MAX ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-fit"
          disabled={disabled}
          onClick={() => onChange([...names, { name: "", shown: false }])}
        >
          <PlusIcon className="size-4" />
          Add another name
        </Button>
      ) : null}
    </>
  )
}
