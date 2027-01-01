import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { userGet, userPost } from "@/server/guards"
import { liftNotesFor, loadCoachNotes } from "@/server/fitness/coach-notes"
import { loadRecordTimeline } from "@/server/fitness/progress"
import { screenPreferencesFor } from "@/server/fitness/profile"
import {
  addExerciseToWorkout,
  addSet,
  discardWorkout as discard,
  finishWorkout,
  loadHistory,
  loadWorkout,
  logPastWorkout,
  markDayDone,
  removeExerciseFromWorkout,
  removeSet,
  saveSet,
  saveWorkoutNotes,
  startWorkout,
  swapExercise,
  type FinishSummary,
} from "@/server/fitness/workouts"
import { listExercises } from "@/server/fitness/exercises"
import { loadBaseline } from "@/server/fitness/week"
import { programFor } from "@/server/fitness/access"

export type {
  FinishSummary,
  HistoryRow,
  PersonalRecord,
  SetView,
  WorkoutExercise,
  WorkoutView,
} from "@/server/fitness/workouts"

const id = z.string().min(1).max(36)

/** Workouts logged after the fact: a forgotten one on a past date, or a planned day done as written. */
const logFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.discriminatedUnion("action", [
      z.object({
        action: z.literal("past"),
        programId: id,
        day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        dayId: id.nullable().optional(),
        name: z.string().max(80).optional(),
      }),
      z.object({ action: z.literal("dayDone"), dayId: id }),
    ])
  )
  .handler(async ({ data, context }): Promise<{ id: string; summary: FinishSummary | null }> => {
    if (data.action === "past") return { ...(await logPastWorkout(context.user.id, data.programId, data)), summary: null }
    const summary = await markDayDone(context.user.id, data.dayId)
    return { id: summary.workoutId, summary }
  })

export function logWorkout(data: Parameters<typeof logFn>[0]["data"]) {
  return logFn({ data })
}

const startFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.discriminatedUnion("from", [
      z.object({ from: z.literal("scheduled"), scheduledId: id }),
      z.object({ from: z.literal("day"), dayId: id }),
      z.object({ from: z.literal("empty"), programId: id.optional(), name: z.string().max(80).optional() }),
      z.object({ from: z.literal("repeat"), workoutId: id }),
    ])
  )
  .handler(async ({ data, context }) => startWorkout(context.user.id, data))

export function beginWorkout(data: Parameters<typeof startFn>[0]["data"]) {
  return startFn({ data })
}

/**
 * A workout being logged on its program's dashboard: the workout, the
 * person's units and plates, the lifts it can add (only its program's
 * routine type), and the equipment the program's starting data lists.
 */
const loadFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ workoutId: id }))
  .handler(async ({ data, context }) => {
    const workout = await loadWorkout(context.user.id, data.workoutId)
    const program = workout.programId ? await programFor(context.user.id, workout.programId, undefined, { evenInBin: true }) : null
    return {
      workout,
      /** False for a coach reading a client's workout: only the person logs or changes it. */
      canChange: workout.userId === context.user.id,
      /** A coach reading a client's workout may leave notes on it; the person can't. */
      canNote: workout.userId !== context.user.id,
      coachNotes: await loadCoachNotes(context.user.id, workout.id),
      liftNotes: await liftNotesFor(
        context.user.id,
        workout.userId,
        workout.exercises.map((exercise) => exercise.exerciseId),
        workout.id
      ),
      preferences: await screenPreferencesFor(context.user.id, workout.userId),
      exercises: await listExercises(workout.userId, undefined, program?.routineType),
      equipment: program ? (await loadBaseline(program.id)).equipment : [],
    }
  })

export function loadWorkoutPage(workoutId: string) {
  return loadFn({ data: { workoutId } })
}

const setFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.discriminatedUnion("action", [
      z.object({
        action: z.literal("save"),
        setId: id,
        change: z
          .object({
            weightKg: z.number().min(0).max(1000).nullable(),
            reps: z.number().int().min(0).max(1000).nullable(),
            done: z.boolean(),
            note: z.string().max(500),
          })
          .partial(),
      }),
      z.object({ action: z.literal("add"), workoutId: id, position: z.number().int().min(0).max(200), id: z.string().uuid().optional() }),
      z.object({ action: z.literal("remove"), setId: id }),
    ])
  )
  .handler(async ({ data, context }): Promise<{ id?: string }> => {
    if (data.action === "save") {
      await saveSet(context.user.id, data.setId, data.change)
      return {}
    }
    if (data.action === "add") return addSet(context.user.id, data.workoutId, data)
    await removeSet(context.user.id, data.setId)
    return {}
  })

export function changeSet(data: Parameters<typeof setFn>[0]["data"]) {
  return setFn({ data })
}

const exerciseFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.discriminatedUnion("action", [
      z.object({ action: z.literal("add"), workoutId: id, exerciseId: id }),
      z.object({ action: z.literal("remove"), workoutId: id, position: z.number().int().min(0).max(200) }),
      z.object({
        action: z.literal("swap"),
        workoutId: id,
        position: z.number().int().min(0).max(200),
        exerciseId: id,
        changePlan: z.boolean(),
      }),
    ])
  )
  .handler(async ({ data, context }) => {
    if (data.action === "add") await addExerciseToWorkout(context.user.id, data.workoutId, data.exerciseId)
    else if (data.action === "remove") await removeExerciseFromWorkout(context.user.id, data.workoutId, data.position)
    else await swapExercise(context.user.id, data.workoutId, data)
  })

export function changeWorkoutExercise(data: Parameters<typeof exerciseFn>[0]["data"]) {
  return exerciseFn({ data })
}

const finishFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.object({ workoutId: id, effort: z.number().int().min(1).max(10).nullable(), note: z.string().max(2000) })
  )
  .handler(async ({ data, context }) => finishWorkout(context.user.id, data.workoutId, data))

export function finishTheWorkout(data: Parameters<typeof finishFn>[0]["data"]) {
  return finishFn({ data })
}

const notesFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.object({
      workoutId: id,
      effort: z.number().int().min(1).max(10).nullable().optional(),
      note: z.string().max(2000).optional(),
      name: z.string().max(80).optional(),
    })
  )
  .handler(async ({ data, context }) => saveWorkoutNotes(context.user.id, data.workoutId, data))

export function saveWorkoutDetails(data: Parameters<typeof notesFn>[0]["data"]) {
  return notesFn({ data })
}

const discardFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ workoutId: id }))
  .handler(async ({ data, context }) => discard(context.user.id, data.workoutId))

/** Throws away a started workout with nothing ticked. Any other goes through the Bin. */
export function discardWorkout(workoutId: string) {
  return discardFn({ data: { workoutId } })
}

const historyFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ personId: id.optional() }))
  .handler(async ({ data, context }) => {
    const personId = data.personId ?? context.user.id
    return {
      personId,
      rows: await loadHistory(context.user.id, personId),
      /** Every record broken, each with the workout it was broken in. */
      records: await loadRecordTimeline(context.user.id, personId, undefined, { limit: Infinity }),
      preferences: await screenPreferencesFor(context.user.id, personId),
      exercises: await listExercises(personId),
    }
  })

export function loadWorkoutHistory(personId?: string) {
  return historyFn({ data: { personId } })
}
