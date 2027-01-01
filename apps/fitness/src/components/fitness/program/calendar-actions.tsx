
import { ExternalLinkIcon, PlayIcon, SkipForwardIcon, Trash2Icon, Undo2Icon } from "lucide-react"

import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { calendarChanged } from "@/components/fitness/program/calendar-version"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { ActionQuestion } from "@/components/shared/action-question"
import type { RecordAction } from "@/components/shared/record-footer"
import { changeProgram, type CalendarDay } from "@/lib/api/fitness/programs"
import { beginWorkout } from "@/lib/api/fitness/workouts"
import { formatDay, type Day } from "@/lib/fitness/dates"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import { reportFitnessError } from "@/lib/fitness/report-error"
import type { ScheduleStatus } from "@/lib/fitness/schedule"

/** How each calendar status is named. The dot beside it (`status-dot.tsx`) is never the only sign. */
export const SCHEDULE_STATUS: Record<ScheduleStatus, { label: string }> = {
  planned: { label: "Planned" },
  done: { label: "Done" },
  missed: { label: "Missed" },
  paused: { label: "Paused" },
  skipped: { label: "Skipped" },
}

/**
 * Moves one calendar day to another date and tells both panels to read the
 * calendar again. Answers whether it moved, so a caller can close what it had
 * open.
 */
export async function moveCalendarDay(entry: CalendarDay, toDay: Day) {
  if (toDay === entry.day) return false
  try {
    await changeProgram({ action: "move", scheduledId: entry.id, toDay })
    calendarChanged()
    return true
  } catch (failure) {
    reportFitnessError(failure)
    return false
  }
}

/** A date still to do can go to another day. One that is done stays where it was done. */
export const canMove = (entry: CalendarDay) => entry.status === "planned" || entry.status === "missed" || entry.status === "skipped"

/** What can be done to a calendar date, from its right-click and its footer on the right. Moving it is its Date line, or a drag. */
export function useCalendarActions({ page, go }: Pick<ProgramViewProps, "page" | "go">) {
  const [act, busy] = useProgramAction()
  const readOnly = page.program.archived
  const open = (workout: string) => go({ workout, open: undefined })
  return (entry: CalendarDay): RecordAction[] => {
    const { workoutId } = entry
    const actions: RecordAction[] = []
    if (entry.status === "done" && workoutId) {
      actions.push({ tick: "start", label: "Open workout", short: "Open", icon: ExternalLinkIcon, primary: true, act: () => open(workoutId) })
    }
    if (readOnly) return actions
    const toDo = entry.status === "planned" || entry.status === "missed"
    if (toDo && page.program.mine) {
      actions.push({
        tick: "start",
        label: workoutId ? "Carry on with this workout" : "Start this workout",
        short: workoutId ? "Carry on" : "Start",
        icon: PlayIcon,
        primary: true,
        busy,
        act: () => void act(async () => open((await beginWorkout({ from: "scheduled", scheduledId: entry.id })).id)),
      })
    }
    if (toDo && !workoutId) {
      actions.push({ tick: "skip", label: "Skip this day", short: "Skip", icon: SkipForwardIcon, busy, act: () => void act(() => changeProgram({ action: "skip", scheduledId: entry.id, skipped: true })) })
    }
    if (entry.status === "skipped") {
      actions.push({ tick: "skip", label: "Don't skip", icon: Undo2Icon, busy, act: () => void act(() => changeProgram({ action: "skip", scheduledId: entry.id, skipped: false })) })
    }
    if (entry.extra && !workoutId) {
      actions.push({
        tick: "remove",
        label: "Remove",
        icon: Trash2Icon,
        destructive: true,
        view: (dropdown) => (
          <ActionQuestion
            {...dropdown}
            title={`Remove ${entry.dayName}?`}
            description={`It was planned for ${formatDay(entry.day)} only. Your week stays as it is.`}
            confirmLabel="Remove workout"
            destructive
            describeError={getFitnessErrorMessage}
            work={() => act(() => changeProgram({ action: "removeExtra", scheduledId: entry.id }))}
          />
        ),
      })
    }
    return actions
  }
}
