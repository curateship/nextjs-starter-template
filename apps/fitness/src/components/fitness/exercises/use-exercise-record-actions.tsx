import { CalendarPlusIcon, Trash2Icon } from "lucide-react"

import { AddToDayView } from "@/components/fitness/exercises/add-to-day"
import { painfulAction } from "@/components/fitness/program/exercise-actions"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { ActionQuestion } from "@/components/shared/action-question"
import type { RecordAction } from "@/components/shared/record-footer"
import { changeExercise, type Exercise } from "@/lib/api/fitness/exercises"
import type { ProgramSummary } from "@/lib/api/fitness/programs"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import { describeBulkResult } from "@/lib/format/bulk-result"
import { plural } from "@/lib/format/plural"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * What can be done to an exercise in the library: its footer on the right, its
 * right-click and the ticked rows take the same ones. Deleting one is for
 * good, so it asks. Built-in ones can't be deleted, and the question says how
 * many of the ticked ones it leaves (Tyler, 1 Jan 2027, pick 82).
 */
export function useExerciseRecordActions({
  programs,
  onChanged,
}: {
  programs: readonly ProgramSummary[]
  onChanged: () => Promise<unknown>
}) {
  const [act, busy] = useProgramAction()

  const addToDay = (exercises: readonly Exercise[]): RecordAction => ({
    tick: "add-to-day",
    label: "Add to a day",
    short: "Add",
    icon: CalendarPlusIcon,
    primary: true,
    refusal: exercises.some((exercise) => exercise.routineType !== exercises[0]?.routineType)
      ? "Tick exercises of one routine type. A program only takes its own."
      : null,
    view: (dropdown) => <AddToDayView {...dropdown} exercises={exercises} programs={programs} />,
  })

  const remove = (exercises: readonly Exercise[]): RecordAction => {
    const own = exercises.filter((exercise) => !exercise.builtIn)
    const skipped = exercises.length - own.length
    return {
      tick: "delete",
      label: "Delete",
      icon: Trash2Icon,
      destructive: true,
      refusal: own.length ? null : "Built-in exercises can't be deleted.",
      view: (dropdown) => (
        <ActionQuestion
          {...dropdown}
          title={own.length === 1 ? `Delete ${own[0].name}?` : `Delete ${own.length} exercises?`}
          description={[
            `${own.length === 1 ? "It leaves" : "They leave"} your library and any program that uses ${own.length === 1 ? "it" : "them"}, for good.`,
            "One with logged sets is kept, so its history stays.",
            skipped ? `${skipped.toLocaleString()} built-in ${plural(skipped, "one is", "ones are")} left alone.` : "",
          ]
            .filter(Boolean)
            .join(" ")}
          confirmLabel={own.length === 1 ? "Delete exercise" : `Delete ${own.length} exercises`}
          destructive
          describeError={getFitnessErrorMessage}
          work={async () => {
            if (own.length === 1) await changeExercise({ action: "delete", exerciseId: own[0].id })
            else {
              const { done = [], kept = [] } = await changeExercise({ action: "deleteMany", exerciseIds: own.map((exercise) => exercise.id) })
              if (kept.length) {
                showErrorToast(
                  describeBulkResult({
                    done: done.length,
                    kept: kept.length,
                    one: "exercise",
                    many: "exercises",
                    verb: "deleted",
                    keptReason: "kept because they have logged sets",
                  })
                )
              }
            }
            await onChanged()
          }}
        />
      ),
    }
  }

  const actionsOf = (exercise: Exercise): RecordAction[] => [
    addToDay([exercise]),
    painfulAction(exercise, act),
    ...(exercise.builtIn ? [] : [remove([exercise])]),
  ]
  const bulk = (exercises: readonly Exercise[]): RecordAction[] => [addToDay(exercises), remove(exercises)]

  return { act, busy, actionsOf, bulk }
}
