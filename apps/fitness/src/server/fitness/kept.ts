import { isNull } from "drizzle-orm"

import { fitnessPhotoSessions, fitnessProgramNotes, fitnessPrograms, fitnessWorkouts } from "@/server/fitness/schema"

/**
 * The one rule for what is in the Bin: every read of a program, a workout, a
 * photo day or a note adds the matching line, so nothing in the Bin reaches a
 * list, a chart, a record, a reminder, the calendar feed or a shared page.
 * Only `bin.ts` reads the others.
 */
export const keptProgram = isNull(fitnessPrograms.deletedAt)
export const keptWorkout = isNull(fitnessWorkouts.deletedAt)
export const keptPhotoDay = isNull(fitnessPhotoSessions.deletedAt)
export const keptNote = isNull(fitnessProgramNotes.deletedAt)
