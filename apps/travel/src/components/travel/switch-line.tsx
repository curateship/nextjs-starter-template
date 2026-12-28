import * as React from "react"

import { useShownValue } from "@/components/travel/use-shown-value"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"

/** A name with its switch at the right, which shows its change on the click and goes back if the save is refused. */
export function SwitchLine({
  label,
  hint,
  checked,
  disabled = false,
  className,
  onSave,
}: {
  label: React.ReactNode
  /** A line under the name. */
  hint?: string | null
  checked: boolean
  disabled?: boolean
  className?: string
  onSave: (checked: boolean) => Promise<unknown>
}) {
  const id = React.useId()
  const shown = useShownValue(checked, onSave)
  return (
    <div className={cn("flex items-center justify-between gap-3", className)}>
      <Label htmlFor={id} className="min-w-0 font-normal">
        <span className="grid min-w-0 gap-0.5">
          {label}
          {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
        </span>
      </Label>
      <Switch id={id} checked={shown.value} disabled={disabled} onCheckedChange={shown.set} />
    </div>
  )
}
