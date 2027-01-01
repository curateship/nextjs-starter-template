import * as React from "react"

import { DayChoices } from "@/components/project/due-day-picker"
import { PropertyButton, PropertyFact, type PropertyTone } from "@/components/shared/property-rows"
import { Checkbox } from "@/components/ui/checkbox"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { dayLabel } from "@/lib/project/days"
import { cn } from "@/lib/utils"

/** Lines of a Details card that the shell's own (`property-rows.tsx`) have no shape for. */

/**
 * A day, picked from Project's own month with Today, Tomorrow, Next Monday and
 * In a week above it. The shell's `PropertyDayRow` has the month alone.
 */
export function DayLine({
  day,
  onPick,
  clearLabel,
  readOnly = false,
  busy = false,
  tip,
  ...look
}: {
  icon: React.ReactNode
  label: string
  /** "YYYY-MM-DD". */
  day: string | null
  onPick: (day: string | null) => void
  clearLabel?: string
  tone?: PropertyTone
  tip?: string
  readOnly?: boolean
  busy?: boolean
}) {
  const [open, setOpen] = React.useState(false)
  const value = day ? dayLabel(day) : "None"
  const tone = look.tone ?? (day ? undefined : ("empty" as const))
  if (readOnly) return <PropertyFact {...look} value={value} tone={tone} tip={tip} />
  return (
    <Popover open={open} onOpenChange={(next) => setOpen(next && !busy)}>
      <PopoverTrigger asChild>
        <PropertyButton {...look} value={value} tone={tone} busy={busy} open={open} />
      </PopoverTrigger>
      <PopoverContent align="end" collisionPadding={16} aria-label={look.label} className="w-auto gap-0 p-0">
        {tip ? <p className="max-w-72 border-b p-3 text-xs text-muted-foreground">{tip}</p> : null}
        <DayChoices
          value={day}
          quickOn={open}
          clearLabel={clearLabel}
          onPick={(next) => {
            setOpen(false)
            if (next !== day) onPick(next)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}

/** A line with a tick box. The whole line ticks it. */
export function TickLine({
  icon,
  label,
  checked,
  disabled = false,
  tip,
  onChange,
}: {
  icon: React.ReactNode
  label: string
  checked: boolean
  disabled?: boolean
  /** Behind an "i" after the name. */
  tip?: string
  onChange: (checked: boolean) => void
}) {
  const id = React.useId()
  return (
    <label htmlFor={id} className={cn("block rounded-md", !disabled && "cursor-pointer hover:bg-muted")}>
      <PropertyFact
        icon={icon}
        label={label}
        tip={tip}
        value={
          <Checkbox
            id={id}
            className="size-3.5 rounded-[4px] border-foreground data-checked:border-foreground data-checked:bg-foreground data-checked:text-background dark:data-checked:bg-foreground"
            checked={checked}
            disabled={disabled}
            onCheckedChange={(next) => onChange(next === true)}
          />
        }
      />
    </label>
  )
}

/** A sentence about the line above it, in grey. */
export function LineNote({ children }: { children: React.ReactNode }) {
  return <div className="px-2 pb-1.5 text-xs text-muted-foreground wrap-anywhere">{children}</div>
}
