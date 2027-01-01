import * as React from "react"

import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { ExerciseList } from "@/components/fitness/exercise-picker"
import { NumberLine, WeightBox } from "@/components/fitness/number-box"
import { restOptions } from "@/components/fitness/program/plan-rows"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { Exercise } from "@/lib/api/fitness/exercises"
import { changeBoard } from "@/lib/api/fitness/programs"
import { WEEK_MONDAY_FIRST, WEEKDAY_NAMES } from "@/lib/fitness/dates"
import { BODY_PART_LABELS, bodyPartOf, musclesOfBodyPart, type BodyPart } from "@/lib/fitness/exercise-catalog"
import { usualSets } from "@/lib/fitness/usual-sets"
import { showErrorToast } from "@/lib/toast/error-toast"

/** Where new exercises go: a weekday, or the program's Ideas. */
export type PlanPlace = number | "ideas"

/**
 * New exercise, in a dropdown from "+ Add", a day's +, a body part's + and the
 * Ideas column (Tyler, 1 Jan 2027, pick 26). Exercises are ticked first. With
 * one ticked, its usual sets, reps, weight and rest can be changed before it
 * goes in. With several, each goes in with its own usual numbers, "Add 3
 * exercises". Clicking away keeps it open.
 *
 * A Calisthenics program asks for a rep range instead of reps and a weight.
 * From a body part's + only that part's exercises are listed. The server puts
 * each one at the end of its body part (`settleDayOrder`).
 */
export function NewExerciseView({
  page,
  go,
  place: start,
  bodyPart,
  ...dropdown
}: ActionView & Pick<ProgramViewProps, "page" | "go"> & { place: PlanPlace; bodyPart?: BodyPart }) {
  const { unit, stepKg } = page.preferences
  const calisthenics = page.program.routineType === "calisthenics"
  const base = React.useId()
  const [place, setPlace] = React.useState<PlanPlace>(start)
  const [ticked, setTicked] = React.useState<readonly Exercise[]>([])
  const [numbers, setNumbers] = React.useState(() => ({ ...usualSets({ movement: "push", isTimed: false }, calisthenics), weightKg: 0 }))
  const [act, busy] = useProgramAction()
  const one = ticked.length === 1 ? ticked[0] : null
  const choices = bodyPart ? page.exercises.filter((entry) => bodyPartOf(entry.muscles) === bodyPart) : page.exercises

  function tick(exercise: Exercise) {
    const next = ticked.some((entry) => entry.id === exercise.id)
      ? ticked.filter((entry) => entry.id !== exercise.id)
      : [...ticked, exercise]
    setTicked(next)
    if (next.length === 1) setNumbers({ ...usualSets(next[0], calisthenics), weightKg: 0 })
  }

  async function add() {
    if (ticked.length === 0) return showErrorToast("Tick an exercise first.")
    const items = ticked.map((exercise) => ({
      exerciseId: exercise.id,
      ...(one ? { ...numbers, ...(calisthenics ? { reps: numbers.repsMin ?? numbers.reps } : {}) } : { ...usualSets(exercise, calisthenics), weightKg: 0 }),
    }))
    let opened: string | undefined
    const done = await act(async () => {
      const answer = await changeBoard(
        place === "ideas"
          ? { action: "addIdeas", programId: page.program.id, items }
          : { action: "add", programId: page.program.id, weekday: place, items }
      )
      opened = answer.ids?.[0]
    })
    if (!done) return
    dropdown.onClose()
    if (opened) go({ ...(place === "ideas" ? {} : { day: place }), open: opened })
  }

  const set = (change: Partial<typeof numbers>) => setNumbers((was) => ({ ...was, ...change }))
  const seconds = one?.isTimed ?? false
  return (
    <DropdownView
      title={bodyPart ? `New ${BODY_PART_LABELS[bodyPart].toLowerCase()} exercise` : "New exercise"}
      back={dropdown.back}
      dirty={ticked.length > 0}
      busy={busy}
      onLeave={dropdown.onLeave}
      onSubmit={() => void add()}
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
        exercises={choices}
        muscles={bodyPart ? musclesOfBodyPart(bodyPart) : undefined}
        picked={new Set(ticked.map((entry) => entry.id))}
        routineType={page.program.mine ? page.program.routineType : undefined}
        onPick={tick}
      />
      <div className="grid gap-2">
        <Label htmlFor={`${base}-place`}>Goes on</Label>
        <Select value={String(place)} onValueChange={(value) => setPlace(value === "ideas" ? "ideas" : Number(value))}>
          <SelectTrigger id={`${base}-place`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {WEEK_MONDAY_FIRST.map((weekday) => (
              <SelectItem key={weekday} value={String(weekday)}>
                {WEEKDAY_NAMES[weekday]} · {page.week.find((day) => day.weekday === weekday)?.name ?? "Rest day"}
              </SelectItem>
            ))}
            <SelectItem value="ideas">Ideas</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {one ? (
        <div className="grid grid-cols-2 gap-3">
          <NumberLine id={`${base}-sets`} label="Sets" value={numbers.sets} min={1} max={20} onCommit={(sets) => set({ sets })} />
          {calisthenics ? null : (
            <NumberLine id={`${base}-reps`} label="Reps" value={numbers.reps} min={1} max={100} onCommit={(reps) => set({ reps })} />
          )}
          {calisthenics ? (
            <>
              <NumberLine
                id={`${base}-from`}
                label={seconds ? "Seconds from" : "Reps from"}
                value={numbers.repsMin ?? numbers.reps}
                min={1}
                max={100}
                onCommit={(from) => set({ repsMin: from, repsMax: Math.max(from, numbers.repsMax ?? from) })}
              />
              <NumberLine
                id={`${base}-to`}
                label="To"
                value={numbers.repsMax ?? numbers.reps}
                min={numbers.repsMin ?? 1}
                max={100}
                onCommit={(to) => set({ repsMax: to })}
              />
            </>
          ) : (
            <div className="grid min-w-0 gap-2">
              <Label htmlFor={`${base}-weight`}>{one.isBodyweight ? "Added weight" : "Weight"}</Label>
              <WeightBox
                id={`${base}-weight`}
                label="Weight"
                labelled
                valueKg={numbers.weightKg}
                unit={unit}
                stepKg={stepKg}
                placeholder="0"
                onCommit={(weightKg) => set({ weightKg: weightKg ?? 0 })}
              />
            </div>
          )}
          <div className="grid min-w-0 gap-2">
            <Label htmlFor={`${base}-rest`}>Rest</Label>
            <Select value={String(numbers.restSeconds)} onValueChange={(value) => set({ restSeconds: Number(value) })}>
              <SelectTrigger id={`${base}-rest`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {restOptions(numbers.restSeconds).map((choice) => (
                  <SelectItem key={choice.value} value={choice.value}>
                    {choice.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      ) : ticked.length > 1 ? (
        <p className="text-[13px] text-muted-foreground">Each goes in with its usual sets, reps and rest.</p>
      ) : null}
    </DropdownView>
  )
}
