import { and, desc, eq, isNotNull, isNull, lt, or, type SQL } from "drizzle-orm"

import { BIN_DAYS, type BinKind } from "@/lib/fitness/bin"
import type { Day } from "@/lib/fitness/dates"
import { FITNESS_ERRORS } from "@/lib/fitness/errors"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { canReachPerson, programFor, type FitnessDb } from "@/server/fitness/access"
import { insertDate } from "@/server/fitness/calendar"
import { keptPhotoDay, keptProgram, keptWorkout } from "@/server/fitness/kept"
import { canSeePhotos, photoBucket, photoDayFiles, type PhotoStorage } from "@/server/fitness/photos"
import { binNotes, listBinnedNotes, purgeNotes, purgeNotesBinnedBefore, restoreNotes } from "@/server/fitness/program-notes"
import {
  fitnessPhotoSessions,
  fitnessPrograms,
  fitnessScheduledWorkouts,
  fitnessWorkouts,
} from "@/server/fitness/schema"
import { freeDate } from "@/server/fitness/workouts"

/**
 * The Bin (Tyler, 1 Jan 2027, pick 22). A deleted program, workout, photo day
 * or note waits 30 days, can be put back until then, and goes for good after.
 *
 * - **A program** stops being active, and its reminders, calendar feed and
 *   shared page stop with it. Its workouts stay in History and records. Put
 *   back never makes it active again.
 * - **A workout** leaves History, records and charts, and its date goes back to
 *   planned. Put back links it to the date again when nothing else is there.
 * - **A photo day** keeps its photos in storage until it goes for good.
 * - A coach may bin and put back a client's program, and nothing else. Only the
 *   person it belongs to deletes it for good, their notes on it included.
 *
 * Every other reader leaves these out through `kept.ts`.
 */

type Many = { done: string[]; kept: string[] }

/** Runs one change on each, so one that is refused is kept and counted and the rest still go through. */
async function each(ids: string[], work: (id: string) => Promise<unknown>): Promise<Many> {
  const result: Many = { done: [], kept: [] }
  for (const id of new Set(ids)) {
    try {
      await work(id)
      result.done.push(id)
    } catch (error) {
      if (!isRefusal(error)) throw error
      result.kept.push(id)
    }
  }
  return result
}

/** One of the sentences this app refuses with, rather than something breaking. */
function isRefusal(error: unknown) {
  return error instanceof Error && (Object.values(FITNESS_ERRORS) as string[]).includes(error.message)
}

export async function moveToBin(actorId: string, kind: BinKind, ids: string[], database: CustomShellDb = db): Promise<Many> {
  if (kind === "note") return each(ids, (id) => binNotes(actorId, [id], database))
  return each(ids, (id) =>
    kind === "program"
      ? binProgram(actorId, id, database)
      : kind === "workout"
        ? binWorkout(actorId, id, database)
        : binPhotoDay(actorId, id, database)
  )
}

export async function putBack(actorId: string, kind: BinKind, ids: string[], database: CustomShellDb = db): Promise<Many> {
  if (kind === "note") return each(ids, (id) => restoreNotes(actorId, [id], database))
  return each(ids, (id) =>
    kind === "program"
      ? restoreProgram(actorId, id, database)
      : kind === "workout"
        ? restoreWorkout(actorId, id, database)
        : restorePhotoDay(actorId, id, database)
  )
}

export async function deleteForGood(
  actorId: string,
  kind: BinKind,
  ids: string[],
  database: CustomShellDb = db,
  storage: PhotoStorage = photoBucket
): Promise<Many> {
  if (kind === "note") return each(ids, (id) => purgeNotes(actorId, [id], database))
  return each(ids, async (id) => {
    if (kind === "program") {
      const program = await binnedProgram(actorId, id, database)
      if (program.userId !== actorId) throw new Error(FITNESS_ERRORS.notYoursForGood)
      await database.delete(fitnessPrograms).where(and(eq(fitnessPrograms.id, id), isNotNull(fitnessPrograms.deletedAt)))
    } else if (kind === "workout") {
      await ownBinnedWorkout(actorId, id, database)
      await database.delete(fitnessWorkouts).where(and(eq(fitnessWorkouts.id, id), isNotNull(fitnessWorkouts.deletedAt)))
    } else {
      const mine = and(eq(fitnessPhotoSessions.userId, actorId), isNotNull(fitnessPhotoSessions.deletedAt))
      if (!(await purgePhotoDay(id, mine, database, storage))) throw new Error(FITNESS_ERRORS.notInBin)
    }
  })
}

async function binProgram(actorId: string, programId: string, database: FitnessDb) {
  await programFor(actorId, programId, database)
  await database
    .update(fitnessPrograms)
    .set({ deletedAt: now(), isActive: false })
    .where(and(eq(fitnessPrograms.id, programId), keptProgram))
}

async function binnedProgram(actorId: string, programId: string, database: FitnessDb) {
  const program = await programFor(actorId, programId, database, { evenInBin: true })
  if (!program.deletedAt) throw new Error(FITNESS_ERRORS.notInBin)
  return program
}

async function restoreProgram(actorId: string, programId: string, database: FitnessDb) {
  await binnedProgram(actorId, programId, database)
  await database.update(fitnessPrograms).set({ deletedAt: null }).where(eq(fitnessPrograms.id, programId))
}

async function binWorkout(actorId: string, workoutId: string, database: CustomShellDb) {
  await database.transaction(async (tx) => {
    const [workout] = await tx
      .select()
      .from(fitnessWorkouts)
      .where(and(eq(fitnessWorkouts.id, workoutId), keptWorkout))
      .limit(1)
    if (!workout || !(await canReachPerson(actorId, workout.userId, tx))) throw new Error(FITNESS_ERRORS.workoutNotFound)
    if (workout.userId !== actorId) throw new Error(FITNESS_ERRORS.notYourWorkout)
    const [date] = await tx
      .select({ day: fitnessScheduledWorkouts.day })
      .from(fitnessScheduledWorkouts)
      .where(eq(fitnessScheduledWorkouts.workoutId, workoutId))
      .limit(1)
    await freeDate([workoutId], tx)
    await tx
      .update(fitnessWorkouts)
      // Off its date, so finishing another workout there never meets this one.
      .set({ deletedAt: now(), hadDay: date?.day ?? null, scheduledId: null })
      .where(eq(fitnessWorkouts.id, workoutId))
  })
}

async function ownBinnedWorkout(actorId: string, workoutId: string, database: FitnessDb) {
  const [workout] = await database
    .select()
    .from(fitnessWorkouts)
    .where(and(eq(fitnessWorkouts.id, workoutId), eq(fitnessWorkouts.userId, actorId), isNotNull(fitnessWorkouts.deletedAt)))
    .limit(1)
  if (!workout) throw new Error(FITNESS_ERRORS.notInBin)
  return workout
}

async function restoreWorkout(actorId: string, workoutId: string, database: CustomShellDb) {
  await database.transaction(async (tx) => {
    const workout = await ownBinnedWorkout(actorId, workoutId, tx)
    const scheduledId = workout.hadDay && workout.programId ? await dateFor(workout, workout.programId, workout.hadDay, tx) : null
    if (scheduledId) {
      await tx
        .update(fitnessScheduledWorkouts)
        .set({ workoutId, status: workout.finishedAt ? "done" : "planned", skippedAt: null })
        .where(eq(fitnessScheduledWorkouts.id, scheduledId))
    }
    await tx
      .update(fitnessWorkouts)
      .set({ deletedAt: null, hadDay: null, scheduledId })
      .where(eq(fitnessWorkouts.id, workoutId))
  })
}

/**
 * The calendar date a workout goes back on: the one still planned for it, a
 * new one when the date is empty now, or none when something else is there.
 */
async function dateFor(workout: typeof fitnessWorkouts.$inferSelect, programId: string, day: Day, database: FitnessDb) {
  const [date] = await database
    .select()
    .from(fitnessScheduledWorkouts)
    .where(and(eq(fitnessScheduledWorkouts.programId, programId), eq(fitnessScheduledWorkouts.day, day)))
    .limit(1)
  if (date) return date.workoutId || date.status === "done" || date.dayId !== workout.dayId ? null : date.id
  const made = { programId, day, dayId: workout.dayId, name: workout.name, logged: true }
  return (await insertDate(made, database)).id
}

async function binPhotoDay(actorId: string, sessionId: string, database: FitnessDb) {
  const gone = await database
    .update(fitnessPhotoSessions)
    .set({ deletedAt: now() })
    .where(and(eq(fitnessPhotoSessions.id, sessionId), eq(fitnessPhotoSessions.userId, actorId), keptPhotoDay))
    .returning({ id: fitnessPhotoSessions.id })
  if (gone.length === 0) throw new Error(FITNESS_ERRORS.photoNotFound)
}

async function restorePhotoDay(actorId: string, sessionId: string, database: FitnessDb) {
  const back = await database
    .update(fitnessPhotoSessions)
    .set({ deletedAt: null })
    .where(
      and(
        eq(fitnessPhotoSessions.id, sessionId),
        eq(fitnessPhotoSessions.userId, actorId),
        isNotNull(fitnessPhotoSessions.deletedAt)
      )
    )
    .returning({ id: fitnessPhotoSessions.id })
  if (back.length === 0) throw new Error(FITNESS_ERRORS.notInBin)
}

/**
 * Deletes one binned photo day while `still` is true of it, and says whether it
 * did. The row is held first, so one being put back at that moment is left
 * alone. The files go before it: a photo day whose files can't be removed
 * stays, so none is left in storage with nothing naming it.
 */
async function purgePhotoDay(sessionId: string, still: SQL | undefined, database: CustomShellDb, storage: PhotoStorage) {
  return database.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(fitnessPhotoSessions)
      .where(and(eq(fitnessPhotoSessions.id, sessionId), still))
      .for("update")
    if (!row) return false
    for (const file of photoDayFiles(row)) await storage.remove(file)
    await tx.delete(fitnessPhotoSessions).where(eq(fitnessPhotoSessions.id, row.id))
    return true
  })
}

export type BinRow = { kind: BinKind; id: string; name: string; day: Day | null; deletedAt: string }

/** A person's binned programs, newest first. A coach sees a client's. */
export async function listProgramBin(actorId: string, personId: string, database: FitnessDb = db): Promise<BinRow[]> {
  if (!(await canReachPerson(actorId, personId, database))) throw new Error(FITNESS_ERRORS.notYourClient)
  const rows = await database
    .select({ id: fitnessPrograms.id, name: fitnessPrograms.name, deletedAt: fitnessPrograms.deletedAt })
    .from(fitnessPrograms)
    .where(and(eq(fitnessPrograms.userId, personId), isNotNull(fitnessPrograms.deletedAt)))
    .orderBy(desc(fitnessPrograms.deletedAt))
  return rows.map((row) => ({ kind: "program", id: row.id, name: row.name, day: null, deletedAt: row.deletedAt!.toISOString() }))
}

/**
 * What one program's Bin shows: its workouts, the person's photo days, and
 * their notes on it. A coach never sees the notes, and sees photo days only
 * when the client lets them see photos.
 */
export async function listBin(actorId: string, programId: string, database: FitnessDb = db): Promise<BinRow[]> {
  const program = await programFor(actorId, programId, database)
  const [workouts, photoDays, notes] = await Promise.all([
    database
      .select({ id: fitnessWorkouts.id, name: fitnessWorkouts.name, day: fitnessWorkouts.day, deletedAt: fitnessWorkouts.deletedAt })
      .from(fitnessWorkouts)
      .where(
        and(
          eq(fitnessWorkouts.userId, program.userId),
          // One whose program went for good has no Bin of its own, so it shows in every one.
          or(eq(fitnessWorkouts.programId, programId), isNull(fitnessWorkouts.programId)),
          isNotNull(fitnessWorkouts.deletedAt)
        )
      ),
    (await canSeePhotos(actorId, program.userId, database))
      ? database
          .select({ id: fitnessPhotoSessions.id, day: fitnessPhotoSessions.day, deletedAt: fitnessPhotoSessions.deletedAt })
          .from(fitnessPhotoSessions)
          .where(and(eq(fitnessPhotoSessions.userId, program.userId), isNotNull(fitnessPhotoSessions.deletedAt)))
      : [],
    program.userId === actorId ? listBinnedNotes(actorId, programId, database) : [],
  ])
  const rows: BinRow[] = [
    ...workouts.map((row) => ({ ...row, kind: "workout" as const, deletedAt: row.deletedAt!.toISOString() })),
    ...photoDays.map((row) => ({ ...row, kind: "photoDay" as const, name: "Photo day", deletedAt: row.deletedAt!.toISOString() })),
    ...notes.map((row) => ({ ...row, kind: "note" as const, day: null })),
  ]
  return rows.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt))
}

/** Everything that has waited its 30 days goes for good, photo files included. */
export async function emptyOldBins(database: CustomShellDb = db, at: Date = now(), storage: PhotoStorage = photoBucket) {
  const cutoff = new Date(at.getTime() - BIN_DAYS * 24 * 60 * 60 * 1000)
  await database.delete(fitnessPrograms).where(lt(fitnessPrograms.deletedAt, cutoff))
  await database.delete(fitnessWorkouts).where(lt(fitnessWorkouts.deletedAt, cutoff))
  await purgeNotesBinnedBefore(cutoff, database)
  const old = lt(fitnessPhotoSessions.deletedAt, cutoff)
  const photoDays = await database.select({ id: fitnessPhotoSessions.id }).from(fitnessPhotoSessions).where(old)
  for (const { id } of photoDays) {
    try {
      await purgePhotoDay(id, old, database, storage)
    } catch (error) {
      console.error("A binned photo day's files could not be removed, so it stays until the next try", error)
    }
  }
}

const HOUR_MS = 60 * 60 * 1000
let nextEmptying = 0

/** `emptyOldBins` for the background loop, which ticks every 15 seconds: once an hour is enough. */
export async function emptyOldBinsHourly(at: Date = now()) {
  if (at.getTime() < nextEmptying) return
  nextEmptying = at.getTime() + HOUR_MS
  await emptyOldBins()
}
