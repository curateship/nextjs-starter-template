import { ArrowLeftRightIcon, BedIcon, CircleCheckIcon, CopyIcon, PencilIcon, PlayIcon, SkipForwardIcon, Undo2Icon } from "lucide-react"

import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { dateThisWeek } from "@/components/fitness/program/day-groups"
import { NameView, WORKOUT_NAMES } from "@/components/fitness/program/name-view"
import { useStartWorkout } from "@/components/fitness/program/start-workout"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { CopyToDaysView } from "@/components/fitness/program/week-ticks"
import { MoveToDayView } from "@/components/fitness/program/exercise-actions"
import { ActionQuestion } from "@/components/shared/action-question"
import type { RecordAction } from "@/components/shared/record-footer"
import { changeBoard, changeWeek, type CalendarDay, type WeekDay, changeProgram } from "@/lib/api/fitness/programs"
import { logWorkout } from "@/lib/api/fitness/workouts"
import { WEEKDAY_NAMES, weekdayOf } from "@/lib/fitness/dates"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"

/**
 * Everything that can be done to one weekday's workout, in one order, for its
 * ⋮ on the Board, List and every tab's header (Tyler, 1 Jan 2027, part 9).
 * `byWeekday` is this week's calendar, so today's date can be started, done or
 * skipped. A coach has no row that logs.
 */
export function useDayActions({
  page,
  go,
  byWeekday,
}: Pick<ProgramViewProps, "page" | "go"> & { byWeekday: ReadonlyMap<number, CalendarDay> }) {
  const [act, busy] = useProgramAction()
  const { start, busy: starting } = useStartWorkout(page, go)
  const programId = page.program.id

  const actionsOf = (day: WeekDay): RecordAction[] => {
    if (page.program.archived) return []
    const { weekday } = day
    const isToday = weekday === weekdayOf(page.today)
    const date = byWeekday.get(weekday)
    const planned = date && date.dayId === day.id ? date : undefined
    const open = planned?.workoutId && planned.status !== "done" ? planned.workoutId : null
    const due = (planned?.day ?? dateThisWeek(page.today, weekday)) <= page.today
    const actions: RecordAction[] = []

    if (page.program.mine) {
      actions.push({
        tick: "start",
        label: isToday && open ? "Carry on" : "Start workout",
        icon: PlayIcon,
        act: () => void start(day, isToday ? planned : undefined),
      })
      if (open) {
        actions.push({
          tick: "done",
          label: "Finish the open workout",
          icon: CircleCheckIcon,
          act: () => go({ workout: open, open: undefined }),
        })
      } else if (due && planned?.status !== "done" && planned?.status !== "paused" && day.exercises.length > 0) {
        actions.push({
          tick: "done",
          label: "Mark the day done",
          icon: CircleCheckIcon,
          view: (dropdown) => (
            <ActionQuestion
              {...dropdown}
              title={`Mark ${day.name} done?`}
              description="Every set is logged just as it was planned, and next time's weights follow as after any workout."
              confirmLabel="Mark it done"
              describeError={getFitnessErrorMessage}
              work={() => act(() => logWorkout({ action: "dayDone", dayId: day.id }))}
            />
          ),
        })
      }
    }

    actions.push(
      {
        tick: "rename",
        label: "Rename",
        icon: PencilIcon,
        view: (dropdown) => (
          <NameView
            {...dropdown}
            title={`Rename ${day.name}`}
            label="Workout name"
            start={day.name}
            maxLength={60}
            submitLabel="Rename"
            suggestions={WORKOUT_NAMES}
            busy={busy}
            onSave={(name) => act(() => changeWeek({ action: "setDay", programId, weekday, name }))}
          />
        ),
      },
      {
        tick: "swap",
        label: "Swap with another day",
        icon: ArrowLeftRightIcon,
        view: (dropdown) => (
          <MoveToDayView
            {...dropdown}
            title={`Swap ${day.name} with`}
            page={page}
            except={weekday}
            act={act}
            onMove={async (to) => {
              await changeBoard({ action: "swapDays", programId, from: weekday, to })
              go({ day: to }, { replace: true })
            }}
          />
        ),
      },
      {
        tick: "copy",
        label: "Copy to days",
        icon: CopyIcon,
        view: (dropdown) => (
          <CopyToDaysView
            {...dropdown}
            title={`Copy ${day.name}`}
            tip="The copies have the same exercises, sets, reps and weights. Each day keeps its own weights from then on."
            busy={busy}
            rowOf={(to) => {
              if (to === weekday) return null
              const there = page.week.find((entry) => entry.weekday === to)
              return { line: there ? `Replaces ${there.name}` : "Rest day, becomes a workout" }
            }}
            onCopy={(weekdays) => act(() => changeBoard({ action: "copyDay", dayId: day.id, weekdays }))}
          />
        ),
      }
    )
    // Only a date still ahead, or today's, can be skipped or brought back.
    if (planned && !planned.workoutId && planned.day >= page.today && (planned.status === "planned" || planned.status === "skipped")) {
      const skipped = planned.status === "skipped"
      actions.push({
        tick: "skip",
        label: skipped ? "Don't skip this day" : "Skip this day",
        icon: skipped ? Undo2Icon : SkipForwardIcon,
        act: () => void act(() => changeProgram({ action: "skip", scheduledId: planned.id, skipped: !skipped })),
      })
    }
    actions.push({
      tick: "rest",
      label: "Make it a rest day",
      icon: BedIcon,
      destructive: true,
      view: (dropdown) => (
        <ActionQuestion
          {...dropdown}
          title={`Make ${WEEKDAY_NAMES[weekday]} a rest day?`}
          description={`${day.name} and its ${day.exercises.length} ${day.exercises.length === 1 ? "exercise" : "exercises"} come off ${WEEKDAY_NAMES[weekday]}, and its planned dates leave the calendar. Workouts already logged stay in History.`}
          confirmLabel="Make it a rest day"
          destructive
          describeError={getFitnessErrorMessage}
          work={() => act(() => changeWeek({ action: "restDay", dayId: day.id }))}
        />
      ),
    })
    return actions
  }
  return { actionsOf, busy: busy || starting }
}
