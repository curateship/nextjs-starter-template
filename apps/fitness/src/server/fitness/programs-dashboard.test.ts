import { afterEach, beforeEach, describe, expect, it } from "vitest"
import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"

import { FITNESS_ERRORS } from "@/lib/fitness/errors"
import { needsYou } from "@/lib/fitness/needs-you"
import type { CustomShellDb } from "@/server/db"
import { addDayExercises } from "@/server/fitness/board"
import { calendarFeedFor } from "@/server/fitness/calendar-feed"
import { answerCoach, inviteAgain, inviteClient, listMyCoaches } from "@/server/fitness/coach"
import { changeExerciseValue, createExercise, listExercises } from "@/server/fitness/exercises"
import { resetCalendarToken } from "@/server/fitness/profile"
import { createProgram, listPrograms, setActiveProgram } from "@/server/fitness/programs"
import {
  createSampleProgram,
  loadExerciseUse,
  loadNewProgramStart,
  loadProgramsOverview,
} from "@/server/fitness/programs-dashboard"
import { fitnessExercises, fitnessNoticeLinks } from "@/server/fitness/schema"
import { setProgramShared } from "@/server/fitness/sharing"
import { applyTemplate } from "@/server/fitness/week"
import { customShellNotifications, type CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"

/** What the Programs dashboard reads beside its lists (Tyler, 1 Jan 2027, parts 17 to 21). */

let client: PGlite
let database: CustomShellDb
let anna: CustomShellUser
let ben: CustomShellUser
let coach: CustomShellUser

beforeEach(async () => {
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  anna = await insertUser(database, { name: "Anna", email: "anna@example.test" })
  ben = await insertUser(database, { name: "Ben", email: "ben@example.test" })
  coach = await insertUser(database, { name: "Cleo", email: "cleo@example.test", role: "coach" })
})

afterEach(async () => {
  await client.close()
})

const link = async () => {
  await inviteClient(coach.id, anna.email, database)
  await answerCoach(anna.id, coach.id, true, database)
}

describe("overview", () => {
  it("reads well on an account with nothing in it", async () => {
    const read = await loadProgramsOverview(anna.id, database)
    expect(read).toMatchObject({ program: null, week: [], records: [], bodyweight: null, fourWeeks: { workouts: 0, sets: 0, minutes: 0, totalKg: 0 } })
  })

  it("takes its week from the active program alone", async () => {
    const { id } = await createProgram(anna.id, anna.id, { name: "Strong", routineType: "strength" }, database)
    await applyTemplate(anna.id, id, "five-by-five", database)
    const read = await loadProgramsOverview(anna.id, database)
    expect(read.program).toEqual({ id, name: "Strong" })
    expect(read.week.every((day) => day.dayName.startsWith("Day"))).toBe(true)
  })

  it("puts the unfinished workout first among what needs the person", () => {
    const needs = needsYou({
      openWorkout: { id: "w", name: "Push", day: "2027-01-01", programId: "p" },
      coaches: [
        { coachId: "c", name: "Cleo", accepted: false },
        { coachId: "d", name: "Dan", accepted: true },
      ],
      checkInDue: { week: "2026-12-28" },
    })
    expect(needs.map((need) => need.kind)).toEqual(["workout", "coach", "check-in"])
  })
})

describe("new program", () => {
  it("starts from the last program's answers, and a coach gets the client's", async () => {
    await createProgram(anna.id, anna.id, { name: "Old", routineType: "strength", baseline: { heightCm: 170, goal: "strength" } }, database)
    await createProgram(coach.id, coach.id, { name: "Mine", routineType: "strength", baseline: { heightCm: 190 } }, database)
    expect(await loadNewProgramStart(anna.id, anna.id, database)).toMatchObject({ heightCm: 170, goal: "strength" })
    await expect(loadNewProgramStart(coach.id, anna.id, database)).rejects.toThrow(FITNESS_ERRORS.notYourClient)
    await link()
    expect(await loadNewProgramStart(coach.id, anna.id, database)).toMatchObject({ heightCm: 170 })
    expect(await loadNewProgramStart(ben.id, ben.id, database)).toBeNull()
  })

  it("gives one sample that is never active and never in the calendar feed", async () => {
    const [one, two] = [await createSampleProgram(anna.id, database), await createSampleProgram(anna.id, database).catch((error: Error) => error.message)]
    expect(two).toBe(FITNESS_ERRORS.sampleNotNeeded)
    const [program] = await listPrograms(anna.id, anna.id, database)
    expect(program).toMatchObject({ id: one.id, sample: true, isActive: false })
    await expect(setActiveProgram(anna.id, one.id, database)).rejects.toThrow(FITNESS_ERRORS.sampleNotActive)
    expect(await calendarFeedFor(await resetCalendarToken(anna.id, database), database)).not.toContain("SUMMARY")
    // The first real one is the active one.
    const { id } = await createProgram(anna.id, anna.id, { name: "Real", routineType: "strength" }, database)
    expect((await listPrograms(anna.id, anna.id, database)).find((each) => each.id === id)?.isActive).toBe(true)
  })

  it("tells a program's public address to its owner only", async () => {
    await link()
    const { id } = await createProgram(anna.id, anna.id, { name: "Strong", routineType: "strength" }, database)
    await setProgramShared(anna.id, id, true, database)
    expect((await listPrograms(anna.id, anna.id, database))[0].shareCode).toBeTruthy()
    const [forCoach] = await listPrograms(coach.id, anna.id, database)
    expect(forCoach).toMatchObject({ shared: true, shareCode: null })
  })
})

describe("exercises", () => {
  const draft = { name: "Sled", routineType: "strength" as const, muscles: [], equipment: [], movement: "push" as const, isBodyweight: false, isTimed: false, pictureUrl: null }

  it("changes one value at a time, so a second change never undoes the first", async () => {
    const { id } = await createExercise(anna.id, draft, database)
    await Promise.all([
      changeExerciseValue(anna.id, id, { muscles: ["quads"] }, database),
      changeExerciseValue(anna.id, id, { equipment: ["machine"], isTimed: true }, database),
    ])
    const [row] = await database.select().from(fitnessExercises).where(eq(fitnessExercises.id, id))
    expect(row).toMatchObject({ name: "Sled", muscles: ["quads"], equipment: ["machine"], isTimed: false })
    await expect(changeExerciseValue(ben.id, id, { name: "Mine" }, database)).rejects.toThrow()
    const built = (await listExercises(anna.id, database)).find((each) => each.builtIn)!
    await expect(changeExerciseValue(anna.id, built.id, { name: "Mine" }, database)).rejects.toThrow(FITNESS_ERRORS.builtInExercise)
  })

  it("says which days of the active program an exercise is on", async () => {
    const { id: programId } = await createProgram(anna.id, anna.id, { name: "Strong", routineType: "strength" }, database)
    const { id } = await createExercise(anna.id, draft, database)
    await addDayExercises(anna.id, programId, 2, [{ exerciseId: id, sets: 3, reps: 5, repsMin: null, repsMax: null, weightKg: 0, restSeconds: 90 }], database)
    const use = await loadExerciseUse(anna.id, id, database)
    expect(use.program?.id).toBe(programId)
    expect(use.days.map((day) => day.weekday)).toEqual([2])
    expect(use.best).toBeNull()
  })
})

describe("clients", () => {
  it("asks somebody again until they answer", async () => {
    await inviteClient(coach.id, anna.email, database)
    await inviteAgain(coach.id, anna.id, database)
    const notices = await database
      .select({ href: fitnessNoticeLinks.href })
      .from(customShellNotifications)
      .innerJoin(fitnessNoticeLinks, eq(fitnessNoticeLinks.noticeId, customShellNotifications.id))
      .where(eq(customShellNotifications.recipientUserId, anna.id))
    expect(notices.map((notice) => notice.href)).toEqual(["/programs?show=needs", "/programs?show=needs"])
    expect(await listMyCoaches(anna.id, database)).toHaveLength(1)
    await answerCoach(anna.id, coach.id, true, database)
    await expect(inviteAgain(coach.id, anna.id, database)).rejects.toThrow(FITNESS_ERRORS.clientAnswered)
  })
})
