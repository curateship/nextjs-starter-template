import * as React from "react"

import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { formatWholeUsd } from "@/lib/trade/format"
import {
  GOAL_MODES,
  GOAL_MODE_LABELS,
  goalSource,
  goalTarget,
  type Goal,
  type GoalMode,
} from "@/lib/trade/goal"

/**
 * Percent or dollars, how much, and what that comes to today. The same boxes
 * in Settings → Goals and under the header's goal button.
 */
export function GoalFields({
  goal,
  walletsWorth,
  onChange,
}: {
  goal: Goal
  /** Left out while the wallets are still being asked. */
  walletsWorth: number | null | undefined
  onChange: (patch: Partial<Goal>) => void
}) {
  // Both places can be on screen at once, so the ids are their own.
  const id = React.useId()
  const target = goalTarget(goal, walletsWorth ?? null)
  return (
    <>
      <div className="flex flex-wrap items-end gap-4">
        <div className="grid gap-2">
          <FieldLabel htmlFor={`${id}-mode`}>Set the goal as</FieldLabel>
          <Select
            value={goal.mode}
            onValueChange={(mode) => onChange({ mode: mode as GoalMode })}
          >
            <SelectTrigger id={`${id}-mode`} className="w-fit">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {GOAL_MODES.map((mode) => (
                <SelectItem key={mode} value={mode}>
                  {GOAL_MODE_LABELS[mode]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {goal.mode === "percent" ? (
          <AmountField
            id={`${id}-percent`}
            label="Percent of all wallets, a day"
            value={goal.percent}
            min={0.01}
            max={100}
            suffix="%"
            onChange={(percent) => onChange({ percent })}
          />
        ) : (
          <AmountField
            id={`${id}-dollars`}
            label="Money made, a day"
            value={goal.dollars}
            min={0.01}
            max={1_000_000}
            suffix="$"
            onChange={(dollars) => onChange({ dollars })}
          />
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        {walletsWorth === undefined && goal.mode === "percent"
          ? "Asking what your wallets are worth"
          : target === null
            ? goalSource(goal, walletsWorth ?? null)
            : `Today that is ${formatWholeUsd(target)}. ${goalSource(goal, walletsWorth ?? null)}`}
      </p>
    </>
  )
}

/**
 * A number that may have a decimal in it. The box keeps whatever is typed and
 * only a reading inside the limits is saved, so clearing the field to type a
 * new number never writes a blank or a zero over the goal.
 */
function AmountField({
  id,
  label,
  value,
  min,
  max,
  suffix,
  onChange,
}: {
  id: string
  label: string
  value: number
  min: number
  max: number
  suffix: string
  onChange: (value: number) => void
}) {
  const [text, setText] = React.useState(() => String(value))
  const [lastValue, setLastValue] = React.useState(value)
  if (lastValue !== value) {
    setLastValue(value)
    setText(String(value))
  }

  const parsed = Number(text.trim())
  const valid =
    text.trim() !== "" &&
    Number.isFinite(parsed) &&
    parsed >= min &&
    parsed <= max

  return (
    <div className="grid gap-2">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          inputMode="decimal"
          className="w-40"
          value={text}
          aria-invalid={!valid || undefined}
          aria-describedby={valid ? undefined : `${id}-problem`}
          onChange={(event) => {
            setText(event.target.value)
            const next = Number(event.target.value.trim())
            if (
              event.target.value.trim() !== "" &&
              Number.isFinite(next) &&
              next >= min &&
              next <= max
            ) {
              onChange(next)
            }
          }}
        />
        <span className="shrink-0 text-sm text-muted-foreground">{suffix}</span>
      </div>
      {valid ? null : (
        <p id={`${id}-problem`} className="text-xs text-destructive">
          {`Enter a number from ${min.toLocaleString()} to ${max.toLocaleString()}. Your last one is still in use.`}
        </p>
      )}
    </div>
  )
}
