import * as React from "react"

import { BoxProblem } from "@/components/shared/box-problem"
import { BoxDropdown } from "@/components/shared/property-rows"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { askAs } from "@/lib/asked-change"

/** A record's name, to change from its row. Somebody's is a first and a last name, in two boxes. */
export type RowRename = {
  /** The name as the row shows it. */
  value: string
  fields: { label: string; value: string; max: number }[]
  /** One for each box, trimmed, never all empty, and only when one changed. The page address stays as it is. */
  onRename: (names: string[]) => Promise<unknown> | void
}

/** The usual record, with one name. */
export const oneName = (value: string, max: number, onRename: (name: string) => Promise<unknown> | void): RowRename => ({
  value,
  fields: [{ label: "Name", value, max }],
  onRename: ([name = ""]) => onRename(name),
})

/**
 * A row's name in a small box where it was right-clicked (Tyler's polish pick,
 * 1 Jan 2027: "Rename from the table"). Enter or a click outside saves it, and
 * Escape keeps the old one. An empty one is refused in the box.
 */
export function RenameBox({ rename, onClose, children }: { rename: RowRename; onClose: () => void; children: React.ReactElement }) {
  const [names, setNames] = React.useState(() => rename.fields.map((field) => field.value))
  const [refused, setRefused] = React.useState(false)
  const kept = React.useRef(false)
  const id = React.useId()
  const typed = names.map((name) => name.trim())
  const empty = typed.every((name) => !name)
  const wrong = refused && empty

  const save = (next: string[]) => void askAs({ what: `Name of ${rename.value}`, again: () => save(next) }, () => rename.onRename(next))
  const leave = () => {
    const changed = typed.some((name, index) => name !== rename.fields[index]!.value.trim())
    if (!kept.current && !empty && changed) save(typed)
    onClose()
  }
  return (
    <BoxDropdown open onOpenChange={(open) => (open ? undefined : leave())} label={`Rename ${rename.value}`} align="start" trigger={() => children}>
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          if (empty) setRefused(true)
          else leave()
        }}
      >
        {rename.fields.map((field, index) => (
          <div key={field.label} className="grid gap-1.5">
            <FieldLabel htmlFor={`${id}-${index}`}>{field.label}</FieldLabel>
            <Input
              id={`${id}-${index}`}
              autoFocus={index === 0}
              autoComplete="off"
              maxLength={field.max}
              value={names[index]}
              aria-invalid={wrong}
              aria-describedby={wrong ? `${id}-problem` : undefined}
              onFocus={(event) => event.target.select()}
              onChange={(event) => setNames(names.map((name, at) => (at === index ? event.target.value : name)))}
              onKeyDown={(event) => {
                if (event.key === "Escape") kept.current = true
              }}
            />
          </div>
        ))}
        <BoxProblem id={id} words={wrong ? "A name can't be left empty." : undefined} />
        {/* Enter in a form of two boxes needs a button to press. */}
        <button type="submit" className="sr-only" tabIndex={-1}>
          Save
        </button>
      </form>
    </BoxDropdown>
  )
}
