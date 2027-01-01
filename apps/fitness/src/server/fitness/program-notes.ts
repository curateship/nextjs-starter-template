import { and, count, desc, eq, inArray, isNotNull, lt, sql } from "drizzle-orm"

import { FITNESS_ERRORS } from "@/lib/fitness/errors"
import { programNoteTitle } from "@/lib/fitness/program-notes"
import { PAGE_MAX_LENGTH, storedPageBody } from "@/lib/notes/page-body"
import { now, uuid } from "@/server/auth/security"
import { db } from "@/server/db"
import { programFor, type FitnessDb } from "@/server/fitness/access"
import { keptNote, keptProgram } from "@/server/fitness/kept"
import { fitnessProgramNotes, fitnessPrograms } from "@/server/fitness/schema"

/**
 * A person's own notes on a program (Tyler, 1 Jan 2027, pick 81), as a trip's
 * notes in Travel: as many as they like up to 200, each the shell editor's
 * document, pinned ones first. Only the person whose program it is reads or
 * writes them. A coach gets the same answer as for a note that isn't there.
 */

const MAX_NOTES = 200

export type ProgramNote = { id: string; body: string; pinned: boolean; updatedAt: string }

async function ownProgram(userId: string, programId: string, database: FitnessDb) {
  const program = await programFor(userId, programId, database)
  if (program.userId !== userId) throw new Error(FITNESS_ERRORS.programNotFound)
}

/** The note, when it's on one of the person's own programs: out of the Bin, or in it. */
async function ownNote(userId: string, noteId: string, database: FitnessDb, { inBin = false }: { inBin?: boolean } = {}) {
  const [row] = await database
    .select({ note: fitnessProgramNotes })
    .from(fitnessProgramNotes)
    .innerJoin(fitnessPrograms, eq(fitnessPrograms.id, fitnessProgramNotes.programId))
    .where(
      and(
        eq(fitnessProgramNotes.id, noteId),
        eq(fitnessPrograms.userId, userId),
        keptProgram,
        inBin ? isNotNull(fitnessProgramNotes.deletedAt) : keptNote
      )
    )
    .limit(1)
  if (!row) throw new Error(inBin ? FITNESS_ERRORS.notInBin : FITNESS_ERRORS.noteNotFound)
  return row.note
}

/** Pinned notes lead, then the rest, each group newest change first. Nothing for a coach. */
export async function listProgramNotes(actorId: string, programId: string, database: FitnessDb = db): Promise<ProgramNote[]> {
  const program = await programFor(actorId, programId, database)
  if (program.userId !== actorId) return []
  const rows = await database
    .select()
    .from(fitnessProgramNotes)
    .where(and(eq(fitnessProgramNotes.programId, programId), keptNote))
    .orderBy(sql`${fitnessProgramNotes.pinnedAt} is null`, desc(fitnessProgramNotes.updatedAt))
  return rows.map((row) => ({
    id: row.id,
    body: row.body,
    pinned: row.pinnedAt !== null,
    updatedAt: row.updatedAt.toISOString(),
  }))
}

async function requireRoom(programId: string, database: FitnessDb) {
  const [held] = await database
    .select({ total: count() })
    .from(fitnessProgramNotes)
    .where(and(eq(fitnessProgramNotes.programId, programId), keptNote))
  if (held.total >= MAX_NOTES) throw new Error(FITNESS_ERRORS.tooManyNotes)
}

export async function createProgramNote(userId: string, programId: string, database: FitnessDb = db) {
  await ownProgram(userId, programId, database)
  await requireRoom(programId, database)
  const at = now()
  const id = uuid()
  await database.insert(fitnessProgramNotes).values({ id, programId, body: "", createdAt: at, updatedAt: at })
  return { id }
}

export async function saveProgramNote(userId: string, noteId: string, body: string, database: FitnessDb = db) {
  await ownNote(userId, noteId, database)
  await database
    .update(fitnessProgramNotes)
    .set({ body: storedPageBody(body.slice(0, PAGE_MAX_LENGTH)), updatedAt: now() })
    .where(eq(fitnessProgramNotes.id, noteId))
}

/** Pins a note to the top, or takes the pin off. Its last change stays as it was. */
export async function pinProgramNote(userId: string, noteId: string, pinned: boolean, database: FitnessDb = db) {
  await ownNote(userId, noteId, database)
  await database
    .update(fitnessProgramNotes)
    .set({ pinnedAt: pinned ? now() : null })
    .where(eq(fitnessProgramNotes.id, noteId))
}

export async function binNotes(userId: string, noteIds: string[], database: FitnessDb = db) {
  for (const id of noteIds) await ownNote(userId, id, database)
  await database.update(fitnessProgramNotes).set({ deletedAt: now() }).where(inArray(fitnessProgramNotes.id, noteIds))
}

export async function restoreNotes(userId: string, noteIds: string[], database: FitnessDb = db) {
  for (const id of noteIds) await requireRoom((await ownNote(userId, id, database, { inBin: true })).programId, database)
  await database.update(fitnessProgramNotes).set({ deletedAt: null }).where(inArray(fitnessProgramNotes.id, noteIds))
}

export async function purgeNotes(userId: string, noteIds: string[], database: FitnessDb = db) {
  for (const id of noteIds) await ownNote(userId, id, database, { inBin: true })
  await database.delete(fitnessProgramNotes).where(inArray(fitnessProgramNotes.id, noteIds))
}

/** Every note binned before this moment goes for good. */
export async function purgeNotesBinnedBefore(cutoff: Date, database: FitnessDb = db) {
  await database.delete(fitnessProgramNotes).where(lt(fitnessProgramNotes.deletedAt, cutoff))
}

export async function listBinnedNotes(userId: string, programId: string, database: FitnessDb = db) {
  await ownProgram(userId, programId, database)
  const rows = await database
    .select()
    .from(fitnessProgramNotes)
    .where(and(eq(fitnessProgramNotes.programId, programId), isNotNull(fitnessProgramNotes.deletedAt)))
  return rows.map((row) => ({ id: row.id, name: programNoteTitle(row.body), deletedAt: row.deletedAt!.toISOString() }))
}
