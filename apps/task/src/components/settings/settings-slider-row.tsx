import * as React from "react"

import { InfoTip } from "@/components/ui/field-label"
import { Label } from "@/components/ui/label"
import { Slider } from "@/components/ui/slider"

export function SettingsSliderRow({
  label,
  value,
  min,
  max,
  step = 1,
  valueLabel,
  disabled,
  onChange,
  help,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  valueLabel: string
  disabled?: boolean
  onChange: (value: number) => void
  help?: string
}) {
  const fieldId = React.useId()
  const labelId = `${fieldId}-label`
  const helpId = `${fieldId}-help`
  const thumbRef = React.useRef<HTMLSpanElement>(null)

  return (
    <div className="grid gap-2">
      <div className="grid max-w-sm gap-2">
        {/* A name too long to sit beside its value sends the value to a line of its own. */}
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <span className="flex min-w-0 max-w-full items-center gap-1.5">
          {/* Radix puts the slider role on a span, so htmlFor cannot name it or
              move focus. The ARIA link and click handler do both jobs. */}
          <Label
            id={labelId}
            className="cursor-pointer"
            onClick={() => thumbRef.current?.focus()}
          >
            {label}
          </Label>
            {help ? <InfoTip about={label} tip={help} labelled /> : null}
          </span>
          <span className="ml-auto text-xs tabular-nums text-muted-foreground">
            {valueLabel}
          </span>
        </div>
        <Slider
          thumbRef={thumbRef}
          aria-labelledby={labelId}
          aria-describedby={help ? helpId : undefined}
          aria-valuetext={valueLabel}
          min={min}
          max={max}
          step={step}
          value={[value]}
          disabled={disabled}
          onValueChange={(next) => onChange(next[0] ?? min)}
        />
      </div>
      {help ? (
        // Read out with the slider; on screen it is behind the "i".
        <span id={helpId} className="sr-only">
          {help}
        </span>
      ) : null}
    </div>
  )
}
