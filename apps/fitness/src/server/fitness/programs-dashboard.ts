import { and, desc, eq } from "drizzle-orm"

import { addDays, weekStart } from "@/lib/fitness/dates"
import { FITNESS_ERRORS } from "@/lib/fitness/errors"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { canReachPerson, type FitnessDb } from "@/server/fitness/access"
import { loadCalendar, todayFor, type CalendarDay } from "@/server/fitness/calendar"
import { exerciseFor, exercisesById } from "@/server/fitness/exercises"
import { keptProgram } from "@/server/fitness/kept"
import { createProgram } from "@/server/fitness/programs"
import { loadRecords, loadRecordTimeline, loadWeeklyGoal, loadWeighIns } from "@/server/fitness/progress"
import {
  fitnessDayExercises,
  fitnessPrograms,
  fitnessSampleGiven,
  fitnessWeekDays,
} from "@/server/fitness/schema"
import { applyTemplate, loadBaseline } from "@/server/fitness/week"
import { loadHistory } from "@/server/fitness/workouts"

/** What the Programs dashboard reads beside its lists: Overview, the sample, and a new program's first answers. */

/** The person's active program, or null: the one today, the week and the reminders follow. */
async function activeProgram(userId: string, database: FitnessDb) {
  const [program] = await database
    .select({ id: fitnessPrograms.id, name: fitnessPrograms.name })
    .from(fitnessPrograms)
    .where(and(eq(fitnessPrograms.userId, userId), eq(fitnessPrograms.isActive, true), keptProgram))
    .limit(1)
  return program ?? null
}

/**
 * Overview's figures, each person's own (Tyler, 1 Jan 2027, picks 31 and 95).
 * Today and this week come from the active program. The streak, the records
 * and the last four weeks count every program, as their lists do.
 */
export async function loadProgramsOverview(userId: string, database: FitnessDb = db) {
  const today = await todayFor(userId, database)
  const monday = weekStart(today)
  const program = await activeProgram(userId, database)
  const [calendar, goal, records, weighIns, history] = await Promise.all([
    program ? loadCalendar(userId, program.id, { from: monday, to: addDays(monday, 6) }, database) : null,
    loadWeeklyGoal(userId, database),
    loadRecordTimeline(userId, userId, database, { limit: 8 }),
    loadWeighIns(userId, userId, database),
    loadHistory(userId, userId, database),
  ])
  const since = addDays(today, -27)
  const recent = history.filter((row) => row.finished && row.day >= since)
  return {
    today,
    program,
    week: calendar?.days ?? ([] as CalendarDay[]),
    goal,
    records,
    bodyweight: weighIns.at(-1) ?? null,
    fourWeeks: {
      since,
      workouts: recent.length,
      sets: recent.reduce((sum, row) => sum + row.setsDone, 0),
      minutes: recent.reduce((sum, row) => sum + (row.minutes ?? 0), 0),
      totalKg: recent.reduce((sum, row) => sum + row.totalKg, 0),
    },
  }
}

/**
 * What a new program's window starts from: the answers on that person's last
 * program (pick 35). A coach gets the client's, never their own. Bodyweight
 * and the tape measurements change, so they are asked again.
 */
export async function loadNewProgramStart(actorId: string, personId: string, database: FitnessDb = db) {
  if (!(await canReachPerson(actorId, personId, database))) throw new Error(FITNESS_ERRORS.notYourClient)
  const [last] = await database
    .select({ id: fitnessPrograms.id })
    .from(fitnessPrograms)
    .where(and(eq(fitnessPrograms.userId, personId), eq(fitnessPrograms.sample, false), keptProgram))
    .orderBy(desc(fitnessPrograms.createdAt))
    .limit(1)
  if (!last) return null
  const { heightCm, goal, experience, equipment, lifts } = await loadBaseline(last.id, database)
  const names = await exercisesById(lifts.map((lift) => lift.exerciseId), database)
  return {
    heightCm,
    goal,
    experience,
    equipment,
    lifts: lifts.flatMap(({ exerciseId, weightKg, reps }) => {
      const exercise = names.get(exerciseId)
      return exercise ? [{ exerciseId, weightKg, reps, name: exercise.name, routineType: exercise.routineType }] : []
    }),
  }
}

/**
 * A program to look around in, for an account with none (pick 38). It is never
 * the active one, so nothing reminds about it, and the calendar feed leaves it out.
 */
export async function createSampleProgram(userId: string, database: CustomShellDb = db): Promise<{ id: string }> {
  return database.transaction(async (tx) => {
    const [own] = await tx
      .select({ id: fitnessPrograms.id })
      .from(fitnessPrograms)
      .where(and(eq(fitnessPrograms.userId, userId), keptProgram))
      .limit(1)
    if (own) throw new Error(FITNESS_ERRORS.sampleNotNeeded)
    // Two clicks at once make one sample: the second waits here, then finds the first.
    await tx
      .insert(fitnessSampleGiven)
      .values({ userId, givenAt: now() })
      .onConflictDoUpdate({ target: fitnessSampleGiven.userId, set: { givenAt: now() } })
    const [made] = await tx
      .select({ id: fitnessPrograms.id })
      .from(fitnessPrograms)
      .where(and(eq(fitnessPrograms.userId, userId), eq(fitnessPrograms.sample, true), keptProgram))
      .limit(1)
    if (made) return made
    const { id } = await createProgram(userId, userId, { name: "Sample program", routineType: "strength" }, tx)
    await tx.update(fitnessPrograms).set({ sample: true, isActive: false }).where(eq(fitnessPrograms.id, id))
    await applyTemplate(userId, id, "push-pull-legs", tx)
    return { id }
  })
}

/** An exercise's best set ever, and the weekdays of the active program it is on (pick 52). */
export async function loadExerciseUse(userId: string, exerciseId: string, database: FitnessDb = db) {
  await exerciseFor(userId, exerciseId, database)
  const program = await activeProgram(userId, database)
  const [records, days] = await Promise.all([
    loadRecords(userId, userId, database),
    program
      ? database
          .selectDistinct({ weekday: fitnessWeekDays.weekday, name: fitnessWeekDays.name })
          .from(fitnessDayExercises)
          .innerJoin(fitnessWeekDays, eq(fitnessWeekDays.id, fitnessDayExercises.dayId))
          .where(and(eq(fitnessWeekDays.programId, program.id), eq(fitnessDayExercises.exerciseId, exerciseId)))
      : [],
  ])
  return { program, best: records.find((record) => record.exerciseId === exerciseId) ?? null, days }
}
