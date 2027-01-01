import { and, asc, count, eq, inArray, max } from "drizzle-orm"

import { BODY_PART_LABELS, bodyPartOf } from "@/lib/fitness/exercise-catalog"
import { FITNESS_ERRORS } from "@/lib/fitness/errors"
import { now, uuid } from "@/server/auth/security"
import { db } from "@/server/db"
import { programFor, type FitnessDb, type FitnessProgram } from "@/server/fitness/access"
import { exerciseForRoutine, exercisesById } from "@/server/fitness/exercises"
import { fitnessDayExercises, fitnessProgramIdeas, fitnessWeekDays } from "@/server/fitness/schema"
import {
  addDayExercise,
  copyExercisesOnto,
  countedFor,
  dayExerciseFor,
  dayFor,
  relayCalendar,
  removeDayExercise,
  settleDayOrder,
  updateDayExercise,
  type DayExerciseInput,
} from "@/server/fitness/week"

/**
 * What the Board changes (Tyler, 1 Jan 2027). Each change is all or nothing,
 * and the calendar is laid out once at the end. Every one changes the week's
 * plan, never a workout that was logged or is open.
 */

/** Where a card is dropped: a weekday, before one of its cards or at its end. */
export type BoardPlace = { weekday: number; beforeId?: string | null }

const MAX_IDEAS = 100

type DayExerciseRow = typeof fitnessDayExercises.$inferSelect

/** The weekday's workout, made and named after the body part when it was a rest day. */
async function dayAt(program: FitnessProgram, weekday: number, exerciseId: string, database: FitnessDb): Promise<{ id: string; made: boolean }> {
  const [existing] = await database
    .select({ id: fitnessWeekDays.id })
    .from(fitnessWeekDays)
    .where(and(eq(fitnessWeekDays.programId, program.id), eq(fitnessWeekDays.weekday, weekday)))
    .limit(1)
  if (existing) return { id: existing.id, made: false }
  const exercise = (await exercisesById([exerciseId], database)).get(exerciseId)
  const id = uuid()
  const [made] = await database
    .insert(fitnessWeekDays)
    .values({ id, programId: program.id, name: BODY_PART_LABELS[bodyPartOf(exercise?.muscles ?? [])], weekday })
    .onConflictDoNothing()
    .returning({ id: fitnessWeekDays.id })
  // Another drop made the day a moment before, so this one joins it.
  return made ? { id, made: true } : dayAt(program, weekday, exerciseId, database)
}

/** Puts these rows before a card of the day, or at its end, and settles the day's body part order. */
async function placeInDay(dayId: string, ids: string[], beforeId: string | null | undefined, database: FitnessDb) {
  const rows = await database
    .select({ id: fitnessDayExercises.id })
    .from(fitnessDayExercises)
    .where(eq(fitnessDayExercises.dayId, dayId))
    .orderBy(asc(fitnessDayExercises.position))
  const others = rows.map((row) => row.id).filter((id) => !ids.includes(id))
  const at = beforeId ? others.indexOf(beforeId) : -1
  const order = at < 0 ? [...others, ...ids] : [...others.slice(0, at), ...ids, ...others.slice(at)]
  for (const [position, id] of order.entries()) {
    await database.update(fitnessDayExercises).set({ position }).where(eq(fitnessDayExercises.id, id))
  }
  await settleDayOrder(dayId, database)
}

/** The row with the rest of its superset, in order. Supersets move together. */
async function withSuperset(row: DayExerciseRow, database: FitnessDb) {
  if (!row.groupKey) return [row]
  return database
    .select()
    .from(fitnessDayExercises)
    .where(and(eq(fitnessDayExercises.dayId, row.dayId), eq(fitnessDayExercises.groupKey, row.groupKey)))
    .orderBy(asc(fitnessDayExercises.position))
}

/**
 * Moves one or several exercises to a day or a place in their own day. Each
 * keeps its row, so its streaks and its link to logged sets stay. Dropping on
 * a rest day makes it a workout; `madeDay` says so, for the name to be typed.
 */
export async function moveDayExercises(
  actorId: string,
  dayExerciseIds: string[],
  place: BoardPlace,
  database: FitnessDb = db
): Promise<{ dayId: string; madeDay: boolean }> {
  return database.transaction(async (tx) => {
    const moving: DayExerciseRow[] = []
    let program: FitnessProgram | null = null
    for (const id of dayExerciseIds) {
      if (moving.some((row) => row.id === id)) continue
      const found = await dayExerciseFor(actorId, id, tx)
      if (program && found.program.id !== program.id) throw new Error(FITNESS_ERRORS.planExerciseNotFound)
      program = found.program
      moving.push(...(await withSuperset(found.row, tx)))
    }
    if (!program || moving.length === 0) throw new Error(FITNESS_ERRORS.planExerciseNotFound)
    const target = await dayAt(program, place.weekday, moving[0].exerciseId, tx)
    const ids = moving.map((row) => row.id)
    await tx.update(fitnessDayExercises).set({ dayId: target.id }).where(inArray(fitnessDayExercises.id, ids))
    await placeInDay(target.id, ids, place.beforeId, tx)
    if (target.made) await relayCalendar(program, tx)
    return { dayId: target.id, madeDay: target.made }
  })
}

/** Two weekdays trade workouts, or one moves onto a rest day. Each keeps its id, so its dates keep the right name. */
export async function swapWeekDays(
  actorId: string,
  programId: string,
  weekdays: [number, number],
  database: FitnessDb = db
) {
  const [from, to] = weekdays
  if (from === to) return
  await database.transaction(async (tx) => {
    const program = await programFor(actorId, programId, tx, { forChange: true })
    const days = await tx
      .select()
      .from(fitnessWeekDays)
      .where(and(eq(fitnessWeekDays.programId, programId), inArray(fitnessWeekDays.weekday, [from, to])))
      .for("update")
    if (days.length === 0) throw new Error(FITNESS_ERRORS.weekDayNotFound)
    const put = (id: string, weekday: number) =>
      tx.update(fitnessWeekDays).set({ weekday }).where(eq(fitnessWeekDays.id, id))
    const first = days.find((day) => day.weekday === from)
    const second = days.find((day) => day.weekday === to)
    // A weekday holds one workout, so the first waits at -1 while the second moves.
    if (first) await put(first.id, -1)
    if (second) await put(second.id, from)
    if (first) await put(first.id, to)
    await relayCalendar(program, tx)
  })
}

/** Copies a day's workout onto several weekdays at once, replacing what each one held. */
export async function copyDayToDays(actorId: string, dayId: string, weekdays: number[], database: FitnessDb = db) {
  await database.transaction(async (tx) => {
    const { day, program } = await dayFor(actorId, dayId, tx)
    for (const weekday of new Set(weekdays)) {
      if (weekday === day.weekday) continue
      const [existing] = await tx
        .select({ id: fitnessWeekDays.id })
        .from(fitnessWeekDays)
        .where(and(eq(fitnessWeekDays.programId, program.id), eq(fitnessWeekDays.weekday, weekday)))
        .limit(1)
      const target = existing?.id ?? uuid()
      if (existing) await tx.update(fitnessWeekDays).set({ name: day.name, note: day.note }).where(eq(fitnessWeekDays.id, target))
      else await tx.insert(fitnessWeekDays).values({ id: target, programId: program.id, name: day.name, note: day.note, weekday })
      await copyExercisesOnto(day.id, target, tx)
    }
    await relayCalendar(program, tx)
  })
}

/** Copies one exercise onto several weekdays. A day that already has it is left as it is and counted in `kept`. */
export async function copyExerciseToDays(
  actorId: string,
  dayExerciseId: string,
  weekdays: number[],
  database: FitnessDb = db
): Promise<{ done: number[]; kept: number[] }> {
  return database.transaction(async (tx) => {
    const { row, program } = await dayExerciseFor(actorId, dayExerciseId, tx)
    const done: number[] = []
    const kept: number[] = []
    let madeDay = false
    for (const weekday of new Set(weekdays)) {
      const target = await dayAt(program, weekday, row.exerciseId, tx)
      madeDay ||= target.made
      const rows = await tx
        .select({ id: fitnessDayExercises.id, exerciseId: fitnessDayExercises.exerciseId })
        .from(fitnessDayExercises)
        .where(eq(fitnessDayExercises.dayId, target.id))
      if (rows.some((entry) => entry.exerciseId === row.exerciseId)) {
        kept.push(weekday)
        continue
      }
      const id = uuid()
      await tx
        .insert(fitnessDayExercises)
        .values({ ...row, id, dayId: target.id, position: rows.length, groupKey: null, missStreak: 0, goodStreak: 0 })
      await placeInDay(target.id, [id], null, tx)
      done.push(weekday)
    }
    if (madeDay) await relayCalendar(program, tx)
    return { done, kept }
  })
}

/**
 * Sets the same sets, reps or rest on several exercises. A hold is counted in
 * seconds, so a change of reps leaves it alone; `held` says how many.
 */
export async function changeDayExercises(
  actorId: string,
  dayExerciseIds: string[],
  change: Partial<Pick<DayExerciseInput, "sets" | "reps" | "restSeconds">>,
  database: FitnessDb = db
): Promise<{ held: number }> {
  return database.transaction(async (tx) => {
    let held = 0
    for (const id of new Set(dayExerciseIds)) {
      const { row } = await dayExerciseFor(actorId, id, tx)
      const timed = (await exercisesById([row.exerciseId], tx)).get(row.exerciseId)?.isTimed ?? false
      const { reps, ...rest } = change
      if (timed && reps !== undefined) held += 1
      const mine = timed || reps === undefined ? rest : { ...rest, ...repsFor(row, reps) }
      if (Object.keys(mine).length > 0) await updateDayExercise(actorId, id, mine, tx)
    }
    return { held }
  })
}

/** New reps for a row. A Calisthenics range opens up to hold them, or the target would be pulled back inside it. */
function repsFor(row: DayExerciseRow, reps: number) {
  if (row.repsMin === null || row.repsMax === null) return { reps }
  return { reps, repsMin: Math.min(row.repsMin, reps), repsMax: Math.max(row.repsMax, reps) }
}

/** Adds several exercises to a weekday at once, making the day when it was a rest day. */
export async function addDayExercises(
  actorId: string,
  programId: string,
  weekday: number,
  items: ({ exerciseId: string } & DayExerciseInput)[],
  database: FitnessDb = db
): Promise<{ dayId: string; ids: string[]; madeDay: boolean }> {
  return database.transaction(async (tx) => {
    const program = await programFor(actorId, programId, tx, { forChange: true })
    if (items.length === 0) throw new Error(FITNESS_ERRORS.exerciseNotFound)
    const target = await dayAt(program, weekday, items[0].exerciseId, tx)
    const ids: string[] = []
    for (const { exerciseId, ...input } of items) {
      ids.push((await addDayExercise(actorId, target.id, exerciseId, input, tx)).id)
    }
    if (target.made) await relayCalendar(program, tx)
    return { dayId: target.id, ids, madeDay: target.made }
  })
}

/** Takes several exercises off their days. What was logged with them stays. */
export async function removeDayExercises(actorId: string, dayExerciseIds: string[], database: FitnessDb = db) {
  await database.transaction(async (tx) => {
    for (const id of new Set(dayExerciseIds)) await removeDayExercise(actorId, id, tx)
  })
}

/** A line or two under a day's name. */
export async function saveDayNote(actorId: string, dayId: string, note: string, database: FitnessDb = db) {
  await dayFor(actorId, dayId, database)
  await database.update(fitnessWeekDays).set({ note: note.trim().slice(0, 300) }).where(eq(fitnessWeekDays.id, dayId))
}

/** An exercise to try that isn't on a day, with the numbers it goes to a day with. */
export type Idea = {
  id: string
  exerciseId: string
  sets: number
  reps: number
  repsMin: number | null
  repsMax: number | null
  weightKg: number
  restSeconds: number
}

/** The program's ideas, in the order they were put in. */
export async function listIdeas(programId: string, database: FitnessDb = db): Promise<Idea[]> {
  return database
    .select({
      id: fitnessProgramIdeas.id,
      exerciseId: fitnessProgramIdeas.exerciseId,
      sets: fitnessProgramIdeas.sets,
      reps: fitnessProgramIdeas.reps,
      repsMin: fitnessProgramIdeas.repsMin,
      repsMax: fitnessProgramIdeas.repsMax,
      weightKg: fitnessProgramIdeas.weightKg,
      restSeconds: fitnessProgramIdeas.restSeconds,
    })
    .from(fitnessProgramIdeas)
    .where(eq(fitnessProgramIdeas.programId, programId))
    .orderBy(asc(fitnessProgramIdeas.position), asc(fitnessProgramIdeas.createdAt))
}

/** The idea, held until the change is in, so a second change starts from the first one's numbers. */
async function ideaFor(actorId: string, ideaId: string, database: FitnessDb) {
  const [row] = await database.select().from(fitnessProgramIdeas).where(eq(fitnessProgramIdeas.id, ideaId)).for("update")
  if (!row) throw new Error(FITNESS_ERRORS.ideaNotFound)
  return { row, program: await programFor(actorId, row.programId, database, { forChange: true }) }
}

/** Puts ideas before one of the list, or at its end. */
async function placeIdeas(programId: string, ids: string[], beforeId: string | null | undefined, database: FitnessDb) {
  const others = (await listIdeas(programId, database)).map((idea) => idea.id).filter((id) => !ids.includes(id))
  const at = beforeId ? others.indexOf(beforeId) : -1
  const order = at < 0 ? [...others, ...ids] : [...others.slice(0, at), ...ids, ...others.slice(at)]
  for (const [position, id] of order.entries()) {
    await database.update(fitnessProgramIdeas).set({ position }).where(eq(fitnessProgramIdeas.id, id))
  }
}

async function insertIdeas(
  programId: string,
  items: Omit<Idea, "id">[],
  beforeId: string | null | undefined,
  database: FitnessDb
) {
  const [held] = await database
    .select({ total: count(), last: max(fitnessProgramIdeas.position) })
    .from(fitnessProgramIdeas)
    .where(eq(fitnessProgramIdeas.programId, programId))
  if (held.total + items.length > MAX_IDEAS) throw new Error(FITNESS_ERRORS.tooManyIdeas)
  const at = now()
  const rows = items.map((item, index) => ({
    ...item,
    id: uuid(),
    programId,
    position: (held.last ?? -1) + 1 + index,
    createdAt: at,
  }))
  await database.insert(fitnessProgramIdeas).values(rows)
  const ids = rows.map((row) => row.id)
  if (beforeId) await placeIdeas(programId, ids, beforeId, database)
  return ids
}

/** Adds exercises to Ideas straight from the picker. */
export async function addIdeas(
  actorId: string,
  programId: string,
  items: ({ exerciseId: string } & DayExerciseInput)[],
  database: FitnessDb = db
): Promise<{ ids: string[] }> {
  return database.transaction(async (tx) => {
    const program = await programFor(actorId, programId, tx, { forChange: true })
    for (const item of items) await exerciseForRoutine(program.userId, item.exerciseId, program.routineType, tx)
    const ideas = items.map((item) => ({ exerciseId: item.exerciseId, ...countedFor(program.routineType, item) }))
    return { ids: ideas.length ? await insertIdeas(programId, ideas, null, tx) : [] }
  })
}

/** Changes an idea's numbers, by the same rules as an exercise on a day. */
export async function updateIdea(
  actorId: string,
  ideaId: string,
  change: Partial<DayExerciseInput>,
  database: FitnessDb = db
) {
  await database.transaction(async (tx) => {
    const { row, program } = await ideaFor(actorId, ideaId, tx)
    await tx
      .update(fitnessProgramIdeas)
      .set(countedFor(program.routineType, { ...row, ...change }))
      .where(eq(fitnessProgramIdeas.id, ideaId))
  })
}

export async function removeIdeas(actorId: string, ideaIds: string[], database: FitnessDb = db) {
  await database.transaction(async (tx) => {
    for (const id of new Set(ideaIds)) {
      await ideaFor(actorId, id, tx)
      await tx.delete(fitnessProgramIdeas).where(eq(fitnessProgramIdeas.id, id))
    }
  })
}

/** Moves exercises off their days and into Ideas with their numbers. A superset goes together and comes apart there. */
export async function moveToIdeas(
  actorId: string,
  dayExerciseIds: string[],
  beforeId: string | null | undefined,
  database: FitnessDb = db
): Promise<{ ids: string[] }> {
  return database.transaction(async (tx) => {
    const ids: string[] = []
    const gone = new Set<string>()
    for (const id of dayExerciseIds) {
      if (gone.has(id)) continue
      const { row, program } = await dayExerciseFor(actorId, id, tx)
      const rows = await withSuperset(row, tx)
      const ideas = rows.map(({ exerciseId, sets, reps, repsMin, repsMax, weightKg, restSeconds }) => ({
        exerciseId, sets, reps, repsMin, repsMax, weightKg, restSeconds,
      }))
      ids.push(...(await insertIdeas(program.id, ideas, beforeId, tx)))
      for (const entry of rows) gone.add(entry.id)
      await tx.delete(fitnessDayExercises).where(inArray(fitnessDayExercises.id, rows.map((entry) => entry.id)))
    }
    return { ids }
  })
}

/** Moves ideas onto a day, or to another place in the list. */
export async function moveIdeas(
  actorId: string,
  ideaIds: string[],
  place: BoardPlace | { ideas: true; beforeId?: string | null },
  database: FitnessDb = db
): Promise<{ dayId: string | null; ids: string[]; madeDay: boolean }> {
  return database.transaction(async (tx) => {
    const found = []
    for (const id of new Set(ideaIds)) found.push(await ideaFor(actorId, id, tx))
    const program = found[0]?.program
    if (!program || found.some((entry) => entry.program.id !== program.id)) throw new Error(FITNESS_ERRORS.ideaNotFound)
    if ("ideas" in place) {
      await placeIdeas(program.id, found.map((entry) => entry.row.id), place.beforeId, tx)
      return { dayId: null, ids: found.map((entry) => entry.row.id), madeDay: false }
    }
    const target = await dayAt(program, place.weekday, found[0].row.exerciseId, tx)
    const ids: string[] = []
    for (const { row } of found) {
      ids.push((await addDayExercise(actorId, target.id, row.exerciseId, row, tx)).id)
      await tx.delete(fitnessProgramIdeas).where(eq(fitnessProgramIdeas.id, row.id))
    }
    await placeInDay(target.id, ids, place.beforeId, tx)
    if (target.made) await relayCalendar(program, tx)
    return { dayId: target.id, ids, madeDay: target.made }
  })
}
