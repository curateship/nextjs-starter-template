import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { addDays } from "@/lib/fitness/dates"
import { FITNESS_ERRORS } from "@/lib/fitness/errors"
import type { CustomShellDb } from "@/server/db"
import { programFor } from "@/server/fitness/access"
import { deleteForGood, emptyOldBins, listBin, listProgramBin, moveToBin, putBack } from "@/server/fitness/bin"
import { calendarFeedFor } from "@/server/fitness/calendar-feed"
import { loadCalendar, pausesFor, pauseProgram, todayFor } from "@/server/fitness/calendar"
import { answerCoach, inviteClient, listClients, setCoachPhotos } from "@/server/fitness/coach"
import { loadCoachNotes } from "@/server/fitness/coach-notes"
import { deleteExercises } from "@/server/fitness/exercises"
import { createPhotoSession, listPhotoSessions, photoKeyFor, savePhoto, type PhotoStorage } from "@/server/fitness/photos"
import { resetCalendarToken } from "@/server/fitness/profile"
import { createProgramNote, listProgramNotes, pinProgramNote, saveProgramNote } from "@/server/fitness/program-notes"
import { createProgram, listPrograms, openProgramWorkout, setActiveProgram } from "@/server/fitness/programs"
import { loadMeasurements, loadRecords, loadWeeklyGoal } from "@/server/fitness/progress"
import { fitnessPhotoSessions, fitnessPrograms, fitnessWorkouts } from "@/server/fitness/schema"
import { loadSharedProgram, setProgramShared } from "@/server/fitness/sharing"
import { applyTemplate, loadWeek } from "@/server/fitness/week"
import { finishWorkout, loadHistory, loadWorkout, openWorkout, saveSet, startWorkout } from "@/server/fitness/workouts"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"

const EMPTY_DAY = { note: "", bodyweightKg: null, chestCm: null, waistCm: null, hipsCm: null, armCm: null, thighCm: null }

let client: PGlite
let database: CustomShellDb
let anna: CustomShellUser
let coach: CustomShellUser
let stranger: CustomShellUser
let programId: string
let today: string

beforeAll(async () => {
  ;({ client, db: database } = await createTestDatabase())
}, 60_000)

afterAll(async () => {
  await client.close()
})

beforeEach(async () => {
  anna = await insertUser(database, { name: "Anna" })
  coach = await insertUser(database, { name: "Cleo", role: "coach" })
  stranger = await insertUser(database, { name: "Sam" })
  await inviteClient(coach.id, anna.email, database)
  await answerCoach(anna.id, coach.id, true, database)
  programId = (await createProgram(anna.id, anna.id, { name: "Strong", routineType: "strength" }, database)).id
  await applyTemplate(anna.id, programId, "five-by-five", database)
  today = await todayFor(anna.id, database)
})

const firstDate = async () =>
  (await loadCalendar(anna.id, programId, { from: today, to: addDays(today, 10) }, database)).days[0]
const dateOn = async (day: string) =>
  (await loadCalendar(anna.id, programId, { from: day, to: day }, database)).days[0]

/** Starts the next planned date and ticks one set; finishes it unless told not to. */
async function train({ finish = true } = {}) {
  const date = await firstDate()
  const { id } = await startWorkout(anna.id, { from: "scheduled", scheduledId: date.id }, database)
  const workout = await loadWorkout(anna.id, id, database)
  const set = workout.exercises[0].sets.find((entry) => entry.kind === "working")!
  await saveSet(anna.id, set.id, { done: true, reps: 5, weightKg: 60 }, database)
  if (finish) await finishWorkout(anna.id, id, { effort: null, note: "" }, database)
  return { id, date }
}

const bucket = () => {
  const files = new Set<string>()
  const storage: PhotoStorage = {
    put: async (path) => void files.add(path),
    remove: async (path) => void files.delete(path),
  }
  return { files, storage }
}
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])
const photoDay = (day: string) => ({
  day, bodyweightKg: 70, chestCm: 90, waistCm: null, hipsCm: null, armCm: null, thighCm: null, note: "",
})

describe("a program in the Bin", () => {
  it("leaves every list, and its workouts stay in History and records", async () => {
    const { id: workoutId } = await train()
    const { shareCode } = await setProgramShared(anna.id, programId, true, database)
    const token = await resetCalendarToken(anna.id, database)
    await pauseProgram(anna.id, programId, { fromDay: today, untilDay: null, reason: "other" }, database)

    expect(await moveToBin(anna.id, "program", [programId], database)).toEqual({ done: [programId], kept: [] })

    expect(await listPrograms(anna.id, anna.id, database)).toEqual([])
    await expect(programFor(anna.id, programId, database)).rejects.toThrow(FITNESS_ERRORS.programInBin)
    await expect(programFor(stranger.id, programId, database)).rejects.toThrow(FITNESS_ERRORS.programNotFound)
    expect(await loadSharedProgram(shareCode!, database)).toBeNull()
    expect(await calendarFeedFor(token, database)).not.toContain("VEVENT")
    expect(await pausesFor(anna.id, database)).toEqual([])
    expect((await loadHistory(anna.id, anna.id, database)).map((row) => row.id)).toEqual([workoutId])
    expect(await loadRecords(anna.id, anna.id, database)).toHaveLength(1)
    expect((await loadWorkout(anna.id, workoutId, database)).programId).toBe(programId)
  })

  it("comes back as it was, never as the active one", async () => {
    await moveToBin(anna.id, "program", [programId], database)
    expect((await listProgramBin(coach.id, anna.id, database)).map((row) => row.name)).toEqual(["Strong"])
    await expect(listProgramBin(stranger.id, anna.id, database)).rejects.toThrow(FITNESS_ERRORS.notYourClient)
    await putBack(anna.id, "program", [programId], database)
    const [program] = await listPrograms(anna.id, anna.id, database)
    expect(program).toMatchObject({ id: programId, isActive: false, workoutDays: 3 })
  })

  it("doesn't offer its unfinished workout until it is back", async () => {
    const { id } = await train({ finish: false })
    expect((await openWorkout(anna.id, database))?.id).toBe(id)
    await moveToBin(anna.id, "program", [programId], database)
    expect(await openWorkout(anna.id, database)).toBeNull()
    await putBack(anna.id, "program", [programId], database)
    expect((await openWorkout(anna.id, database))?.id).toBe(id)
  })

  it("keeps and counts one that someone else owns", async () => {
    expect(await moveToBin(stranger.id, "program", [programId], database)).toEqual({ done: [], kept: [programId] })
    expect(await deleteForGood(anna.id, "program", [programId], database)).toEqual({ done: [], kept: [programId] })
  })

  it("is never deleted for good by a coach, whose notes page it isn't", async () => {
    await createProgramNote(anna.id, programId, database)
    await moveToBin(coach.id, "program", [programId], database)
    expect(await deleteForGood(coach.id, "program", [programId], database)).toEqual({ done: [], kept: [programId] })
    await putBack(coach.id, "program", [programId], database)
    expect(await listProgramNotes(anna.id, programId, database)).toHaveLength(1)
  })

  it("the sample can't be made active", async () => {
    await database.update(fitnessPrograms).set({ sample: true }).where(eq(fitnessPrograms.id, programId))
    await expect(setActiveProgram(anna.id, programId, database)).rejects.toThrow(FITNESS_ERRORS.sampleNotActive)
  })
})

describe("a workout in the Bin", () => {
  it("leaves History, records, the goal and the coach's figures, and its date is planned again", async () => {
    const { id, date } = await train()
    expect((await loadWeeklyGoal(anna.id, database)).thisWeek + 0).toBeGreaterThanOrEqual(0)
    expect((await dateOn(date.day)).status).toBe("done")
    await moveToBin(anna.id, "workout", [id], database)
    expect(await loadHistory(anna.id, anna.id, database)).toEqual([])
    expect(await loadRecords(anna.id, anna.id, database)).toEqual([])
    expect((await loadWeeklyGoal(anna.id, database)).thisWeek).toBe(0)
    expect((await listClients(coach.id, database))[0].overview?.lastWorkout).toBeNull()
    await expect(loadWorkout(anna.id, id, database)).rejects.toThrow(FITNESS_ERRORS.workoutNotFound)
    await expect(loadCoachNotes(coach.id, id, database)).rejects.toThrow(FITNESS_ERRORS.workoutNotFound)
    expect(await dateOn(date.day)).toMatchObject({ status: "planned", workoutId: null })
  })

  it("goes back on its date, even after the week was laid out again", async () => {
    const { id, date } = await train()
    await moveToBin(anna.id, "workout", [id], database)
    await applyTemplate(anna.id, programId, "five-by-five", database)
    await putBack(anna.id, "workout", [id], database)
    expect((await loadHistory(anna.id, anna.id, database)).map((row) => row.id)).toEqual([id])
    const now = await dateOn(date.day)
    // The template made new days, so the date now belongs to another workout.
    expect(now.workoutId).toBeNull()

    await moveToBin(anna.id, "workout", [id], database)
    await putBack(anna.id, "workout", [id], database)
    expect((await dateOn(date.day)).workoutId).toBeNull()
  })

  it("links to its date again when it is free, and not when another workout is there", async () => {
    const first = await train()
    await moveToBin(anna.id, "workout", [first.id], database)
    await putBack(anna.id, "workout", [first.id], database)
    expect(await dateOn(first.date.day)).toMatchObject({ status: "done", workoutId: first.id })

    await moveToBin(anna.id, "workout", [first.id], database)
    const second = await train()
    expect(second.date.day).toBe(first.date.day)
    await putBack(anna.id, "workout", [first.id], database)
    expect(await dateOn(first.date.day)).toMatchObject({ status: "done", workoutId: second.id })
    // Deleting the one put back leaves the other's date done.
    await moveToBin(anna.id, "workout", [first.id], database)
    expect(await deleteForGood(anna.id, "workout", [first.id], database)).toEqual({ done: [first.id], kept: [] })
    expect((await dateOn(first.date.day)).status).toBe("done")
  })

  it("goes back on the date it was planned for, not the day it was done", async () => {
    // The next date still ahead, trained today.
    const date = (await loadCalendar(anna.id, programId, { from: addDays(today, 1), to: addDays(today, 10) }, database)).days[0]
    const { id } = await startWorkout(anna.id, { from: "scheduled", scheduledId: date.id }, database)
    const set = (await loadWorkout(anna.id, id, database)).exercises[0].sets[0]
    await saveSet(anna.id, set.id, { done: true, reps: 5 }, database)
    await finishWorkout(anna.id, id, { effort: null, note: "" }, database)
    expect((await loadWorkout(anna.id, id, database)).day).toBe(today)
    const before = await dateOn(today)
    await moveToBin(anna.id, "workout", [id], database)
    expect((await dateOn(date.day)).status).toBe("planned")
    await putBack(anna.id, "workout", [id], database)
    expect(await dateOn(date.day)).toMatchObject({ status: "done", workoutId: id })
    expect(await dateOn(today)).toEqual(before)
  })

  it("is only hers to bin, and an exercise in it can't be deleted", async () => {
    const { id } = await train()
    expect((await moveToBin(coach.id, "workout", [id], database)).kept).toEqual([id])
    await moveToBin(anna.id, "workout", [id], database)
    expect((await putBack(coach.id, "workout", [id], database)).kept).toEqual([id])
    expect((await listBin(coach.id, programId, database)).map((row) => row.kind)).toEqual(["workout"])
    const exerciseId = (await loadWeek(programId, database))[0].exercises[0].exerciseId
    expect((await deleteExercises(anna.id, [exerciseId], database)).kept).toEqual([exerciseId])
  })

  it("an unfinished one in the Bin isn't offered to pick up", async () => {
    const { id } = await train({ finish: false })
    await moveToBin(anna.id, "workout", [id], database)
    expect(await openWorkout(anna.id, database)).toBeNull()
    expect(await openProgramWorkout(programId, database)).toBeNull()
  })
})

describe("a photo day in the Bin", () => {
  it("leaves Photos and Measurements, and its photos answer not found until it is back", async () => {
    const { files, storage } = bucket()
    const session = await createPhotoSession(anna.id, photoDay(today), database)
    await savePhoto(anna.id, { sessionId: session.id, slot: "front", mimeType: "image/jpeg", data: JPEG }, database, storage)
    await setCoachPhotos(anna.id, coach.id, true, database)
    await moveToBin(anna.id, "photoDay", [session.id], database)
    expect(await listPhotoSessions(anna.id, anna.id, database)).toEqual([])
    expect(await loadMeasurements(anna.id, anna.id, database)).toEqual([])
    expect(await photoKeyFor(anna.id, session.id, "front", database)).toBeNull()
    expect((await listBin(coach.id, programId, database)).map((row) => row.kind)).toEqual(["photoDay"])
    await setCoachPhotos(anna.id, coach.id, false, database)
    expect(await listBin(coach.id, programId, database)).toEqual([])
    expect(files.size).toBe(1)
    await createPhotoSession(anna.id, photoDay(today), database)
    await putBack(anna.id, "photoDay", [session.id], database)
    expect(await listPhotoSessions(anna.id, anna.id, database)).toHaveLength(2)
  })

  it("comes back beside a new one on the same date", async () => {
    const old = await createPhotoSession(anna.id, { ...EMPTY_DAY, day: today, bodyweightKg: 80 }, database)
    await moveToBin(anna.id, "photoDay", [old.id], database)
    const next = await createPhotoSession(anna.id, { ...EMPTY_DAY, day: today, bodyweightKg: 79 }, database)
    expect(await putBack(anna.id, "photoDay", [old.id], database)).toEqual({ done: [old.id], kept: [] })
    const days = await listPhotoSessions(anna.id, anna.id, database)
    expect(days.filter((each) => each.day === today).map((each) => each.id).sort()).toEqual([old.id, next.id].sort())
  })

  it("takes its files with it only when it goes for good", async () => {
    const { files, storage } = bucket()
    const session = await createPhotoSession(anna.id, photoDay(today), database)
    await savePhoto(anna.id, { sessionId: session.id, slot: "side", mimeType: "image/jpeg", data: JPEG }, database, storage)
    files.add("small")
    await database.update(fitnessPhotoSessions).set({ sideSmallKey: "small" }).where(eq(fitnessPhotoSessions.id, session.id))
    await moveToBin(anna.id, "photoDay", [session.id], database)
    expect(files.size).toBe(2)
    expect((await deleteForGood(stranger.id, "photoDay", [session.id], database, storage)).kept).toEqual([session.id])
    await deleteForGood(anna.id, "photoDay", [session.id], database, storage)
    expect(files.size).toBe(0)
  })
})

describe("a note on a program", () => {
  const words = (text: string) =>
    JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] })

  it("is hers alone: a coach sees none, in the list or in the Bin", async () => {
    const { id } = await createProgramNote(anna.id, programId, database)
    await saveProgramNote(anna.id, id, words("Left knee hurts"), database)
    expect(await listProgramNotes(coach.id, programId, database)).toEqual([])
    await expect(saveProgramNote(coach.id, id, words("x"), database)).rejects.toThrow(FITNESS_ERRORS.noteNotFound)
    await expect(createProgramNote(coach.id, programId, database)).rejects.toThrow(FITNESS_ERRORS.programNotFound)
    await moveToBin(anna.id, "note", [id], database)
    expect(await listProgramNotes(anna.id, programId, database)).toEqual([])
    expect(await listBin(anna.id, programId, database)).toMatchObject([{ kind: "note", name: "Left knee hurts" }])
    expect(await listBin(coach.id, programId, database)).toEqual([])
    await putBack(anna.id, "note", [id], database)
    expect(await listProgramNotes(anna.id, programId, database)).toHaveLength(1)
  })

  it("leads the list while it is pinned", async () => {
    const first = await createProgramNote(anna.id, programId, database)
    const second = await createProgramNote(anna.id, programId, database)
    await saveProgramNote(anna.id, second.id, words("Newer"), database)
    await pinProgramNote(anna.id, first.id, true, database)
    expect((await listProgramNotes(anna.id, programId, database)).map((note) => note.id)).toEqual([first.id, second.id])
  })
})

describe("after 30 days", () => {
  it("everything goes for good, and nothing sooner", async () => {
    const { files, storage } = bucket()
    const { id: workoutId } = await train()
    const session = await createPhotoSession(anna.id, photoDay(today), database)
    await savePhoto(anna.id, { sessionId: session.id, slot: "back", mimeType: "image/jpeg", data: JPEG }, database, storage)
    await moveToBin(anna.id, "workout", [workoutId], database)
    await moveToBin(anna.id, "photoDay", [session.id], database)
    await moveToBin(anna.id, "program", [programId], database)
    const held = async () =>
      (await database.select().from(fitnessPrograms).where(eq(fitnessPrograms.id, programId))).length +
      (await database.select().from(fitnessWorkouts).where(eq(fitnessWorkouts.id, workoutId))).length +
      files.size
    const day = 24 * 60 * 60 * 1000
    await emptyOldBins(database, new Date(Date.now() + 29 * day), storage)
    expect(await held()).toBe(3)
    await emptyOldBins(database, new Date(Date.now() + 31 * day), storage)
    expect(await held()).toBe(0)
  })

  it("a photo day whose file can't be removed stays for the next try", async () => {
    const session = await createPhotoSession(anna.id, photoDay(today), database)
    await savePhoto(anna.id, { sessionId: session.id, slot: "back", mimeType: "image/jpeg", data: JPEG }, database, bucket().storage)
    await moveToBin(anna.id, "photoDay", [session.id], database)
    const broken: PhotoStorage = { put: async () => undefined, remove: async () => Promise.reject(new Error("offline")) }
    await emptyOldBins(database, new Date(Date.now() + 31 * 24 * 60 * 60 * 1000), broken)
    expect(await database.select().from(fitnessPhotoSessions).where(eq(fitnessPhotoSessions.id, session.id))).toHaveLength(1)
  })
})
