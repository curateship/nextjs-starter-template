import * as React from "react"
import { PlusIcon } from "lucide-react"

import { BoxDropdown } from "@/components/shared/property-rows"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { dropdownAction } from "@/lib/layout/dropdown-look"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/** New rule, which asks the one thing a rule needs, its name, in a small box that drops from the button. */
export function NewRuleBox({
  startOpen,
  onCreate,
}: {
  startOpen: boolean
  /** Makes the rule, or says why the name can't be used. */
  onCreate: (name: string) => string | null
}) {
  const id = React.useId()
  const [open, setOpen] = React.useState(startOpen)
  const [name, setName] = React.useState("")
  const [refused, setRefused] = React.useState(false)
  return (
    <BoxDropdown
      label="New rule"
      align="start"
      open={open}
      onOpenChange={setOpen}
      trigger={() => (
        <Button type="button" variant="ghost" className={dropdownAction}>
          <PlusIcon />
          New rule
        </Button>
      )}
    >
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          const refusal = onCreate(name.trim())
          setRefused(refusal !== null)
          if (refusal === null) dismissErrorToast()
          else showErrorToast(refusal)
        }}
      >
        <div className="grid gap-1.5">
          <Label htmlFor={id}>Rule name</Label>
          <Input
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
        <Button type="submit" size="sm" className="justify-self-end">
          Create rule
        </Button>
      </form>
    </BoxDropdown>
  )
}
