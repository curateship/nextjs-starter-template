import * as React from "react"
import { PlusIcon } from "lucide-react"

import { NumberLine, WeightBox } from "@/components/fitness/number-box"
import { SegmentedChoice } from "@/components/fitness/segmented-choice"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import type { OwnUnits } from "@/lib/fitness/app-settings"
import { hasPlate, inUnit, unusualPlates, USUAL_PLATES } from "@/lib/fitness/plates"
import { fromKg, toKg, type WeightUnit } from "@/lib/fitness/weights"
import { showErrorToast } from "@/lib/toast/error-toast"

const MAX_PLATES = 15
const MAX_PLATE_KG = 60

const UNIT_CHOICES = [
  { value: "kg", label: "Kilograms" },
  { value: "lb", label: "Pounds" },
] as const

/** The box that just appeared is the one being asked for. */
const focusBox = (spot: HTMLDivElement | null) => spot?.querySelector("input")?.focus()

/** Two decimals, not the one other weights show: a 1.25 kg plate is a real plate. */
const plateWords = (kg: number, unit: WeightUnit) => String(Math.round(fromKg(kg, unit) * 100) / 100)

/**
 * Kilograms or pounds, the bar, the smallest jump, the plates and the weekly
 * goal. The same fields set a person's own and, for the site admin, what a new
 * account starts with.
 */
export function UnitsFields({ units, onChange }: { units: OwnUnits; onChange: (change: Partial<OwnUnits>) => void }) {
  const id = React.useId()
  const { unit } = units
  return (
    <>
      <div className="grid gap-2">
        <FieldLabel
          htmlFor={`${id}-unit`}
          hint="Nothing that was logged changes, only how it's shown. The usual bar, jump and plates switch with it, since a 20 kg bar and a 45 lb one are different bars."
        >
          Weights in
        </FieldLabel>
        <SegmentedChoice id={`${id}-unit`} label="Weights in" value={unit} options={UNIT_CHOICES} onChange={(next) => onChange(inUnit(units, next))} />
      </div>
      <div className="grid grid-cols-2 items-end gap-3">
        <div className="grid gap-2">
          <FieldLabel htmlFor={`${id}-bar`}>Empty bar</FieldLabel>
          <WeightBox
            id={`${id}-bar`}
            label="Empty bar"
            labelled
            optional={false}
            maxKg={50}
            stepKg={units.stepKg}
            valueKg={units.barKg}
            unit={unit}
            onCommit={(kg) => onChange({ barKg: kg ?? 0 })}
          />
        </div>
        <div className="grid gap-2">
          <FieldLabel htmlFor={`${id}-step`} hint="The smallest jump your plates allow. Weights are rounded to it, so with 2.5 kg a lighter week of 61 kg loads as 60 kg.">
            Smallest jump
          </FieldLabel>
          <WeightBox
            id={`${id}-step`}
            label="Smallest jump"
            labelled
            optional={false}
            maxKg={20}
            valueKg={units.stepKg}
            unit={unit}
            onCommit={(kg) => {
              if (kg === null || kg < 0.1) return showErrorToast("Type the smallest jump your plates allow, such as 2.5.")
              onChange({ stepKg: kg })
            }}
          />
        </div>
      </div>
      <PlatesField units={units} onChange={(platesKg) => onChange({ platesKg })} />
      <NumberLine
        id={`${id}-goal`}
        label="Workouts a week"
        hint="The weekly goal. Weeks in a row at or above it make the streak."
        min={1}
        max={14}
        value={units.weeklyGoal}
        onCommit={(weeklyGoal) => onChange({ weeklyGoal })}
      />
    </>
  )
}

/** The plates on hand (Tyler, 1 Jan 2027, pick 76): one button for each usual one, and a box for the rest. One always stays on. */
function PlatesField({ units: { unit, platesKg }, onChange }: { units: OwnUnits; onChange: (platesKg: number[]) => void }) {
  const id = React.useId()
  const [adding, setAdding] = React.useState(false)
  const extra = unusualPlates(platesKg, unit)
  const plates = [...USUAL_PLATES[unit].map((plate) => toKg(plate, unit)), ...extra].sort((a, b) => b - a)

  function toggle(kg: number) {
    const plate = fromKg(kg, unit)
    const on = hasPlate(platesKg, plate, unit)
    if (on && platesKg.length === 1) return showErrorToast("Keep at least one plate, or there is nothing to load.")
    if (!on && platesKg.length >= MAX_PLATES) return showErrorToast(`That's ${MAX_PLATES} plates, the most it keeps. Take one off first.`)
    onChange(on ? platesKg.filter((each) => !hasPlate([each], plate, unit)) : [...platesKg, kg])
  }

  return (
    <div className="grid gap-2">
      <FieldLabel id={id} hint="Tick each size you have. The plates shown under a set are worked out from these.">
        {`Plates (${unit})`}
      </FieldLabel>
      <div role="group" aria-labelledby={id} className="flex flex-wrap gap-1.5">
        {plates.map((kg) => {
          const on = hasPlate(platesKg, fromKg(kg, unit), unit)
          return (
            <Button
              key={kg}
              type="button"
              size="sm"
              variant={on ? "default" : "outline"}
              aria-pressed={on}
              className="min-w-10 px-2 tabular-nums"
              onClick={() => toggle(kg)}
            >
              {plateWords(kg, unit)}
            </Button>
          )
        })}
        {adding ? null : (
          <Button type="button" size="sm" variant="ghost" className="px-2 text-muted-foreground" onClick={() => setAdding(true)}>
            <PlusIcon />
            Other
          </Button>
        )}
      </div>
      {adding ? (
        <div ref={focusBox}>
          <WeightBox
            label="Another plate"
            maxKg={MAX_PLATE_KG}
            valueKg={null}
            unit={unit}
            onCommit={(kg) => {
              setAdding(false)
              if (kg === null || hasPlate(platesKg, fromKg(kg, unit), unit)) return
              if (kg < 0.1) return showErrorToast("Type what the plate weighs, such as 7.5.")
              toggle(kg)
            }}
          />
        </div>
      ) : null}
    </div>
  )
}
