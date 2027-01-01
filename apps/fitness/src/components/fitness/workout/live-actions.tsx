import * as React from "react"
import { ArrowLeftRightIcon, MinusIcon, Trash2Icon, TriangleAlertIcon } from "lucide-react"

import { ExerciseList } from "@/components/fitness/exercise-picker"
import { SwapView } from "@/components/fitness/program/exercise-actions"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { ActionQuestion } from "@/components/shared/action-question"
import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView, RecordAction } from "@/components/shared/record-footer"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { changeExercise, type Exercise } from "@/lib/api/fitness/exercises"
import { changeWorkoutExercise, type WorkoutExercise } from "@/lib/api/fitness/workouts"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import { showErrorToast } from "@/lib/toast/error-toast"

type Live = {
  workoutId: string
  exercise: WorkoutExercise
  exercises: readonly Exercise[]
  equipment: readonly string[]
  routineType: string
}

/** Swaps the exercise in this workout. "Change the plan too" makes later workouts use it as well. */
function LiveSwap({ workoutId, exercise, exercises, equipment, routineType, ...dropdown }: ActionView & Live) {
  const [changePlan, setChangePlan] = React.useState(false)
  const [act, busy] = useProgramAction()
  const id = React.useId()
  return (
    <SwapView
      {...dropdown}
      name={exercise.name}
      exerciseId={exercise.exerciseId}
      exercises={exercises}
      equipment={equipment}
      mine
      routineType={routineType}
      busy={busy}
      onSwap={(picked) =>
        act(() =>
          changeWorkoutExercise({ action: "swap", workoutId, position: exercise.position, exerciseId: picked.id, changePlan })
        )
      }
    >
      {exercise.dayExerciseId ? (
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor={id}>Change the plan too</Label>
          <Switch id={id} checked={changePlan} onCheckedChange={setChangePlan} />
        </div>
      ) : null}
    </SwapView>
  )
}

/** "This hurts": onto the pain list with a note, then the swaps, which leave it out from then on. */
function HurtsView(props: ActionView & Live) {
  const { exercise } = props
  const [note, setNote] = React.useState("")
  const [saved, setSaved] = React.useState(false)
  const [act, busy] = useProgramAction()
  const id = React.useId()
  if (saved) return <LiveSwap {...props} />
  return (
    <DropdownView
      title={`${exercise.name} hurts`}
      tip="It goes on your pain list, and swaps stop offering it until you take it off on the Exercises dashboard."
      back={props.back}
      dirty={note.trim() !== ""}
      busy={busy}
      onLeave={props.onLeave}
      onSubmit={() =>
        void act(() => changeExercise({ action: "avoid", exerciseId: exercise.exerciseId, note })).then((done) => done && setSaved(true))
      }
      footer={<FormButtons submitLabel="Add to pain list" busy={busy} onCancel={props.onClose} />}
    >
      <div className="grid gap-2">
        <Label htmlFor={id}>What happened</Label>
        <Textarea
          id={id}
          rows={2}
          maxLength={300}
          placeholder="Left shoulder clicked on the way down"
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
    </DropdownView>
  )
}

/** What can be done to the exercise being logged, in the footer on the right. */
export function liveActions({
  onRemoveLastSet,
  onRemove,
  ...live
}: Live & { onRemoveLastSet: () => void; onRemove: () => Promise<boolean> }): RecordAction[] {
  const { exercise } = live
  return [
    {
      tick: "swap",
      label: "Swap exercise",
      short: "Swap",
      icon: ArrowLeftRightIcon,
      view: (dropdown) => <LiveSwap {...dropdown} {...live} />,
    },
    {
      tick: "painful",
      label: "This hurts",
      icon: TriangleAlertIcon,
      view: (dropdown) => <HurtsView {...dropdown} {...live} />,
    },
    {
      tick: "last-set",
      label: "Remove the last set",
      short: "Last set",
      icon: MinusIcon,
      refusal: exercise.sets.length > 1 ? null : "An exercise keeps at least one set. Remove the exercise instead.",
      act: onRemoveLastSet,
    },
    {
      tick: "remove",
      label: "Remove from this workout",
      short: "Remove",
      icon: Trash2Icon,
      destructive: true,
      view: (dropdown) => (
        <ActionQuestion
          {...dropdown}
          title={`Remove ${exercise.name}?`}
          description="Its sets in this workout go with it. The program's week stays as it is."
          confirmLabel="Remove exercise"
          destructive
          describeError={getFitnessErrorMessage}
          work={onRemove}
        />
      ),
    },
  ]
}

/** Ticks exercises to add to the workout being logged. The program's week stays as it is. */
export function AddToWorkoutView({
  workoutId,
  exercises,
  routineType,
  ...dropdown
}: ActionView & { workoutId: string; exercises: readonly Exercise[]; routineType: string }) {
  const [ticked, setTicked] = React.useState<readonly string[]>([])
  const [act, busy] = useProgramAction()
  return (
    <DropdownView
      title="Add exercise"
      back={dropdown.back}
      dirty={ticked.length > 0}
      busy={busy}
      onLeave={dropdown.onLeave}
      onSubmit={() => {
        if (ticked.length === 0) return showErrorToast("Tick an exercise first.")
        const left = [...ticked]
        void act(async () => {
          // One at a time, so they keep the order they were ticked in, and a failure leaves only the rest ticked.
          try {
            while (left.length) {
              await changeWorkoutExercise({ action: "add", workoutId, exerciseId: left[0] })
              left.shift()
            }
          } finally {
            setTicked(left)
          }
        }).then((done) => done && dropdown.onClose())
      }}
      footer={
        <FormButtons
          submitLabel={ticked.length > 1 ? `Add ${ticked.length} exercises` : "Add exercise"}
          busy={busy}
          onCancel={dropdown.onClose}
        />
      }
    >
      <ExerciseList
        ticks
        exercises={exercises}
        picked={new Set(ticked)}
        routineType={routineType}
        onPick={({ id }) => setTicked((was) => (was.includes(id) ? was.filter((each) => each !== id) : [...was, id]))}
      />
    </DropdownView>
  )
}
