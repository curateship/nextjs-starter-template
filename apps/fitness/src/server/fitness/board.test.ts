import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { addDays, weekdayOf } from "@/lib/fitness/dates"
import { FITNESS_ERRORS } from "@/lib/fitness/errors"
import type { CustomShellDb } from "@/server/db"
import {
  addDayExercises,
  addIdeas,
  changeDayExercises,
  copyDayToDays,
  copyExerciseToDays,
  listIdeas,
  moveDayExercises,
  moveIdeas,
  moveToIdeas,
  removeDayExercises,
  saveDayNote,
  swapWeekDays,
  updateIdea,
} from "@/server/fitness/board"
import { loadCalendar, todayFor } from "@/server/fitness/calendar"
import { answerCoach, inviteClient } from "@/server/fitness/coach"
import { builtInBySlug } from "@/server/fitness/exercises"
import { createProgram } from "@/server/fitness/programs"
import { fitnessDayExercises, fitnessWorkoutSets } from "@/server/fitness/schema"
import { loadSharedProgram, setProgramShared } from "@/server/fitness/sharing"
import { applyTemplate, loadWeek, setSuperset } from "@/server/fitness/week"
import { loadWorkout, startWorkout } from "@/server/fitness/workouts"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"

// One database for the file, and new people in every test, so none meets another's rows.
let client: PGlite
let database: CustomShellDb
let anna: CustomShellUser
let coach: CustomShellUser
let stranger: CustomShellUser
let programId: string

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
  // Mon A, Wed B, Fri A.
  await applyTemplate(anna.id, programId, "five-by-five", database)
})

const week = () => loadWeek(programId, database)
const dayOn = async (weekday: number) => (await week()).find((day) => day.weekday === weekday)!
const exercise = async (slug: string) => (await builtInBySlug(database)).get(slug)!
const coming = async () => {
  const today = await todayFor(anna.id, database)
  return (await loadCalendar(anna.id, programId, { from: today, to: addDays(today, 20) }, database)).days
}

describe("moving an exercise on the Board", () => {
  it("keeps its row, its numbers and its streak on the new day", async () => {
    const monday = await dayOn(1)
    const moved = monday.exercises[0]
    await database.update(fitnessDayExercises).set({ missStreak: 2 }).where(eq(fitnessDayExercises.id, moved.id))
    const answer = await moveDayExercises(anna.id, [moved.id], { weekday: 3 }, database)
    expect(answer.madeDay).toBe(false)
    expect((await dayOn(1)).exercises.map((row) => row.id)).not.toContain(moved.id)
    expect((await dayOn(3)).exercises.find((row) => row.id === moved.id)).toMatchObject({
      exerciseId: moved.exerciseId,
      sets: moved.sets,
      weightKg: moved.weightKg,
      missStreak: 2,
    })
  })

  it("makes a rest day a workout named after the body part, and puts it on the calendar", async () => {
    const bench = (await dayOn(1)).exercises.find((row) => row.exerciseId)!
    const answer = await moveDayExercises(anna.id, [bench.id], { weekday: 2 }, database)
    expect(answer.madeDay).toBe(true)
    const tuesday = await dayOn(2)
    expect(["Chest", "Back", "Legs", "Shoulders"]).toContain(tuesday.name)
    expect((await coming()).some((date) => date.dayId === tuesday.id)).toBe(true)
  })

  it("moves a superset together", async () => {
    const [first, second] = (await dayOn(1)).exercises
    await setSuperset(anna.id, second.id, true, database)
    await moveDayExercises(anna.id, [second.id], { weekday: 0 }, database)
    const sunday = await dayOn(0)
    expect(new Set(sunday.exercises.map((row) => row.id))).toEqual(new Set([first.id, second.id]))
    expect(new Set(sunday.exercises.map((row) => row.groupKey)).size).toBe(1)
  })

  it("never changes a workout that is open", async () => {
    const monday = await dayOn(1)
    const { id } = await startWorkout(anna.id, { from: "day", dayId: monday.id }, database)
    const before = (await loadWorkout(anna.id, id, database)).exercises.map((row) => row.exerciseId)
    await moveDayExercises(anna.id, [monday.exercises[0].id], { weekday: 3 }, database)
    expect((await loadWorkout(anna.id, id, database)).exercises.map((row) => row.exerciseId)).toEqual(before)
  })

  it("is open to her coach and refused to a stranger", async () => {
    const { id } = (await dayOn(1)).exercises[0]
    await expect(moveDayExercises(stranger.id, [id], { weekday: 3 }, database)).rejects.toThrow(FITNESS_ERRORS.programNotFound)
    await moveDayExercises(coach.id, [id], { weekday: 3 }, database)
    expect((await dayOn(3)).exercises.map((row) => row.id)).toContain(id)
  })
})

describe("whole days", () => {
  it("swaps two workouts and lays the calendar out again", async () => {
    const [monday, wednesday] = [await dayOn(1), await dayOn(3)]
    await swapWeekDays(anna.id, programId, [1, 3], database)
    expect((await dayOn(1)).id).toBe(wednesday.id)
    expect((await dayOn(3)).id).toBe(monday.id)
    for (const date of await coming()) {
      if (date.dayId === monday.id) expect(weekdayOf(date.day)).toBe(3)
      if (date.dayId === wednesday.id) expect(weekdayOf(date.day)).toBe(1)
    }
  })

  it("swaps when all seven weekdays are taken, and moves onto a rest day", async () => {
    await swapWeekDays(anna.id, programId, [1, 2], database)
    expect((await week()).map((day) => day.weekday)).toEqual([2, 3, 5])
    const source = await dayOn(2)
    await copyDayToDays(anna.id, source.id, [0, 1, 3, 4, 5, 6], database)
    const saturday = await dayOn(6)
    await swapWeekDays(anna.id, programId, [2, 6], database)
    expect((await dayOn(6)).id).toBe(source.id)
    expect((await dayOn(2)).id).toBe(saturday.id)
  })

  it("copies to several days, replacing what they held and keeping the rest of the week", async () => {
    const monday = await dayOn(1)
    await copyDayToDays(anna.id, monday.id, [3, 6], database)
    const names = (day: Awaited<ReturnType<typeof dayOn>>) => day.exercises.map((row) => row.exerciseId)
    expect(names(await dayOn(3))).toEqual(names(monday))
    expect(names(await dayOn(6))).toEqual(names(monday))
    expect((await dayOn(1)).id).toBe(monday.id)
  })

  it("copies the day's note with it, in place of the other day's", async () => {
    await saveDayNote(anna.id, (await dayOn(3)).id, "Knees: go light", database)
    await copyDayToDays(anna.id, (await dayOn(1)).id, [3], database)
    expect((await dayOn(3)).note).toBe("")
  })

  it("keeps a note on a day, and never shows it on the shared page", async () => {
    const monday = await dayOn(1)
    await saveDayNote(coach.id, monday.id, "  Elbows in  ", database)
    expect((await dayOn(1)).note).toBe("Elbows in")
    const { shareCode } = await setProgramShared(anna.id, programId, true, database)
    expect(JSON.stringify(await loadSharedProgram(shareCode!, database))).not.toContain("Elbows in")
  })
})

describe("several exercises at once", () => {
  it("copies one to several days and leaves a day that already has it", async () => {
    const monday = await dayOn(1)
    const answer = await copyExerciseToDays(anna.id, monday.exercises[0].id, [5, 6], database)
    // Friday repeats Monday's workout.
    expect(answer).toEqual({ done: [6], kept: [5] })
    expect((await dayOn(6)).exercises).toHaveLength(1)
  })

  it("changes sets and rest on all of them", async () => {
    const rows = (await dayOn(1)).exercises
    await changeDayExercises(anna.id, rows.map((row) => row.id), { sets: 2, restSeconds: 45 }, database)
    for (const row of (await dayOn(1)).exercises) expect(row).toMatchObject({ sets: 2, restSeconds: 45 })
  })

  it("adds several to a day, and takes several off", async () => {
    const [squat, bench] = [await exercise("back-squat"), await exercise("bench-press")]
    const input = { sets: 3, reps: 8, weightKg: 40, restSeconds: 90 }
    const added = await addDayExercises(
      anna.id, programId, 4,
      [{ exerciseId: squat.id, ...input }, { exerciseId: bench.id, ...input }],
      database
    )
    expect(added).toMatchObject({ madeDay: true })
    expect((await dayOn(4)).exercises).toHaveLength(2)
    await removeDayExercises(anna.id, added.ids, database)
    expect((await dayOn(4)).exercises).toHaveLength(0)
  })

  it("changes nothing at all when one of them isn't hers", async () => {
    const mine = (await dayOn(1)).exercises[0]
    const other = (await createProgram(stranger.id, stranger.id, { name: "Other", routineType: "strength" }, database)).id
    await applyTemplate(stranger.id, other, "five-by-five", database)
    const theirs = (await loadWeek(other, database))[0].exercises[0]
    await expect(changeDayExercises(anna.id, [mine.id, theirs.id], { sets: 9 }, database)).rejects.toThrow()
    expect((await dayOn(1)).exercises[0].sets).toBe(mine.sets)
  })

  it("leaves a hold's seconds alone when the reps change, and opens a move's range to fit", async () => {
    const moves = (await createProgram(anna.id, anna.id, { name: "Bars", routineType: "calisthenics" }, database)).id
    const all = [...(await builtInBySlug(database)).values()].filter((row) => row.routineType === "calisthenics")
    const hold = all.find((row) => row.isTimed)!
    const move = all.find((row) => !row.isTimed)!
    const { ids } = await addDayExercises(
      anna.id, moves, 1,
      [hold, move].map((row) => ({ exerciseId: row.id, sets: 3, reps: 10, repsMin: 8, repsMax: 12, weightKg: 0, restSeconds: 60 })),
      database
    )
    expect(await changeDayExercises(anna.id, ids, { reps: 20 }, database)).toEqual({ held: 1 })
    const rows = (await loadWeek(moves, database))[0].exercises
    expect(rows.find((row) => row.exerciseId === hold.id)!.reps).toBe(10)
    expect(rows.find((row) => row.exerciseId === move.id)).toMatchObject({ reps: 20, repsMin: 8, repsMax: 20 })
  })
})

describe("Ideas", () => {
  it("keeps both of two changes made at once", async () => {
    const { ids } = await addIdeas(
      anna.id, programId, [{ exerciseId: (await exercise("bench-press")).id, sets: 3, reps: 5, weightKg: 60, restSeconds: 90 }], database
    )
    await Promise.all([updateIdea(anna.id, ids[0], { sets: 4 }, database), updateIdea(anna.id, ids[0], { reps: 10 }, database)])
    expect((await listIdeas(programId, database))[0]).toMatchObject({ sets: 4, reps: 10 })
  })

  it("keeps the numbers on the way in and back out to a day", async () => {
    const monday = await dayOn(1)
    const { id, exerciseId, sets, reps, weightKg, restSeconds } = monday.exercises[0]
    const numbers = { exerciseId, sets, reps, weightKg, restSeconds }
    const { ids } = await moveToIdeas(anna.id, [id], null, database)
    expect(await listIdeas(programId, database)).toMatchObject([numbers])
    expect((await dayOn(1)).exercises.map((row) => row.id)).not.toContain(id)
    await moveIdeas(anna.id, ids, { weekday: 1 }, database)
    expect(await listIdeas(programId, database)).toEqual([])
    expect((await dayOn(1)).exercises).toEqual(expect.arrayContaining([expect.objectContaining(numbers)]))
  })

  it("keeps the order, takes changes, and never reaches a workout, the calendar or the shared page", async () => {
    const [curl, squat] = [await exercise("back-squat"), await exercise("bench-press")]
    const input = { sets: 3, reps: 8, weightKg: 20, restSeconds: 60 }
    const { ids } = await addIdeas(anna.id, programId, [{ exerciseId: curl.id, ...input }, { exerciseId: squat.id, ...input }], database)
    await moveIdeas(anna.id, [ids[1]], { ideas: true, beforeId: ids[0] }, database)
    expect((await listIdeas(programId, database)).map((idea) => idea.id)).toEqual([ids[1], ids[0]])
    await updateIdea(coach.id, ids[0], { sets: 5 }, database)
    expect((await listIdeas(programId, database))[1].sets).toBe(5)
    await expect(updateIdea(stranger.id, ids[0], { sets: 1 }, database)).rejects.toThrow(FITNESS_ERRORS.programNotFound)

    const monday = await dayOn(1)
    const { id } = await startWorkout(anna.id, { from: "day", dayId: monday.id }, database)
    const sets = await database.select().from(fitnessWorkoutSets).where(eq(fitnessWorkoutSets.workoutId, id))
    expect(new Set(sets.map((set) => set.exerciseId))).toEqual(new Set(monday.exercises.map((row) => row.exerciseId)))
    const { shareCode } = await setProgramShared(anna.id, programId, true, database)
    const shared = await loadSharedProgram(shareCode!, database)
    expect(shared!.days.flatMap((day) => day.exercises)).toHaveLength((await week()).flatMap((day) => day.exercises).length)
  })
})
