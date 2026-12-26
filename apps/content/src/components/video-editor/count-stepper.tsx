import { MinusIcon, PlusIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/** A number with − and + either side, on one grey bar, as Tyler's picture of the Ads tool has it (20 Dec 2026). */
export function CountStepper({
  id,
  label,
  value,
  unit,
  fewer,
  more,
  onChange,
  onStep,
  onDone,
}: {
  id: string
  /** Its name, read out, where no label on screen says it. */
  label?: string
  value: string
  /** What the number counts, drawn after it: "3 ads". */
  unit?: string
  /** What − and + do, read out: "One ad fewer". */
  fewer: string
  more: string
  onChange: (value: string) => void
  onStep: (by: 1 | -1) => void
  /** The number typed is finished: Enter, or a click elsewhere. */
  onDone?: () => void
}) {
  return (
    <div className="flex h-8 shrink-0 items-center rounded-lg bg-muted focus-within:ring-3 focus-within:ring-ring/50">
      <Button type="button" variant="ghost" size="icon" aria-label={fewer} onClick={() => onStep(-1)}>
        <MinusIcon />
      </Button>
      {/* A click on the unit goes into the box, as one on the number does. */}
      <label htmlFor={id} className="flex min-w-8 cursor-text items-center justify-center gap-1 text-sm font-semibold tabular-nums">
        <input
          id={id}
          aria-label={label}
          inputMode="numeric"
          className={cn("bg-transparent text-center outline-none", !unit && "w-8")}
          // As wide as its digits, so the unit follows them.
          style={unit ? { width: `${Math.max(1, value.length)}ch` } : undefined}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onDone}
          onKeyDown={(event) => {
            if (event.key === "Enter") onDone?.()
          }}
        />
        {unit ? <span aria-hidden>{unit}</span> : null}
      </label>
      <Button type="button" variant="ghost" size="icon" aria-label={more} onClick={() => onStep(1)}>
        <PlusIcon />
      </Button>
    </div>
  )
}
