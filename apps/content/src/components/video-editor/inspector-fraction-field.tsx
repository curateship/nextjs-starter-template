import * as React from "react"

import { FieldLabel } from "@/components/broadcasts/inspector-fields"
import { Slider } from "@/components/ui/slider"

/**
 * Facts about the project or clip: name on the left, value on the right.
 *
 * They sit close together on purpose. The gap a card puts between its fields
 * is right for things you type into and wrong for a list of one-line facts,
 * which drift apart and stop reading as one thing.
 */
export function ReadOnlyRows({ rows }: { rows: [string, string][] }) {
  return (
    <div className="grid gap-2">
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-3">
          <span className="text-[15px] font-medium">{label}</span>
          <span className="text-[15px] text-muted-foreground tabular-nums">
            {value}
          </span>
        </div>
      ))}
    </div>
  )
}

/**
 * A setting that lives between two fractions, with its value spelled out.
 *
 * The panel's own `SliderField` steps in whole numbers, which is right for a
 * font size and useless for a volume between 0 and 1. This is the same row in
 * the same sizes, taking a step and writing the number the way that setting is
 * read: "20%" of full, "2x" as fast.
 *
 * `onChange` is told whether this is the first value of a drag. Only that
 * first one is worth remembering for undo: it is the moment the clip still
 * held the value it started with, so one press of undo puts the whole drag
 * back rather than the last position the handle passed through.
 */
export function FractionSliderField({
  id,
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  id: string
  label: string
  value: number
  min: number
  max: number
  step: number
  format: (value: number) => string
  onChange: (value: number, firstOfDrag: boolean) => void
}) {
  const dragging = React.useRef(false)

  return (
    <div className="grid gap-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <span className="text-[15px] text-muted-foreground tabular-nums">
          {format(value)}
        </span>
      </div>
      <Slider
        id={id}
        aria-label={label}
        aria-valuetext={format(value)}
        min={min}
        max={max}
        step={step}
        value={[value]}
        onValueChange={([next]) => {
          const first = !dragging.current
          dragging.current = true
          onChange(round(next), first)
        }}
        onValueCommit={() => {
          dragging.current = false
        }}
      />
    </div>
  )
}

/** Slider maths lands on values like 0.30000000000000004. */
function round(value: number) {
  return Math.round(value * 100) / 100
}
