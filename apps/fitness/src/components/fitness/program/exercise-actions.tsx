import {
  ArrowLeftRightIcon,
  CalendarPlusIcon,
  CopyIcon,
  LightbulbIcon,
  Link2Icon,
  Trash2Icon,
  TrendingUpIcon,
  TriangleAlertIcon,
  Unlink2Icon,
} from "lucide-react"

import { ActionQuestion } from "@/components/shared/action-question"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView, RecordAction } from "@/components/shared/record-footer"
import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { ExerciseList } from "@/components/fitness/exercise-picker"
import { groupByBodyPart } from "@/components/fitness/program/day-groups"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { CopyToDaysView } from "@/components/fitness/program/week-ticks"
import { Button } from "@/components/ui/button"
import { changeExercise, type Exercise } from "@/lib/api/fitness/exercises"
import { changeBoard, changeWeek, type DayExercise, type WeekDay } from "@/lib/api/fitness/programs"
import { WEEK_MONDAY_FIRST, WEEKDAY_NAMES } from "@/lib/fitness/dates"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import { standIns } from "@/lib/fitness/swaps"

type Act = ReturnType<typeof useProgramAction>[0]
type Page = ProgramViewProps["page"]

/** An exercise's picker in a dropdown, for a swap: what fits first, then everything. */
export function SwapView({
  name,
  exerciseId,
  exercises,
  equipment,
  mine,
  routineType,
  busy,
  onSwap,
  children,
  ...dropdown
}: ActionView & {
  name: string
  exerciseId: string
  exercises: readonly Exercise[]
  equipment: readonly string[]
  /** A coach can't add to the person's own exercises from here. */
  mine: boolean
  routineType: string
  busy: boolean
  onSwap: (exercise: Exercise) => Promise<boolean>
  /** A choice that goes with the swap, over the list. */
  children?: React.ReactNode
}) {
  const original = exercises.find((entry) => entry.id === exerciseId)
  return (
    <DropdownView title={`Swap ${name}`} back={dropdown.back} busy={busy} onLeave={dropdown.onLeave}>
      {children}
      <ExerciseList
        exercises={exercises.filter((entry) => entry.id !== exerciseId)}
        first={original ? standIns(exercises, original, equipment) : undefined}
        routineType={mine ? routineType : undefined}
        onPick={(exercise) => void onSwap(exercise).then((done) => done && dropdown.onClose())}
      />
    </DropdownView>
  )
}

/** Picks the weekday something moves to. */
export function MoveToDayView({
  title,
  page,
  except,
  act,
  onMove,
  ...dropdown
}: ActionView & {
  title: string
  page: Page
  except?: number
  act: Act
  onMove: (weekday: number) => Promise<unknown>
}) {
  return (
    <DropdownView title={title} back={dropdown.back} onLeave={dropdown.onLeave}>
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5" aria-label="Weekdays">
        {WEEK_MONDAY_FIRST.filter((weekday) => weekday !== except).map((weekday) => (
          <li key={weekday}>
            <Button
              type="button"
              variant="ghost"
              className="h-auto min-h-9 w-full justify-start py-1 text-left"
              onClick={() => void act(() => onMove(weekday)).then((done) => done && dropdown.onClose())}
            >
              <span className="grid min-w-0 leading-tight">
                <span className="text-sm font-normal">{WEEKDAY_NAMES[weekday]}</span>
                <span className="truncate text-xs font-normal text-muted-foreground">
                  {page.week.find((day) => day.weekday === weekday)?.name ?? "Rest day"}
                </span>
              </span>
            </Button>
          </li>
        ))}
      </ul>
    </DropdownView>
  )
}

/** Painful on or off, for the person's own exercises list. A coach reads the mark and can't change it. */
export function painfulAction(exercise: Pick<Exercise, "id" | "avoided">, act: Act): RecordAction {
  return {
    tick: "painful",
    label: exercise.avoided ? "Not painful any more" : "Mark as painful",
    short: "Painful",
    icon: TriangleAlertIcon,
    act: () =>
      void act(() =>
        exercise.avoided
          ? changeExercise({ action: "unavoid", exerciseId: exercise.id })
          : changeExercise({ action: "avoid", exerciseId: exercise.id, note: "" })
      ),
  }
}

/**
 * Everything that can be done to one exercise of the week, in one place: the
 * footer and its ⋮ on the right, and the right-click of its row and its card
 * (Tyler, 1 Jan 2027, parts 5, 8 and 9).
 */
export function useExerciseActions({ page, go }: Pick<ProgramViewProps, "page" | "go">) {
  const [act, busy] = useProgramAction()
  const { mine, archived, routineType } = page.program
  const library = new Map(page.exercises.map((entry) => [entry.id, entry]))

  return (day: WeekDay, row: DayExercise): RecordAction[] => {
    const exercise = library.get(row.exerciseId)
    const name = exercise?.name ?? "this exercise"
    const actions: RecordAction[] = []
    if (page.lastTimes[row.exerciseId]) {
      actions.push({
        tick: "progress",
        label: "See progress",
        short: "Progress",
        icon: TrendingUpIcon,
        act: () => go({ view: "progress", open: row.exerciseId }),
      })
    }
    if (archived) return actions

    actions.push({
      tick: "swap",
      label: "Swap exercise",
      short: "Swap",
      icon: ArrowLeftRightIcon,
      view: (dropdown) => (
        <SwapView
          {...dropdown}
          name={name}
          exerciseId={row.exerciseId}
          exercises={page.exercises}
          equipment={page.baseline.equipment}
          mine={mine}
          routineType={routineType}
          busy={busy}
          onSwap={(picked) =>
            act(() => changeWeek({ action: "updateExercise", dayExerciseId: row.id, change: { exerciseId: picked.id } }))
          }
        />
      ),
    })

    // Counted as the day shows them, body part by body part, which is the order the server keeps.
    const shown = groupByBodyPart(day.exercises, library).flatMap((group) => group.rows)
    const above = shown[shown.findIndex((entry) => entry.id === row.id) - 1]
    const joined = row.groupKey !== null && above?.groupKey === row.groupKey
    if (above) {
      actions.push({
        tick: "superset",
        label: joined ? "Take out of the superset" : "Superset with the one above",
        short: "Superset",
        icon: joined ? Unlink2Icon : Link2Icon,
        act: () => void act(() => changeWeek({ action: "superset", dayExerciseId: row.id, joined: !joined })),
      })
    }
    actions.push(
      {
        tick: "move",
        label: "Move to another day",
        short: "Move",
        icon: CalendarPlusIcon,
        view: (dropdown) => (
          <MoveToDayView
            {...dropdown}
            title={`Move ${name}`}
            page={page}
            except={day.weekday}
            act={act}
            onMove={(weekday) => changeBoard({ action: "move", ids: [row.id], weekday })}
          />
        ),
      },
      {
        tick: "copy",
        label: "Copy to days",
        short: "Copy",
        icon: CopyIcon,
        view: (dropdown) => (
          <CopyToDaysView
            {...dropdown}
            title={`Copy ${name}`}
            busy={busy}
            rowOf={(weekday) => {
              if (weekday === day.weekday) return null
              const there = page.week.find((entry) => entry.weekday === weekday)
              if (!there) return { line: "Rest day, becomes a workout" }
              return there.exercises.some((entry) => entry.exerciseId === row.exerciseId)
                ? { line: `${there.name} has it already`, refused: true }
                : { line: there.name }
            }}
            onCopy={(weekdays) => act(() => changeBoard({ action: "copyExercise", dayExerciseId: row.id, weekdays }))}
          />
        ),
      },
      {
        tick: "idea",
        label: "Move to Ideas",
        short: "To Ideas",
        icon: LightbulbIcon,
        act: () => void act(() => changeBoard({ action: "toIdeas", ids: [row.id] })),
      }
    )
    if (exercise && mine) actions.push(painfulAction(exercise, act))
    actions.push({
      tick: "remove",
      label: `Remove from ${day.name}`,
      short: "Remove",
      icon: Trash2Icon,
      destructive: true,
      view: (dropdown) => (
        <ActionQuestion
          {...dropdown}
          title={`Remove ${name} from ${day.name}?`}
          description="It comes off this day. Sets you already logged stay in History."
          confirmLabel="Remove"
          destructive
          describeError={getFitnessErrorMessage}
          work={() => act(() => changeWeek({ action: "removeExercise", dayExerciseId: row.id }))}
        />
      ),
    })
    return actions
  }
}
