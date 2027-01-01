import * as React from "react"
import { BedIcon, DumbbellIcon, Loader2Icon, PlayIcon } from "lucide-react"

import { ActionButton, ActionsMenu } from "@/components/fitness/actions-menu"
import { findOnBoard } from "@/components/fitness/board/board-data"
import { IdeaPanel } from "@/components/fitness/board/idea-panel"
import { PanelBody } from "@/components/fitness/dashboard/panel-parts"
import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { newWorkoutAction, planWeekActions } from "@/components/fitness/program/add-menu"
import { useDayActions } from "@/components/fitness/program/day-actions"
import { DayExercisePanel } from "@/components/fitness/program/day-exercise-panel"
import { dayLine } from "@/components/fitness/program/day-groups"
import { DayExercises, DayHeading } from "@/components/fitness/program/day-list"
import { PhoneDays } from "@/components/fitness/program/phone-days"
import { useStartWorkout } from "@/components/fitness/program/start-workout"
import { useThisWeek } from "@/components/fitness/program/this-week"
import { EmptyRecord } from "@/components/crm/record-frame"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { WEEKDAY_NAMES, weekdayOf } from "@/lib/fitness/dates"

function dayOf(page: ProgramViewProps["page"], weekday: number) {
  return page.week.find((entry) => entry.weekday === weekday) ?? null
}

/**
 * The day's ⋮, last in the middle panel's header on every tab. The Board and
 * List have their own. Away from Day it acts on the weekday last picked, today's by default. A
 * rest day has nothing to change, so it has none.
 */
export function DayMenu({ page, search, go }: ProgramViewProps) {
  const day = dayOf(page, search.day)
  const { byWeekday } = useThisWeek(page.program.id, page.today)
  const { actionsOf, busy } = useDayActions({ page, go, byWeekday })
  if (!day) return null
  return <ActionsMenu label={`More for ${WEEKDAY_NAMES[day.weekday]}`} actions={actionsOf(day)} busy={busy} />
}

/**
 * Start workout, the middle header's main button on every view: it starts the
 * weekday last picked, or carries on with today's if it is already open. Only
 * the person who trains sees it, and in a narrow header it keeps its icon and
 * drops its words.
 */
export function StartWorkoutButton({ page, search, go }: ProgramViewProps) {
  const day = dayOf(page, search.day)
  const { byWeekday } = useThisWeek(page.program.id, page.today)
  const { start, busy } = useStartWorkout(page, go)
  if (!day || !page.program.mine || page.program.archived) return null
  const todayRow = search.day === weekdayOf(page.today) ? byWeekday.get(search.day) : undefined
  const label = todayRow?.workoutId && todayRow.dayId === day.id ? "Carry on" : "Start workout"
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          className="@max-3xl:size-8 @max-3xl:px-0"
          aria-label={`${label}: ${day.name}`}
          disabled={busy}
          onClick={() => void start(day, todayRow)}
        >
          {busy ? <Loader2Icon className="animate-spin" /> : <PlayIcon className="fill-current" />}
          <span className="@max-3xl:hidden">{label}</span>
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        {label}: {day.name}
      </TooltipContent>
    </Tooltip>
  )
}

/**
 * The middle panel on the Day view, as Tyler drew it on 18 Oct 2026: the
 * picked weekday's workout as a large heading, then its exercises in order. A
 * rest day says so, and can become a workout day or take a whole new week.
 */
export function DayMiddle({ page, search, go }: ProgramViewProps) {
  const weekday = search.day
  const day = dayOf(page, weekday)
  const [held, setHeld] = React.useState(false)
  return (
    <PhoneDays search={search} go={go} held={held}>
      {day ? (
        <DayExercises key={day.id} page={page} go={go} day={day} pickedId={search.open} canChange={!page.program.archived} onHeld={setHeld} />
      ) : (
        <PanelBody padded={false}>
          <DayHeading title="Rest" line={dayLine(page, weekday, null)} />
          <div className="grid justify-items-start gap-4 p-5">
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <BedIcon className="size-4 shrink-0" aria-hidden />
              {WEEKDAY_NAMES[weekday]} is a rest day. Nothing is planned and nothing counts as missed.
            </p>
            {page.program.archived ? null : (
              <div className="flex flex-wrap gap-2">
                {[newWorkoutAction({ page, go, weekday }), ...planWeekActions({ page })].map((action) => (
                  <ActionButton key={action.tick} action={action} variant="outline">
                    <action.icon />
                    {action.label}
                  </ActionButton>
                ))}
              </div>
            )}
          </div>
        </PanelBody>
      )}
    </PhoneDays>
  )
}

/** The right panel on Board and List: the open exercise of any day, or the open idea. */
export function BoardRight({ page, search, go }: ProgramViewProps) {
  const found = findOnBoard(page, search.open)
  if (!found) {
    return <EmptyRecord title="Exercise" icon={<DumbbellIcon />} line="No exercises in this week yet." hideLabel="Hide the exercise" />
  }
  if ("idea" in found) return <IdeaPanel key={found.idea.id} page={page} idea={found.idea} go={go} />
  return <DayExercisePanel key={found.row.id} page={page} day={found.day} row={found.row} go={go} />
}

/** The right panel on the Day view: the open exercise, or a rest day's empty panel. */
export function DayRight({ page, search, go }: ProgramViewProps) {
  const day = dayOf(page, search.day)
  const row = day?.exercises.find((entry) => entry.id === search.open)
  if (!day || !row) {
    return (
      <EmptyRecord
        title="Exercise"
        icon={<DumbbellIcon />}
        line={day ? "No exercises on this day yet." : "A rest day has no exercises."}
        hideLabel="Hide the exercise"
      />
    )
  }
  return <DayExercisePanel key={row.id} page={page} day={day} row={row} go={go} />
}
