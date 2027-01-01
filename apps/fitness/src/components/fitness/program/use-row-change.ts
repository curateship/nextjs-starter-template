import * as React from "react"
import { useRouter } from "@tanstack/react-router"

import type { PlanField } from "@/components/fitness/program/plan-rows"
import { useAutoSave } from "@/components/fitness/program/program-data"
import { changeWeek, type DayExercise } from "@/lib/api/fitness/programs"

/**
 * An exercise of the week whose numbers change where they are read: its panel
 * and its row on the List. What was just changed shows before its save ends,
 * and the save's own answer takes over from it, so two quick changes both stay.
 */
export function useRowChange(saved: DayExercise) {
  const router = useRouter()
  const autoSave = useAutoSave()
  const [draft, setDraft] = React.useState<Partial<DayExercise>>({})
  const [from, setFrom] = React.useState(saved)
  if (from !== saved) {
    setFrom(saved)
    setDraft((was) => Object.fromEntries(Object.entries(was).filter(([key, value]) => saved[key as PlanField] !== value)))
  }
  function change(next: Partial<Record<PlanField, number | null>>) {
    setDraft((was) => ({ ...was, ...(next as Partial<DayExercise>) }))
    // One key for the row, so a range's two ends are sent together and in order.
    autoSave.now(`day-exercise-${saved.id}`, async () => {
      try {
        await changeWeek({ action: "updateExercise", dayExerciseId: saved.id, change: next as Partial<DayExercise> })
      } catch (error) {
        setDraft({})
        throw error
      }
      await router.invalidate()
    })
  }
  return { row: { ...saved, ...draft }, change }
}
