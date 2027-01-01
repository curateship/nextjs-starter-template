import * as React from "react"

import { Checkbox } from "@/components/ui/checkbox"
import { changeExercise } from "@/lib/api/fitness/exercises"
import { EQUIPMENT, EQUIPMENT_LABELS, MUSCLES, MUSCLE_LABELS, type Equipment, type Muscle } from "@/lib/fitness/exercise-catalog"
import { reportFitnessError } from "@/lib/fitness/report-error"
import { cn } from "@/lib/utils"

/**
 * Ticks that save one after another. Each save sends the whole list as it is
 * on screen, in the order clicked, so a fast second tick never undoes the
 * first. `onSaved` reads the list again once the last one is in.
 */
function TickList<Value extends string>({
  label,
  options,
  value,
  onSave,
  onSaved,
}: {
  label: string
  options: readonly { value: Value; label: string }[]
  value: readonly Value[]
  onSave: (next: Value[]) => Promise<unknown>
  onSaved: () => Promise<unknown>
}) {
  const [ticked, setTicked] = React.useState<readonly Value[]>(value)
  const now = React.useRef<readonly Value[]>(value)
  const queue = React.useRef<Promise<unknown>>(Promise.resolve())
  const asked = React.useRef(0)

  function change(next: readonly Value[]) {
    now.current = next
    setTicked(next)
    const mine = ++asked.current
    queue.current = queue.current.then(async () => {
      // A newer tick has the whole list in it, so only the last one waiting is sent.
      if (mine !== asked.current) return
      try {
        await onSave([...next])
      } catch (error) {
        reportFitnessError(error)
        if (mine === asked.current) {
          now.current = value
          setTicked(value)
        }
      }
      if (mine === asked.current) await onSaved()
    })
  }

  return (
    <ul className="grid grid-cols-[minmax(0,1fr)]" aria-label={label}>
      {options.map((option) => {
        const at = ticked.indexOf(option.value)
        return (
          <li key={option.value}>
            <label className={cn("flex min-h-8 cursor-pointer items-center gap-2.5 rounded-md px-1.5 text-sm hover:bg-muted has-focus-visible:bg-muted")}>
              <Checkbox
                checked={at >= 0}
                onCheckedChange={(on) => change(on === true ? [...now.current, option.value] : now.current.filter((each) => each !== option.value))}
              />
              <span className="min-w-0 flex-1 truncate">{option.label}</span>
            </label>
          </li>
        )
      })}
    </ul>
  )
}

const EQUIPMENT_OPTIONS = EQUIPMENT.map((value) => ({ value, label: EQUIPMENT_LABELS[value] }))
const MUSCLE_OPTIONS = MUSCLES.map((value) => ({ value, label: MUSCLE_LABELS[value] }))

type Ticks<Value> = { exerciseId: string; value: readonly Value[]; onSaved: () => Promise<unknown> }

/** What an exercise of the person's own needs, in a cell's box and a line of Details. */
export function EquipmentTicks({ exerciseId, ...ticks }: Ticks<Equipment>) {
  return <TickList {...ticks} label="Equipment" options={EQUIPMENT_OPTIONS} onSave={(equipment) => changeExercise({ action: "set", exerciseId, change: { equipment } })} />
}

/** The muscles it works. The first one ticked is the main one. */
export function MuscleTicks({ exerciseId, ...ticks }: Ticks<Muscle>) {
  return (
    <div className="grid gap-1.5">
      <p className="px-1.5 text-xs text-muted-foreground">The first one you tick is the main muscle. Swaps match on it.</p>
      <TickList {...ticks} label="Muscles" options={MUSCLE_OPTIONS} onSave={(muscles) => changeExercise({ action: "set", exerciseId, change: { muscles } })} />
    </div>
  )
}

export const equipmentWords = (equipment: readonly Equipment[]) => equipment.map((item) => EQUIPMENT_LABELS[item]).join(", ")
export const muscleWords = (muscles: readonly Muscle[]) => muscles.map((muscle) => MUSCLE_LABELS[muscle]).join(", ")
