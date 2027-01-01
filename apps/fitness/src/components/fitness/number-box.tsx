import * as React from "react"
import { MinusIcon, PlusIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { formatLength, lengthForBox, lengthStepCm, lengthUnit, readLength, type LengthKind } from "@/lib/fitness/lengths"
import { fromKg, toKg, weightForBox, type WeightUnit } from "@/lib/fitness/weights"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

type BoxProps = {
  id?: string
  /** What the box is, for a screen reader and the sentence that refuses a wrong number: "Sets", "Waist". */
  label: string
  /** The words beside the box already name it, so only the sentence uses `label`. */
  labelled?: boolean
  placeholder?: string
  disabled?: boolean
  className?: string
  inputClassName?: string
  /** Without − and +, where there is no room for them: the live workout's table. */
  plain?: boolean
}

/**
 * The one box a number is typed in (Tyler, 1 Jan 2027, pick 36): typing,
 * − and +, and the up and down keys.
 *
 * It hands a number over only when it is whole and right: on leaving the box,
 * on Enter, and at once from − and + or the keys. A half-typed or wrong one
 * is marked, stays on screen and is never saved. Opening and leaving the box
 * saves nothing, so a stored 63.5029 kg that reads "140" stays as it is.
 */
function Box({
  id,
  label,
  labelled = false,
  placeholder,
  disabled,
  className,
  inputClassName,
  plain = false,
  value,
  write,
  read,
  min,
  max,
  step,
  range,
  optional,
  suffix,
  decimals,
  onCommit,
}: BoxProps & {
  value: number | null
  write: (value: number) => string
  /** The typed words as a number, or null when they aren't one. */
  read: (text: string) => number | null
  min: number
  max: number
  step: number
  /** "1 to 20", for the sentence that refuses. */
  range: string
  optional: boolean
  suffix?: string
  decimals: boolean
  onCommit: (value: number | null) => void
}) {
  const shown = value === null ? "" : write(value)
  const [draft, setDraft] = React.useState(shown)
  const [lastShown, setLastShown] = React.useState(shown)
  const [invalid, setInvalid] = React.useState(false)
  if (shown !== lastShown) {
    setLastShown(shown)
    setDraft(shown)
    setInvalid(false)
  }

  const movedOn = React.useRef(false)

  /** Answers false, so Enter stays on a box whose number is wrong. */
  function refuse() {
    setInvalid(true)
    showErrorToast(`${label}: type ${decimals ? "a number" : "a whole number"} from ${range}${optional ? ", or leave it empty" : ""}.`)
    return false
  }

  function commit() {
    if (draft.trim() === shown) {
      setInvalid(false)
      return true
    }
    if (draft.trim() === "") {
      if (!optional) return refuse()
      setInvalid(false)
      onCommit(null)
      // A box that falls back to a target shows the target again, so what is shown is what gets logged.
      setDraft(shown)
      return true
    }
    const next = read(draft)
    if (next === null || next < min || next > max) return refuse()
    setInvalid(false)
    onCommit(next)
    return true
  }

  function move(by: number) {
    // Counts from what the box shows, so 220.5 lb steps to 225.5.
    const typed = draft.trim() === "" ? 0 : read(draft)
    if (typed === null) return void refuse()
    const next = typed + by * step
    // Past an end it keeps the number and says what the range is: a button is never greyed out while nothing runs.
    if (next > max + 1e-9 || next < min - 1e-9) {
      showErrorToast(`${label} go${label.endsWith("s") ? "" : "es"} from ${range}.`)
      return
    }
    const tidy = Math.round(next * 1e4) / 1e4
    setInvalid(false)
    setDraft(write(tidy))
    onCommit(tidy)
  }

  const input = (
    <Input
      id={id}
      aria-label={labelled ? undefined : label}
      inputMode={decimals ? "decimal" : "numeric"}
      autoComplete="off"
      value={draft}
      placeholder={placeholder}
      disabled={disabled}
      aria-invalid={invalid || undefined}
      className={cn(
        "tabular-nums",
        !plain && "h-full min-w-0 flex-1 rounded-none border-0 px-1 text-center shadow-none focus-visible:ring-0 dark:bg-transparent",
        plain && suffix && "pr-10",
        inputClassName
      )}
      enterKeyHint={plain ? "next" : undefined}
      onFocus={(event) => {
        const box = event.target
        box.select()
        // A phone and Safari put the cursor down after the focus, which drops the selection.
        requestAnimationFrame(() => document.activeElement === box && box.select())
      }}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => movedOn.current || commit()}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault()
          const next = commit() ? boxAfter(event.currentTarget) : undefined
          if (!next) return
          // Leaving the box must not save the same number a second time.
          movedOn.current = true
          next.focus()
          movedOn.current = false
        } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
          event.preventDefault()
          move(event.key === "ArrowUp" ? 1 : -1)
        }
      }}
    />
  )

  if (plain) {
    return (
      <span className={cn("relative block min-w-0", className)}>
        {input}
        {suffix ? (
          <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
            {suffix}
          </span>
        ) : null}
      </span>
    )
  }
  return (
    <span
      className={cn(
        "flex h-8 w-full min-w-0 items-center overflow-hidden rounded-md border bg-background focus-within:ring-2 focus-within:ring-ring/50",
        invalid && "border-destructive",
        className
      )}
    >
      <StepButton label={`${label}, one less`} disabled={disabled} onClick={() => move(-1)}>
        <MinusIcon />
      </StepButton>
      {input}
      {suffix ? (
        <span aria-hidden className="shrink-0 pr-1 text-xs text-muted-foreground">
          {suffix}
        </span>
      ) : null}
      <StepButton label={`${label}, one more`} disabled={disabled} onClick={() => move(1)}>
        <PlusIcon />
      </StepButton>
    </span>
  )
}

/** The next box to type in, inside whatever marks itself `data-type-through`: the live workout's sets. */
function boxAfter(box: HTMLInputElement) {
  const boxes = [...(box.closest("[data-type-through]")?.querySelectorAll<HTMLInputElement>("input[inputmode]:not(:disabled)") ?? [])]
  return boxes[boxes.indexOf(box) + 1]
}

function StepButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      // The up and down keys do the same from the box, so Tab goes from box to box.
      tabIndex={-1}
      aria-label={label}
      disabled={disabled}
      // Keeps what is typed in the box: leaving it would save it before the step.
      onPointerDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      {children}
    </Button>
  )
}

const readWhole = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : null)
const readDecimal = (text: string) => {
  const clean = text.trim().replace(",", ".")
  return /^\d*\.?\d+$|^\d+\.$/.test(clean) ? Number(clean) : null
}

/** A whole number that always has a value: sets, reps, seconds, weeks. */
export function NumberBox({
  value,
  min,
  max,
  onCommit,
  ...box
}: BoxProps & { value: number; min: number; max: number; onCommit: (value: number) => void }) {
  return (
    <Box
      {...box}
      value={value}
      min={min}
      max={max}
      step={1}
      range={`${min} to ${max}`}
      write={String}
      read={readWhole}
      optional={false}
      decimals={false}
      onCommit={(next) => next !== null && onCommit(next)}
    />
  )
}

/** A count that may be empty, such as the reps of a set in the live workout. */
export function CountBox({ value, max = 1000, onCommit, ...box }: BoxProps & { value: number | null; max?: number; onCommit: (value: number | null) => void }) {
  return (
    <Box {...box} value={value} min={0} max={max} step={1} range={`0 to ${max}`} write={String} read={readWhole} optional decimals={false} onCommit={onCommit} />
  )
}

/** A weight typed in the reader's unit and handed over in kilograms. */
export function WeightBox({
  valueKg,
  unit,
  stepKg,
  body = false,
  suffix,
  optional = true,
  maxKg = 1000,
  onCommit,
  ...box
}: BoxProps & {
  valueKg: number | null
  unit: WeightUnit
  /** One step of − and +: the smallest jump of the person who lifts. */
  stepKg?: number
  /** Somebody's own bodyweight, which steps by a tenth. */
  body?: boolean
  /** Written in the box in place of the unit: "+kg" for weight added to a bodyweight exercise. */
  suffix?: string
  optional?: boolean
  maxKg?: number
  onCommit: (kg: number | null) => void
}) {
  const most = Math.round(fromKg(maxKg, unit))
  const step = body ? 0.1 : stepKg ? Math.round(fromKg(stepKg, unit) * 100) / 100 : unit === "kg" ? 2.5 : 5
  return (
    <Box
      {...box}
      value={valueKg === null ? null : fromKg(valueKg, unit)}
      min={0}
      max={most}
      step={step}
      range={`0 to ${most} ${unit}`}
      write={weightForBox}
      read={readDecimal}
      optional={optional}
      decimals
      suffix={suffix ?? unit}
      onCommit={(value) => onCommit(value === null ? null : toKg(value, unit))}
    />
  )
}

/** A height or a tape measurement, typed in the reader's own unit and handed over in centimetres. */
export function LengthBox({
  valueCm,
  unit,
  kind = "girth",
  onCommit,
  ...box
}: BoxProps & { valueCm: number | null; unit: WeightUnit; kind?: LengthKind; onCommit: (cm: number | null) => void }) {
  const [min, max] = kind === "height" ? [50, 260] : [10, 250]
  const feet = unit === "lb" && kind === "height"
  return (
    <Box
      {...box}
      value={valueCm}
      min={min}
      max={max}
      step={lengthStepCm(unit, kind)}
      range={`${formatLength(min, unit, kind)} to ${formatLength(max, unit, kind)}`}
      write={(cm) => lengthForBox(cm, unit, kind)}
      read={(text) => readLength(text, unit, kind)}
      optional
      decimals
      suffix={feet ? undefined : lengthUnit(unit)}
      onCommit={onCommit}
    />
  )
}

/** A `NumberBox` under its label. */
export function NumberLine({ hint, label, id, ...box }: Omit<React.ComponentProps<typeof NumberBox>, "labelled"> & { id: string; hint?: string }) {
  return (
    <div className="grid min-w-0 gap-2">
      <FieldLabel htmlFor={id} hint={hint}>
        {label}
      </FieldLabel>
      <NumberBox {...box} id={id} label={label} labelled />
    </div>
  )
}
