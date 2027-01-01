import * as React from "react"
import { PencilIcon } from "lucide-react"

import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView, RecordAction } from "@/components/shared/record-footer"
import { FieldLabel } from "@/components/ui/field-label"
import { InlineError } from "@/components/ui/inline-error"
import { Input } from "@/components/ui/input"

/**
 * A field with what is wrong said under it. `problem` going from nothing to
 * something puts the keyboard back in the field (Tyler's polish pick 91,
 * 1 Jan 2027).
 */
export function CheckedField({
  label,
  hint,
  problem,
  children,
}: {
  label: string
  hint?: string
  problem: string | null
  /** The field, handed what joins it to its name and its error. */
  children: (field: { id: string; "aria-invalid": true | undefined; "aria-describedby": string | undefined }) => React.ReactNode
}) {
  const id = React.useId()
  const problemId = `${id}-problem`
  React.useEffect(() => {
    if (problem) document.getElementById(id)?.focus()
  }, [id, problem])
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-1.5">
      <FieldLabel htmlFor={id} hint={hint}>
        {label}
      </FieldLabel>
      {children({ id, "aria-invalid": problem ? true : undefined, "aria-describedby": problem ? problemId : undefined })}
      {problem ? <InlineError id={problemId}>{problem}</InlineError> : null}
    </div>
  )
}

/** Renames a row from its ⋮ or its right-click. The open record's name does the same with a click. */
export function renameAction(rename: Omit<React.ComponentProps<typeof RenameView>, "dropdown">): RecordAction {
  return { tick: "rename", label: "Rename", icon: PencilIcon, view: (dropdown) => <RenameView {...rename} dropdown={dropdown} /> }
}

function RenameView({
  name,
  noun,
  max,
  save,
  describeError,
  dropdown: { back, onLeave, onClose },
}: {
  name: string
  /** "project", for "A project needs a name." */
  noun: string
  max: number
  save: (name: string) => Promise<unknown>
  describeError: (error: unknown) => string
  dropdown: ActionView
}) {
  const [text, setText] = React.useState(name)
  const [problem, setProblem] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  const submit = async () => {
    const next = text.trim()
    if (!next) return setProblem(`A ${noun} needs a name.`)
    if (next === name) return onClose()
    setBusy(true)
    try {
      await save(next)
      onClose()
    } catch (error) {
      setProblem(describeError(error))
      setBusy(false)
    }
  }
  return (
    <DropdownView
      title={`Rename ${noun}`}
      back={back}
      dirty={text !== name}
      busy={busy}
      onLeave={onLeave}
      onSubmit={() => void submit()}
      footer={<FormButtons submitLabel="Rename" busy={busy} onCancel={onLeave} />}
    >
      <CheckedField label="Name" problem={problem}>
        {(field) => (
          <Input
            {...field}
            autoFocus
            autoComplete="off"
            maxLength={max}
            value={text}
            onFocus={(event) => event.currentTarget.select()}
            onChange={(event) => {
              setText(event.target.value)
              setProblem(null)
            }}
          />
        )}
      </CheckedField>
    </DropdownView>
  )
}
