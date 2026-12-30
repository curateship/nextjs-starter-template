import * as React from "react"

import { DropdownView } from "@/components/trade/dropdown-view"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/** One name to type and a button that uses it, as a view of a dropdown. */
export function DropdownNameView({
  title,
  label,
  submitLabel,
  opened = "",
  back,
  onSave,
  onLeave,
}: {
  title: string
  /** What the box is called. */
  label: string
  submitLabel: string
  /** The name it has now, for a rename. */
  opened?: string
  back?: boolean
  /** Uses the name, or says why it can't. */
  onSave: (name: string) => string | null
  onLeave: () => void
}) {
  const id = React.useId()
  const [name, setName] = React.useState(opened)
  const [refused, setRefused] = React.useState(false)
  const boxRef = React.useRef<HTMLInputElement>(null)
  // After the back arrow has taken the keyboard, which it does as it is drawn.
  React.useEffect(() => boxRef.current?.focus(), [])

  return (
    <DropdownView
      title={title}
      back={back}
      dirty={name !== opened}
      onLeave={onLeave}
      onSubmit={() => {
        const refusal = onSave(name.trim())
        setRefused(refusal !== null)
        if (refusal === null) {
          dismissErrorToast()
          return
        }
        showErrorToast(refusal)
        boxRef.current?.focus()
      }}
      footer={
        <>
          <Button type="button" variant="outline" size="sm" onClick={onLeave}>
            Cancel
          </Button>
          <Button type="submit" size="sm">
            {submitLabel}
          </Button>
        </>
      }
    >
      <div className="grid gap-2">
        <Label htmlFor={id}>{label}</Label>
        <Input
          ref={boxRef}
          id={id}
          maxLength={40}
          value={name}
          aria-invalid={refused || undefined}
          onChange={(event) => {
            setName(event.target.value)
            setRefused(false)
          }}
        />
      </div>
    </DropdownView>
  )
}
