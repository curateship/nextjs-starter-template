import * as React from "react"

import { PropertyBoxRow } from "@/components/shared/property-rows"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

/**
 * A line of Details for a password. It says "Stored" or "None" and never the
 * password, which does not come back out of the server. Leaving the box or
 * Enter saves what was typed; an empty box changes nothing.
 */
export function SecretRow({
  icon,
  label,
  stored,
  placeholder = "",
  onSave,
  children,
}: {
  icon: React.ReactNode
  label: string
  stored: boolean
  /** False, or a throw it has already said, leaves the box open. */
  onSave: (secret: string) => Promise<boolean>
  /** What the empty box asks for while none is stored. */
  placeholder?: string
  /** Over the box, such as the eye that shows the stored one. Drawn only while the row is open. */
  children?: React.ReactNode
}) {
  const id = React.useId()
  const [open, setOpen] = React.useState(false)
  const [typed, setTyped] = React.useState("")
  const saving = React.useRef(false)
  const save = async () => {
    if (!typed || saving.current) return
    saving.current = true
    try {
      if (await onSave(typed)) {
        setTyped("")
        setOpen(false)
      }
    } finally {
      saving.current = false
    }
  }
  return (
    <PropertyBoxRow icon={icon} label={label} value={stored ? "Stored" : "None"} tone={stored ? "plain" : "empty"} open={open} onOpenChange={setOpen}>
      <div className="grid gap-1.5">
        {open && stored ? children : null}
        <Label htmlFor={id}>{label}</Label>
        <Input
          id={id}
          type="password"
          autoComplete="new-password"
          autoFocus
          value={typed}
          placeholder={stored ? "Stored. Type only to change it." : placeholder}
          onChange={(event) => setTyped(event.target.value)}
          onBlur={() => void save()}
          onKeyDown={(event) => {
            if (event.key === "Enter") void save()
          }}
        />
      </div>
    </PropertyBoxRow>
  )
}
