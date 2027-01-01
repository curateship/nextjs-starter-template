import * as React from "react"
import { CalendarPlusIcon, DumbbellIcon, LayoutTemplateIcon, Loader2Icon, NotebookPenIcon, PlusIcon, SparklesIcon } from "lucide-react"

import { ActionsMenu } from "@/components/fitness/actions-menu"
import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { NameView, WORKOUT_NAMES } from "@/components/fitness/program/name-view"
import { NewExerciseView, type PlanPlace } from "@/components/fitness/program/new-exercise"
import { AiWeekView, TemplateView } from "@/components/fitness/program/plan-views"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import type { ActionView, RecordAction } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { changeWeek } from "@/lib/api/fitness/programs"
import { beginWorkout } from "@/lib/api/fitness/workouts"
import { WEEK_MONDAY_FIRST, WEEKDAY_NAMES } from "@/lib/fitness/dates"
import type { BodyPart } from "@/lib/fitness/exercise-catalog"

type Places = Pick<ProgramViewProps, "page" | "go">

export const newExerciseAction = ({ page, go, place, bodyPart, label }: Places & { place: PlanPlace; bodyPart?: BodyPart; label?: string }): RecordAction => ({
  tick: "exercise",
  label: label ?? "New exercise",
  icon: DumbbellIcon,
  view: (dropdown) => <NewExerciseView {...dropdown} page={page} go={go} place={place} bodyPart={bodyPart} />,
})

export const newWorkoutAction = ({ page, go, weekday }: Places & { weekday?: number }): RecordAction => ({
  tick: "workout",
  label: "New workout",
  icon: CalendarPlusIcon,
  view: (dropdown) => <NewWorkoutView {...dropdown} page={page} go={go} weekday={weekday} />,
})

/** A rest day's name makes it a workout day. */
function NewWorkoutView({ page, go, weekday: start, ...dropdown }: ActionView & Places & { weekday?: number }) {
  const resting = WEEK_MONDAY_FIRST.filter((weekday) => !page.week.some((day) => day.weekday === weekday))
  const [weekday, setWeekday] = React.useState<number>(resting.find((entry) => entry === start) ?? resting[0])
  const [act, busy] = useProgramAction()
  const id = React.useId()
  return (
    <NameView
      {...dropdown}
      title="New workout"
      label="Workout name"
      placeholder="Push, Pull, Legs..."
      maxLength={60}
      submitLabel="Create workout"
      suggestions={WORKOUT_NAMES}
      busy={busy}
      onSave={async (name) => {
        const done = await act(() => changeWeek({ action: "setDay", programId: page.program.id, weekday, name }))
        if (done) go({ day: weekday, open: undefined })
        return done
      }}
    >
      <div className="grid gap-2">
        <Label htmlFor={id}>Day</Label>
        <Select value={String(weekday)} onValueChange={(value) => setWeekday(Number(value))}>
          <SelectTrigger id={id} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {resting.map((entry) => (
              <SelectItem key={entry} value={String(entry)}>
                {WEEKDAY_NAMES[entry]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </NameView>
  )
}

/** The two ways to fill every weekday at once. */
export const planWeekActions = ({ page }: Pick<Places, "page">): RecordAction[] => [
  {
    tick: "template",
    label: "Use a template",
    icon: LayoutTemplateIcon,
    view: (dropdown) => <TemplateView {...dropdown} page={page} />,
  },
  {
    tick: "ai",
    label: "Build the week with AI",
    icon: SparklesIcon,
    view: (dropdown) => <AiWeekView {...dropdown} page={page} />,
  },
]

/**
 * "+ Add" on the Board, List and Day: an exercise, a workout on a rest day, a
 * workout that isn't on the week, and the two ways to plan the whole week
 * (Tyler, 1 Jan 2027, part 8). Leaving an extra workout with nothing ticked
 * throws it away.
 */
export function AddMenu({ page, go, search }: ProgramViewProps) {
  const [act, busy] = useProgramAction()
  if (page.program.archived) return null
  const actions = [newExerciseAction({ page, go, place: search.day })]
  if (page.week.length < 7) actions.push(newWorkoutAction({ page, go, weekday: search.day }))
  if (page.program.mine) {
    actions.push({
      tick: "extra",
      label: "Log an extra workout",
      icon: NotebookPenIcon,
      act: () =>
        void act(async () => {
          const { id } = await beginWorkout({ from: "empty", programId: page.program.id })
          go({ workout: id, open: undefined })
        }),
    })
  }
  return (
    <ActionsMenu
      label="Add"
      actions={[...actions, ...planWeekActions({ page })]}
      trigger={
        <Button type="button" variant="outline" size="sm" className="h-8 @max-3xl:w-8 @max-3xl:px-0" aria-label="Add" disabled={busy}>
          {busy ? <Loader2Icon className="animate-spin" /> : <PlusIcon />}
          <span className="@max-3xl:hidden">Add</span>
        </Button>
      }
    />
  )
}
