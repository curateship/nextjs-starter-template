import type { PGlite } from "@electric-sql/pglite"
import { and, eq } from "drizzle-orm"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { addDays, weekdayOf, weekStart } from "@/lib/fitness/dates"
import { FITNESS_ERRORS } from "@/lib/fitness/errors"
import { defaultProgramPage } from "@/lib/fitness/program-pages"
import type { CustomShellDb } from "@/server/db"
import { saveAppSetting } from "@/server/fitness/app-settings"
import { moveToBin, putBack } from "@/server/fitness/bin"
import { loadCalendar, pauseProgram, planExtra, removeExtra, todayFor } from "@/server/fitness/calendar"
import { answerCoach, inviteClient, listClients } from "@/server/fitness/coach"
import {
  getProgramPage,
  getProgramsPage,
  saveProgramPageBody,
  saveProgramsPageBody,
  saveProgramsSections,
  setProgramPageCover,
  setProgramPageLock,
} from "@/server/fitness/pages"
import { ownUnitsFor, preferencesFor, saveOwnUnits, screenPreferencesFor } from "@/server/fitness/profile"
import { createProgram, listPrograms, setProgramWeeks } from "@/server/fitness/programs"
import { loadRecords } from "@/server/fitness/progress"
import { fitnessProfiles, fitnessScheduledWorkouts } from "@/server/fitness/schema"
import { applyTemplate, loadWeek, restWeekDay, setWeekDay } from "@/server/fitness/week"
import {
  addExerciseToWorkout,
  discardWorkout,
  finishWorkout,
  loadWorkout,
  logPastWorkout,
  markDayDone,
  saveSet,
  startWorkout,
} from "@/server/fitness/workouts"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"

let client: PGlite
let database: CustomShellDb
let anna: CustomShellUser
let coach: CustomShellUser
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
  await inviteClient(coach.id, anna.email, database)
  await answerCoach(anna.id, coach.id, true, database)
  programId = (await createProgram(anna.id, anna.id, { name: "Strong", routineType: "strength" }, database)).id
  await applyTemplate(anna.id, programId, "five-by-five", database)
  today = await todayFor(anna.id, database)
})

const dates = async (from = today, to = addDays(today, 27)) =>
  (await loadCalendar(anna.id, programId, { from, to }, database)).days
/** A coming date with nothing planned on it. */
const freeDate = async () => {
  const taken = new Set((await dates()).map((date) => date.day))
  for (let day = addDays(today, 1); ; day = addDays(day, 1)) if (!taken.has(day)) return day
}

describe("an extra on one date", () => {
  it("stays when a weekday changes, a template is used and the length changes", async () => {
    const day = await freeDate()
    const { id } = await planExtra(coach.id, programId, { day, name: "Long walk" }, database)
    const extra = async () => (await dates()).find((date) => date.id === id)
    expect(await extra()).toMatchObject({ day, dayName: "Long walk", status: "planned", extra: true })
    await setWeekDay(anna.id, programId, weekdayOf(day), "New day", database)
    expect(await extra()).toMatchObject({ dayName: "Long walk" })
    await applyTemplate(anna.id, programId, "five-by-five", database)
    await setProgramWeeks(anna.id, programId, 1, database)
    await setProgramWeeks(anna.id, programId, null, database)
    expect(await extra()).toMatchObject({ dayName: "Long walk" })
    await removeExtra(anna.id, id, database)
    expect(await extra()).toBeUndefined()
  })

  it("keeps its name when the weekday it came from becomes a rest day", async () => {
    const [monday] = await loadWeek(programId, database)
    const { id } = await planExtra(anna.id, programId, { day: await freeDate(), dayId: monday.id }, database)
    await restWeekDay(anna.id, monday.id, database)
    expect((await dates()).find((date) => date.id === id)?.dayName).toBe(monday.name)
  })

  it("is refused on a taken date, a past one, a paused one and after the last day", async () => {
    const [taken] = await dates()
    const free = await freeDate()
    const plan = (day: string) => planExtra(anna.id, programId, { day, name: "Extra" }, database)
    await expect(plan(taken.day)).rejects.toThrow(FITNESS_ERRORS.dayTaken)
    await expect(plan(addDays(today, -1))).rejects.toThrow(FITNESS_ERRORS.dateNotAhead)
    await setProgramWeeks(anna.id, programId, 1, database)
    await expect(plan(addDays(today, 15))).rejects.toThrow(FITNESS_ERRORS.dateAfterEnd)
    await pauseProgram(anna.id, programId, { fromDay: today, untilDay: null, reason: "other" }, database)
    await expect(plan(free)).rejects.toThrow(FITNESS_ERRORS.datePaused)
  })

  it("leaves with a pause, and an empty one starts an empty workout", async () => {
    const day = await freeDate()
    const { id } = await planExtra(anna.id, programId, { day, name: "Stretch" }, database)
    const started = await startWorkout(anna.id, { from: "scheduled", scheduledId: id }, database)
    expect(await loadWorkout(anna.id, started.id, database)).toMatchObject({ name: "Stretch", source: "empty", exercises: [] })
    await discardWorkout(anna.id, started.id, database)
    await pauseProgram(anna.id, programId, { fromDay: today, untilDay: null, reason: "other" }, database)
    expect((await dates()).find((date) => date.id === id)).toBeUndefined()
  })
})

describe("an extra and the week around it", () => {
  it("is the next workout when it comes first", async () => {
    await restWeekDay(anna.id, (await loadWeek(programId, database)).find((day) => day.weekday === weekdayOf(today))?.id ?? (await setWeekDay(anna.id, programId, weekdayOf(today), "Gone", database)).id, database)
    await planExtra(anna.id, programId, { day: today, name: "Swim" }, database)
    expect((await listPrograms(anna.id, anna.id, database))[0].nextWorkout).toMatchObject({ day: today, dayName: "Swim" })
  })

  it("gives its date back to the week when it is removed", async () => {
    const day = await freeDate()
    const { id } = await planExtra(anna.id, programId, { day, name: "Swim" }, database)
    await setWeekDay(anna.id, programId, weekdayOf(day), "New day", database)
    expect(await dates(day, day)).toMatchObject([{ id, dayName: "Swim" }])
    await removeExtra(anna.id, id, database)
    expect(await dates(day, day)).toMatchObject([{ dayName: "New day", status: "planned" }])
  })
})

describe("a forgotten workout logged on a past date", () => {
  it("counts for records and the calendar, and never moves next time's weights", async () => {
    const [monday] = await loadWeek(programId, database)
    const day = addDays(today, -2)
    const { id } = await logPastWorkout(anna.id, programId, { day, dayId: monday.id }, database)
    const workout = await loadWorkout(anna.id, id, database)
    expect(workout.day).toBe(day)
    for (const set of workout.exercises.flatMap((exercise) => exercise.sets)) {
      await saveSet(anna.id, set.id, { done: true, reps: set.targetReps }, database)
    }
    const summary = await finishWorkout(anna.id, id, { effort: null, note: "" }, database)
    expect(summary.weightChanges).toEqual([])
    expect((await loadWeek(programId, database))[0].exercises).toEqual(monday.exercises)
    expect((await loadRecords(anna.id, anna.id, database)).length).toBeGreaterThan(0)
    expect(await dates(day, day)).toMatchObject([{ status: "done", workoutId: id }])
    // In the Bin its date goes, rather than reading as missed. Put back, it returns.
    await moveToBin(anna.id, "workout", [id], database)
    expect(await dates(day, day)).toEqual([])
    await putBack(anna.id, "workout", [id], database)
    expect(await dates(day, day)).toMatchObject([{ status: "done", workoutId: id }])
  })

  it("is refused to a coach, on a taken date, and for today", async () => {
    const day = addDays(today, -3)
    const log = (actor: string, on: string) => logPastWorkout(actor, programId, { day: on, name: "Gym" }, database)
    await expect(log(coach.id, day)).rejects.toThrow(FITNESS_ERRORS.notYourWorkout)
    await expect(log(anna.id, today)).rejects.toThrow(FITNESS_ERRORS.dateNotPast)
    const { id } = await log(anna.id, day)
    await expect(log(anna.id, day)).rejects.toThrow(FITNESS_ERRORS.dayTaken)
    // Left with nothing ticked, it is thrown away with its date.
    await discardWorkout(anna.id, id, database)
    expect(await dates(day, day)).toEqual([])
  })
})

describe("Mark the day done", () => {
  /** Makes today a workout day with one exercise, whatever day the tests run on. */
  async function todaysDay() {
    const week = await loadWeek(programId, database)
    const source = week[0].exercises[0]
    const { id: dayId } = await setWeekDay(anna.id, programId, weekdayOf(today), "Today", database)
    const { addDayExercise } = await import("@/server/fitness/week")
    const existing = (await loadWeek(programId, database)).find((day) => day.id === dayId)!
    if (!existing.exercises.length) {
      await addDayExercise(anna.id, dayId, source.exerciseId, { sets: 3, reps: 5, weightKg: 60, restSeconds: 60 }, database)
    }
    return dayId
  }

  it("logs every set as planned and runs the weight rules", async () => {
    const dayId = await todaysDay()
    const before = (await loadWeek(programId, database)).find((day) => day.id === dayId)!
    const summary = await markDayDone(anna.id, dayId, database)
    const workout = await loadWorkout(anna.id, summary.workoutId, database)
    expect(workout.finishedAt).not.toBeNull()
    for (const set of workout.exercises.flatMap((exercise) => exercise.sets)) {
      expect(set).toMatchObject({ done: true, reps: set.targetReps, weightKg: set.targetWeightKg })
    }
    const after = (await loadWeek(programId, database)).find((day) => day.id === dayId)!
    expect(after.exercises[0].weightKg).toBe(before.exercises[0].weightKg + 2.5)
    await expect(markDayDone(anna.id, dayId, database)).rejects.toThrow(FITNESS_ERRORS.dayAlreadyDone)
  })

  it("finds the date still to do when one moved from last week is done already", async () => {
    const dayId = await todaysDay()
    const monday = weekStart(today)
    // Any other date of this week, as a workout moved here and done.
    const other = today === monday ? addDays(today, 1) : monday
    await database.delete(fitnessScheduledWorkouts).where(and(eq(fitnessScheduledWorkouts.programId, programId), eq(fitnessScheduledWorkouts.day, other)))
    await database.insert(fitnessScheduledWorkouts).values({ id: "moved-" + programId.slice(0, 20), programId, dayId, day: other, status: "done", moved: true, workoutId: null })
    await markDayDone(anna.id, dayId, database)
    expect(await dates(today, today)).toMatchObject([{ status: "done" }])
  })

  it("never ticks the sets of a workout that is open, and is refused to a coach", async () => {
    const dayId = await todaysDay()
    await expect(markDayDone(coach.id, dayId, database)).rejects.toThrow(FITNESS_ERRORS.notYourWorkout)
    const [date] = (await dates(today, today)).filter((entry) => entry.dayId === dayId)
    const { id } = await startWorkout(anna.id, { from: "scheduled", scheduledId: date.id }, database)
    await expect(markDayDone(anna.id, dayId, database)).rejects.toThrow(FITNESS_ERRORS.finishOpenFirst)
    const workout = await loadWorkout(anna.id, id, database)
    expect(workout.exercises.flatMap((exercise) => exercise.sets).some((set) => set.done)).toBe(false)
  })

  it("leaves nothing behind for a day with no exercises", async () => {
    const empty = (await createProgram(anna.id, anna.id, { name: "Empty", routineType: "strength" }, database)).id
    const { id: dayId } = await setWeekDay(anna.id, empty, weekdayOf(today), "Nothing", database)
    await expect(markDayDone(anna.id, dayId, database)).rejects.toThrow(FITNESS_ERRORS.dayEmpty)
    const { days } = await loadCalendar(anna.id, empty, { from: today, to: today }, database)
    expect(days[0]).toMatchObject({ status: "planned", workoutId: null })
  })
})

describe("changing a finished set", () => {
  it("moves records and leaves next time's weights", async () => {
    const [monday] = await loadWeek(programId, database)
    const { id } = await startWorkout(anna.id, { from: "empty", programId, name: "Odd" }, database)
    await addExerciseToWorkout(anna.id, id, monday.exercises[0].exerciseId, database)
    const set = (await loadWorkout(anna.id, id, database)).exercises[0].sets[0]
    await saveSet(anna.id, set.id, { done: true, reps: 5, weightKg: 60 }, database)
    await finishWorkout(anna.id, id, { effort: null, note: "" }, database)
    await saveSet(anna.id, set.id, { weightKg: 80 }, database)
    expect((await loadRecords(anna.id, anna.id, database))[0].heaviestKg).toBe(80)
    await expect(saveSet(coach.id, set.id, { weightKg: 90 }, database)).rejects.toThrow(FITNESS_ERRORS.notYourWorkout)
    expect((await loadWeek(programId, database))[0].exercises).toEqual(monday.exercises)
  })
})

describe("a person's own units", () => {
  it("start from the app's answer, and a later change to it moves nobody", async () => {
    const units = { unit: "kg" as const, stepKg: 1, barKg: 15, platesKg: [10, 5] }
    await saveAppSetting("units", units, coach.id, database)
    const newcomer = await insertUser(database, { name: "New" })
    expect(await ownUnitsFor(newcomer.id, database)).toMatchObject({ ...units, weeklyGoal: 3 })
    await saveAppSetting("units", { ...units, unit: "lb", barKg: 20 }, coach.id, database)
    expect(await ownUnitsFor(newcomer.id, database)).toMatchObject(units)
  })

  it("a coach in pounds reads a client's numbers in pounds, and the client's plates still decide", async () => {
    await saveOwnUnits(anna.id, { unit: "kg", stepKg: 1, weeklyGoal: 5 }, database)
    await saveOwnUnits(coach.id, { unit: "lb", stepKg: 2.5, weeklyGoal: 2 }, database)
    expect(await screenPreferencesFor(coach.id, anna.id, database)).toMatchObject({ unit: "lb", stepKg: 1, weeklyGoal: 5 })
    expect(await preferencesFor(anna.id, database)).toMatchObject({ unit: "kg", stepKg: 1, weeklyGoal: 5 })
    const [client] = await listClients(coach.id, database)
    expect(client.overview?.goal).toBe(5)
  })

  it("fills an empty row the release before left behind, and two changes both stay", async () => {
    await ownUnitsFor(anna.id, database)
    await database.update(fitnessProfiles).set({ unit: null, platesKg: null }).where(eq(fitnessProfiles.userId, anna.id))
    expect((await ownUnitsFor(anna.id, database)).platesKg.length).toBeGreaterThan(0)
    await Promise.all([saveOwnUnits(anna.id, { unit: "lb" }, database), saveOwnUnits(anna.id, { weeklyGoal: 5 }, database)])
    expect(await ownUnitsFor(anna.id, database)).toMatchObject({ unit: "lb", weeklyGoal: 5 })
    await expect(saveOwnUnits(anna.id, { platesKg: [] }, database)).rejects.toThrow()
  })
})

describe("the left pages", () => {
  const words = JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Mine" }] }] })

  it("are each person's own, and a locked one refuses words", async () => {
    expect((await getProgramPage(anna.id, programId, database)).body).toBe(JSON.stringify(defaultProgramPage()))
    await saveProgramPageBody(anna.id, programId, words, database)
    expect((await getProgramPage(anna.id, programId, database)).body).toContain("Mine")
    expect((await getProgramPage(coach.id, programId, database)).body).not.toContain("Mine")
    await setProgramPageLock(anna.id, programId, true, database)
    await expect(saveProgramPageBody(anna.id, programId, words, database)).rejects.toThrow(FITNESS_ERRORS.pageLocked)
  })

  it("take the sky as a cover and refuse an address from outside", async () => {
    await setProgramPageCover(anna.id, programId, { coverUrl: "sky", coverImages: [] }, database)
    expect((await getProgramPage(coach.id, programId, database)).coverUrl).toBe("sky")
    const outside = { coverUrl: "https://example.test/a.jpg", coverImages: [] }
    await expect(setProgramPageCover(anna.id, programId, outside, database)).rejects.toThrow(FITNESS_ERRORS.pictureNotYours)
  })

  it("always keep the Dashboards block on the Programs page, and never hide Overview", async () => {
    await saveProgramsPageBody(anna.id, words, database)
    await saveProgramsSections(anna.id, { hidden: ["overview", "clients"], order: ["exercises", "programs"] }, database)
    const { page, sections } = await getProgramsPage(anna.id, database)
    expect(page.body).toContain("noteProgramsSections")
    expect(page.body).toContain("Mine")
    expect(sections).toEqual({ hidden: ["clients"], order: ["exercises", "programs"] })
  })
})
