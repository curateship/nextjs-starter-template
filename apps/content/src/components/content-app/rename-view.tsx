import * as React from "react"

import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useAsyncAction } from "@/lib/hooks/use-async-action"

/** Rename, in the dropdown it was clicked in. */
export function RenameView({
  name: given,
  max,
  dropdown,
  save,
  describeError,
  note,
}: {
  name: string
  max: number
  dropdown: ActionView
  save: (name: string) => Promise<unknown>
  describeError: (error: unknown) => string
  /** Said of the name as it is typed, such as which of its words to avoid. */
  note?: (name: string) => React.ReactNode
}) {
  const [name, setName] = React.useState(given)
  const [empty, setEmpty] = React.useState(false)
  const [run, busy] = useAsyncAction(describeError)
  const id = React.useId()
  const submit = () => {
    const clean = name.trim()
    if (!clean) return setEmpty(true)
    void run(async () => {
      if (clean !== given) await save(clean)
      dropdown.onClose()
    })
  }
  return (
    <DropdownView
      title={`Rename ${given || "it"}`}
      back={dropdown.back}
      dirty={name.trim() !== given}
      busy={busy}
      onLeave={dropdown.onLeave}
      onSubmit={submit}
      footer={
        <Button type="submit" size="sm" disabled={busy}>
          Rename
        </Button>
      }
    >
      <div className="grid gap-1.5">
        <Label htmlFor={id}>Name</Label>
        <Input
          id={id}
          autoFocus
          value={name}
          maxLength={max}
          aria-invalid={empty || undefined}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => {
            setName(event.target.value)
            setEmpty(false)
          }}
        />
        {empty ? <p className="text-xs text-destructive">Type a name first.</p> : null}
        {note?.(name)}
      </div>
    </DropdownView>
  )
}
