import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { CalendarIcon, ClockIcon, GaugeIcon, HistoryIcon, LayersIcon, StickyNoteIcon, TrophyIcon, WeightIcon } from "lucide-react"

import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { LiftCoachNotes, WorkoutCoachNotes } from "@/components/fitness/history/coach-notes"
import { PastSet } from "@/components/fitness/history/past-set"
import { useWorkoutActions } from "@/components/fitness/history/workout-actions"
import { markWords } from "@/components/fitness/progress/records-timeline"
import { recordStatus } from "@/components/fitness/state-words"
import { PropertyFact, PropertyLong, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordFooter } from "@/components/shared/record-footer"
import type { RecordBroken } from "@/lib/api/fitness/progress"
import { loadWorkoutPage } from "@/lib/api/fitness/workouts"
import { formatDay } from "@/lib/fitness/dates"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import { formatWeight, type WeightUnit } from "@/lib/fitness/weights"
import { NONE } from "@/lib/fitness/words"

/**
 * A logged workout, open on the right of History in the one shape every open
 * record has (Tyler, 1 Jan 2027, part 5). Its facts are one Details block with
 * up to three tabs (Tyler, the same day: "Consolidate them into as one blocks
 * with 3 tabs that make sense"): General with its figures, Records with what it
 * broke, and Exercises with every lift and its sets. Coach notes stay a card of
 * their own, since somebody writes there. The grey footer has Open, Do this
 * again and Delete. The person can change a set where it stands. A coach sees
 * the same, writes notes on it and changes nothing else.
 */
export function WorkoutDetail({
  workoutId,
  unit,
  records,
  page,
  go,
}: Pick<ProgramViewProps, "page" | "go"> & {
  workoutId: string
  unit: WeightUnit
  /** Every record the person broke; this workout's are picked out. */
  records: readonly RecordBroken[]
}) {
  const router = useRouter()
  const actionsOf = useWorkoutActions({ page, go })
  const [loaded, setLoaded] = React.useState<Awaited<ReturnType<typeof loadWorkoutPage>> | null>(null)
  const [failed, setFailed] = React.useState<string | null>(null)
  const live = React.useRef(true)

  const read = React.useCallback(
    () =>
      loadWorkoutPage(workoutId).then(
        (next) => {
          if (live.current) setLoaded(next)
        },
        (error: unknown) => {
          if (live.current) setFailed(getFitnessErrorMessage(error))
        }
      ),
    [workoutId]
  )
  React.useEffect(() => {
    live.current = true
    void read()
    return () => {
      live.current = false
    }
  }, [read])

  if (!loaded) {
    return <EmptyRecord title="Workout" icon={<HistoryIcon />} line={failed ?? ""} loading={!failed} hideLabel="Hide the workout" />
  }
  const { workout, coachNotes: notes, canNote, canChange } = loaded
  const finished = Boolean(workout.finishedAt)
  const minutes = workout.finishedAt
    ? Math.max(1, Math.round((Date.parse(workout.finishedAt) - Date.parse(workout.startedAt)) / 60000))
    : null
  const done = workout.exercises.flatMap((exercise) => exercise.sets.filter((set) => set.kind === "working" && set.done))
  const total = done.reduce((sum, set) => sum + ((set.weightKg ?? 0) + (set.bodyweightKg ?? 0)) * (set.reps ?? 0), 0)
  const broken = records.filter((record) => record.workoutId === workout.id)
  const noting = {
    notes,
    canNote,
    finished,
    workoutId: workout.id,
    onChange: (coachNotes: typeof notes) => {
      setLoaded((was) => (was ? { ...was, coachNotes } : was))
      // The mark on its card comes and goes with its notes.
      void router.invalidate()
    },
  }

  return (
    <RecordFrame
      avatar={<HistoryIcon className="size-5 text-muted-foreground" />}
      title={workout.name}
      line={formatDay(workout.day)}
      status={finished ? undefined : recordStatus("unfinished")}
      hideLabel="Hide the workout"
      body={
        <>
          <RecordDetails
            storageId="fitness-history-summary"
            tabs={[
              {
                key: "general",
                name: "General",
                lines: (
                  <PropertyRows>
                    <PropertyFact icon={<CalendarIcon />} label="Day" value={formatDay(workout.day)} />
                    <PropertyFact icon={<ClockIcon />} label="Minutes" value={minutes === null ? "Not finished" : String(minutes)} tone={minutes === null ? "empty" : "plain"} />
                    <PropertyFact icon={<LayersIcon />} label="Sets done" value={String(done.length)} />
                    {workout.exercises.some((exercise) => exercise.measure === "load") ? (
                      <PropertyFact icon={<WeightIcon />} label="Total lifted" value={formatWeight(total, unit)} />
                    ) : null}
                    <PropertyFact
                      icon={<GaugeIcon />}
                      label="How hard"
                      value={workout.effort === null ? NONE : `${workout.effort} of 10`}
                      tone={workout.effort === null ? "empty" : "plain"}
                    />
                    {workout.note ? (
                      <PropertyLong icon={<StickyNoteIcon />} label="Note">
                        {workout.note}
                      </PropertyLong>
                    ) : null}
                  </PropertyRows>
                ),
              },
              broken.length
                ? {
                    key: "records",
                    name: "Records",
                    count: broken.length,
                    lines: (
                      <ul className="divide-y">
                        {broken.map((record) => (
                          <li key={`${record.exerciseId}-${record.kind}`} className="flex items-start gap-2 py-2.5 text-[13px] first:pt-0 last:pb-0">
                            <TrophyIcon className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
                            <span className="min-w-0">
                              <span className="font-medium">{record.name}</span>, {markWords(record, unit)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ),
                  }
                : null,
              {
                key: "exercises",
                name: "Exercises",
                count: workout.exercises.length || undefined,
                lines: (
                  <>
                    {workout.exercises.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No exercises in this workout.</p>
                    ) : (
                      <ul className="grid gap-3">
                        {workout.exercises.map((exercise) => {
                          const sets = exercise.sets.filter((set) => set.kind === "working" && set.done)
                          return (
                            <li key={exercise.position} className="grid grid-cols-[minmax(0,1fr)] gap-1">
                              <span className="text-sm font-medium">{exercise.name}</span>
                              {sets.length === 0 ? (
                                <span className="text-[13px] text-muted-foreground">{NONE}</span>
                              ) : (
                                <ul className="flex flex-wrap gap-x-2 gap-y-0.5 text-[13px] text-muted-foreground tabular-nums" aria-label={`Sets of ${exercise.name}`}>
                                  {sets.map((set) => (
                                    <li key={set.id}>
                                      <PastSet
                                        set={set}
                                        exercise={exercise}
                                        unit={unit}
                                        stepKg={page.preferences.stepKg}
                                        canChange={canChange}
                                        onChanged={async () => {
                                          await read()
                                          await router.invalidate()
                                        }}
                                      />
                                    </li>
                                  ))}
                                </ul>
                              )}
                              <LiftCoachNotes {...noting} position={exercise.position} liftName={exercise.name} />
                            </li>
                          )
                        })}
                      </ul>
                    )}
                    {workout.exercises.some((exercise) => exercise.isBodyweight) ? (
                      <p className="text-xs text-muted-foreground">Bodyweight exercises show your bodyweight plus what you added.</p>
                    ) : null}
                  </>
                ),
              },
            ]}
          />
          <WorkoutCoachNotes {...noting} />
        </>
      }
      footer={<RecordFooter kind="fitness-workout" defaults={["open"]} label={`More for ${workout.name}`} actions={actionsOf(workout)} />}
    />
  )
}
