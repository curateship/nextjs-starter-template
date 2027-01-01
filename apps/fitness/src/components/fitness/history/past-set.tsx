import * as React from "react"

import { CountBox, WeightBox } from "@/components/fitness/number-box"
import { BoxCell } from "@/components/shared/table-cells"
import { Label } from "@/components/ui/label"
import { changeSet, type SetView, type WorkoutExercise } from "@/lib/api/fitness/workouts"
import { reportFitnessError } from "@/lib/fitness/report-error"
import type { WeightUnit } from "@/lib/fitness/weights"
import { setWords } from "@/lib/fitness/words"

/**
 * One set of a workout in History, "60 kg × 5". A click changes its weight and
 * reps there (Tyler, 1 Jan 2027, pick 91). Records and charts follow, as they
 * are worked out from the sets; next time's weights stay as they are.
 */
export function PastSet({
  set,
  exercise,
  unit,
  stepKg,
  canChange,
  onChanged,
}: {
  set: SetView
  exercise: WorkoutExercise
  unit: WeightUnit
  stepKg: number
  canChange: boolean
  onChanged: () => Promise<unknown>
}) {
  const id = React.useId()
  const words = setWords({ weightKg: (set.weightKg ?? 0) + (set.bodyweightKg ?? 0), reps: set.reps }, unit, false, exercise.measure)
  if (!canChange) return words
  async function save(change: { weightKg: number | null } | { reps: number | null }) {
    try {
      await changeSet({ action: "save", setId: set.id, change })
      await onChanged()
    } catch (error) {
      reportFitnessError(error)
    }
  }
  const weightLabel = exercise.isBodyweight ? "Added weight" : "Weight"
  const repsLabel = exercise.measure === "seconds" ? "Seconds" : "Reps"
  return (
    <BoxCell
      label={`Set ${set.setNumber} of ${exercise.name}: ${words}. Click to change it.`}
      box={
        <div className="grid gap-3">
          {exercise.measure === "load" ? (
            <div className="grid gap-2">
              <Label htmlFor={`${id}-weight`}>{weightLabel}</Label>
              <WeightBox
                id={`${id}-weight`}
                label={weightLabel}
                labelled
                valueKg={set.weightKg}
                unit={unit}
                stepKg={stepKg}
                onCommit={(weightKg) => void save({ weightKg })}
              />
            </div>
          ) : null}
          <div className="grid gap-2">
            <Label htmlFor={`${id}-reps`}>{repsLabel}</Label>
            <CountBox id={`${id}-reps`} label={repsLabel} labelled value={set.reps} onCommit={(reps) => void save({ reps })} />
          </div>
        </div>
      }
    >
      {words}
    </BoxCell>
  )
}
