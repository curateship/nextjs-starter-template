import type { PGlite } from "@electric-sql/pglite"
import sharp from "sharp"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { FITNESS_ERRORS } from "@/lib/fitness/errors"
import type { CustomShellDb } from "@/server/db"
import {
  builtInBySlug,
  createExercise,
  deleteExercise,
  deleteExercises,
  listExercises,
  changeExerciseValue,
} from "@/server/fitness/exercises"
import {
  createPhotoSession,
  listPhotoSessions,
  photoKeyFor,
  savePhoto,
  smallPhotoKeyFor,
  swapPhotos,
  updatePhotoSession,
} from "@/server/fitness/photos"
import { loadLiftHistory, loadRecords, loadRecordTimeline, loadWeeklySets, loadWeighIns, saveWeighIn } from "@/server/fitness/progress"
import { fitnessCoachClients } from "@/server/fitness/schema"
import {
  addExerciseToWorkout,
  finishWorkout,
  loadWorkout,
  saveSet,
  startWorkout,
} from "@/server/fitness/workouts"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"

let client: PGlite
let database: CustomShellDb
let anna: CustomShellUser
let ben: CustomShellUser

beforeEach(async () => {
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  anna = await insertUser(database, { name: "Anna", email: "anna@example.test" })
  ben = await insertUser(database, { name: "Ben", email: "ben@example.test" })
})

afterEach(async () => {
  await client.close()
})

const photoInput = (day: string, bodyweightKg: number | null = null) => ({
  day,
  bodyweightKg,
  chestCm: null,
  waistCm: null,
  hipsCm: null,
  armCm: null,
  thighCm: null,
  note: "",
})

/** A fake bucket that remembers what was put and removed. */
function fakeStorage() {
  const stored = new Map<string, string>()
  const bytes = new Map<string, Uint8Array>()
  const removed: string[] = []
  const storage = {
    put: async (path: string, data: Uint8Array, mimeType: string) => {
      stored.set(path, mimeType)
      bytes.set(path, data)
    },
    remove: async (path: string) => {
      removed.push(path)
    },
    read: async (path: string) => bytes.get(path)!,
  }
  return { storage, stored, bytes, removed }
}

async function benchDay(sets: { weightKg: number; reps: number }[]) {
  const lifts = await builtInBySlug(database)
  const bench = lifts.get("bench-press")!
  const { id } = await startWorkout(anna.id, { from: "empty" }, database)
  await addExerciseToWorkout(anna.id, id, bench.id, database)
  const workout = await loadWorkout(anna.id, id, database)
  const rows = workout.exercises[0].sets
  for (const [index, set] of sets.entries()) {
    await saveSet(anna.id, rows[index].id, { weightKg: set.weightKg, reps: set.reps, done: true }, database)
  }
  await finishWorkout(anna.id, id, { effort: null, note: "" }, database)
  return bench.id
}

describe("weigh-ins", () => {
  it("keeps one weigh-in a day and averages the seven days ending on each", async () => {
    await saveWeighIn(anna.id, { day: "2099-01-01", weightKg: 80 }, database)
    await saveWeighIn(anna.id, { day: "2099-01-02", weightKg: 83 }, database)
    await saveWeighIn(anna.id, { day: "2099-01-02", weightKg: 82 }, database)
    const trend = await loadWeighIns(anna.id, anna.id, database)
    expect(trend).toEqual([
      { day: "2099-01-01", weightKg: 80, averageKg: 80, photoDayId: null },
      { day: "2099-01-02", weightKg: 82, averageKg: 81, photoDayId: null },
    ])
  })

  it("refuses someone else's weigh-ins", async () => {
    await expect(loadWeighIns(ben.id, anna.id, database)).rejects.toThrow(FITNESS_ERRORS.workoutNotFound)
  })
})

describe("one bodyweight", () => {
  it("has a photo day's weight too, and the weigh-in wins on the same day", async () => {
    await saveWeighIn(anna.id, { day: "2026-10-01", weightKg: 80 }, database)
    const same = await createPhotoSession(anna.id, photoInput("2026-10-01", 90), database)
    const later = await createPhotoSession(anna.id, photoInput("2026-10-08", 79), database)
    const weights = await loadWeighIns(anna.id, anna.id, database)
    expect(weights.map(({ day, weightKg, photoDayId }) => ({ day, weightKg, photoDayId }))).toEqual([
      { day: "2026-10-01", weightKg: 80, photoDayId: null },
      { day: "2026-10-08", weightKg: 79, photoDayId: later.id },
    ])
    expect(weights.some((entry) => entry.photoDayId === same.id)).toBe(false)
  })

  it("leaves photo days out for a coach without leave to see photos", async () => {
    await createPhotoSession(anna.id, photoInput("2026-10-08", 79), database)
    await database.insert(fitnessCoachClients).values({
      coachUserId: ben.id,
      clientUserId: anna.id,
      photosAllowed: false,
      acceptedAt: new Date(),
      createdAt: new Date(),
    })
    expect(await loadWeighIns(ben.id, anna.id, database)).toEqual([])
  })
})

describe("records", () => {
  it("names the workout a record was broken in, and the exercises behind a muscle's sets", async () => {
    await benchDay([{ weightKg: 60, reps: 5 }])
    expect(await loadRecordTimeline(anna.id, anna.id, database)).toEqual([])
    await benchDay([{ weightKg: 70, reps: 5 }])
    const [lift] = await loadRecords(anna.id, anna.id, database)
    const broken = await loadRecordTimeline(anna.id, anna.id, database)
    expect(broken.length).toBeGreaterThan(0)
    expect(new Set(broken.map((record) => record.workoutId))).toEqual(new Set([lift.lastWorkoutId]))
    const weeks = await loadWeeklySets(anna.id, anna.id, "all", database)
    expect(weeks).toHaveLength(1)
    expect(weeks[0].lifts).toEqual([{ exerciseId: lift.exerciseId, name: lift.name, muscle: "chest", sets: 2 }])
    expect(weeks[0].sets).toEqual({ chest: 2 })
  })

  it("reads each lift's best numbers from finished workouts", async () => {
    const benchId = await benchDay([
      { weightKg: 60, reps: 8 },
      { weightKg: 70, reps: 5 },
      { weightKg: 75, reps: 1 },
    ])
    const [record] = await loadRecords(anna.id, anna.id, database)
    expect(record.exerciseId).toBe(benchId)
    expect(record.heaviestKg).toBe(75)
    // 70 kg for 5 reps is about 81.7 kg, more than 75 kg once.
    expect(record.oneRepMaxKg).toBeCloseTo(81.67, 1)
    expect(record.mostReps).toBe(8)
    expect(record.sessions).toBe(1)
    const history = await loadLiftHistory(anna.id, anna.id, benchId, database)
    expect(history).toHaveLength(1)
    await expect(loadRecords(ben.id, anna.id, database)).rejects.toThrow(FITNESS_ERRORS.workoutNotFound)
  })
})

// The first bytes of a real JPEG and PNG: the server reads a photo's type from them.
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

describe("before and after photos", () => {
  async function photoDay() {
    const { storage, stored, removed } = fakeStorage()
    const session = await createPhotoSession(
      anna.id,
      {
        day: "2099-01-01",
        bodyweightKg: 80,
        chestCm: null,
        waistCm: 84,
        hipsCm: null,
        armCm: null,
        thighCm: null,
        note: "",
      },
      database
    )
    const saved = await savePhoto(
      anna.id,
      { sessionId: session.id, slot: "front", mimeType: "image/jpeg", data: JPEG },
      database,
      storage
    )
    return { session: saved, stored, removed, storage }
  }

  it("keeps the storage key on the server and hands out the private address", async () => {
    const { session, stored } = await photoDay()
    const [key] = [...stored.keys()]
    expect(key.startsWith(`fitness-photos/${anna.id}/`)).toBe(true)
    expect(session.photos.front?.startsWith(`/api/fitness/photos/${session.id}/front`)).toBe(true)
    expect(JSON.stringify(session)).not.toContain(key)
    expect(await photoKeyFor(anna.id, session.id, "front", database)).toBe(key)
  })

  it("refuses a stranger, and a coach until the client accepts and switches photos on", async () => {
    const { session } = await photoDay()
    await expect(listPhotoSessions(ben.id, anna.id, database)).rejects.toThrow(FITNESS_ERRORS.photoNotFound)
    expect(await photoKeyFor(ben.id, session.id, "front", database)).toBeNull()

    // Asked but not yet answered, with photos on: still nothing.
    await database.insert(fitnessCoachClients).values({
      coachUserId: ben.id,
      clientUserId: anna.id,
      photosAllowed: true,
      acceptedAt: null,
      createdAt: new Date(),
    })
    expect(await photoKeyFor(ben.id, session.id, "front", database)).toBeNull()

    // Accepted, photos off: still nothing.
    await database.execute(
      `update fitness_coach_clients set accepted_at = now(), photos_allowed = false where coach_user_id = '${ben.id}'` as never
    )
    expect(await photoKeyFor(ben.id, session.id, "front", database)).toBeNull()

    // Accepted and switched on.
    await database.execute(
      `update fitness_coach_clients set photos_allowed = true where coach_user_id = '${ben.id}'` as never
    )
    expect(await photoKeyFor(ben.id, session.id, "front", database)).not.toBeNull()
    expect(await listPhotoSessions(ben.id, anna.id, database)).toHaveLength(1)
  })

  it("cuts a small upright copy once, behind the same check as the photo", async () => {
    const { storage, stored, bytes, removed } = fakeStorage()
    const session = await createPhotoSession(anna.id, photoInput("2026-10-01"), database)
    // A phone held upright saves the photo on its side, with a note of which way is up.
    const sideways = await sharp({ create: { width: 1200, height: 900, channels: 3, background: "red" } })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer()
    await savePhoto(anna.id, { sessionId: session.id, slot: "front", mimeType: "image/jpeg", data: new Uint8Array(sideways) }, database, storage)
    const whole = await photoKeyFor(anna.id, session.id, "front", database)

    expect(await smallPhotoKeyFor(ben.id, session.id, "front", database, storage)).toBeNull()
    expect(stored.size).toBe(1)
    const [small, again] = await Promise.all([
      smallPhotoKeyFor(anna.id, session.id, "front", database, storage),
      smallPhotoKeyFor(anna.id, session.id, "front", database, storage),
    ])
    expect(small).not.toBe(whole)
    expect(again).toBe(small)
    expect(await smallPhotoKeyFor(anna.id, session.id, "front", database, storage)).toBe(small)
    expect(stored.size).toBe(2)
    expect(await sharp(bytes.get(small!)!).metadata()).toMatchObject({ width: 480, height: 640, format: "webp" })

    // A coach whose photos are off gets nothing either.
    await database.insert(fitnessCoachClients).values({
      coachUserId: ben.id,
      clientUserId: anna.id,
      photosAllowed: false,
      acceptedAt: new Date(),
      createdAt: new Date(),
    })
    expect(await smallPhotoKeyFor(ben.id, session.id, "front", database, storage)).toBeNull()

    // Replacing the photo takes both files with it.
    await savePhoto(anna.id, { sessionId: session.id, slot: "front", mimeType: "image/png", data: PNG }, database, storage)
    expect(new Set(removed)).toEqual(new Set([whole, small]))
  })

  it("serves a photo it can't cut as it is, and doesn't try again", async () => {
    const { session, storage } = await photoDay()
    let reads = 0
    const broken = { ...storage, read: async () => ((reads += 1), new Uint8Array([0xff, 0xd8, 0xff])) }
    const whole = await photoKeyFor(anna.id, session.id, "front", database)
    expect(await smallPhotoKeyFor(anna.id, session.id, "front", database, broken)).toBe(whole)
    expect(await smallPhotoKeyFor(anna.id, session.id, "front", database, broken)).toBe(whole)
    expect(reads).toBe(1)
  })

  it("swaps two of a day's photos, and only its owner can", async () => {
    const { session, storage } = await photoDay()
    await savePhoto(anna.id, { sessionId: session.id, slot: "side", mimeType: "image/png", data: PNG }, database, storage)
    const keys = async () => [await photoKeyFor(anna.id, session.id, "front", database), await photoKeyFor(anna.id, session.id, "side", database)]
    const [front, side] = await keys()
    await swapPhotos(anna.id, session.id, "front", "side", database)
    expect(await keys()).toEqual([side, front])
    await expect(swapPhotos(ben.id, session.id, "front", "side", database)).rejects.toThrow(FITNESS_ERRORS.photoNotFound)
  })

  it("refuses an upload whose place was swapped meanwhile, and no photo is lost", async () => {
    const { session, stored, removed, storage } = await photoDay()
    await savePhoto(anna.id, { sessionId: session.id, slot: "side", mimeType: "image/png", data: PNG }, database, storage)
    const before = new Set(stored.keys())
    // The swap lands while the new front is on its way to storage.
    const slow = {
      ...storage,
      put: async (...file: Parameters<typeof storage.put>) => {
        await storage.put(...file)
        await swapPhotos(anna.id, session.id, "side", "front", database)
      },
    }
    await expect(
      savePhoto(anna.id, { sessionId: session.id, slot: "front", mimeType: "image/jpeg", data: JPEG }, database, slow)
    ).rejects.toThrow(FITNESS_ERRORS.photoPlaceChanged)
    // Only the refused upload leaves storage.
    expect(removed).toEqual([...stored.keys()].filter((key) => !before.has(key)))
    for (const slot of ["front", "side"] as const) expect(before).toContain(await photoKeyFor(anna.id, session.id, slot, database))
  })

  it("keeps one photo day a date", async () => {
    const first = await createPhotoSession(anna.id, photoInput("2026-10-01"), database)
    await expect(createPhotoSession(anna.id, photoInput("2026-10-01"), database)).rejects.toThrow(FITNESS_ERRORS.photoDayTaken)
    const second = await createPhotoSession(anna.id, photoInput("2026-10-02"), database)
    await expect(updatePhotoSession(anna.id, second.id, { day: "2026-10-01" }, database)).rejects.toThrow(FITNESS_ERRORS.photoDayTaken)
    expect((await updatePhotoSession(anna.id, first.id, { day: "2026-10-01", note: "kept" }, database)).note).toBe("kept")
    // Somebody else's day is their own.
    await createPhotoSession(ben.id, photoInput("2026-10-01"), database)
  })

  it("refuses a file that isn't a photo, and one that's too big", async () => {
    const { session } = await photoDay()
    const { storage, stored } = fakeStorage()
    // A page dressed up as a photo: the browser said JPEG, the bytes say otherwise.
    const page = new TextEncoder().encode("<html><script>alert(1)</script></html>")
    await expect(
      savePhoto(anna.id, { sessionId: session.id, slot: "side", mimeType: "image/jpeg", data: page }, database, storage)
    ).rejects.toThrow(FITNESS_ERRORS.photoType)
    // A real PNG the browser called a JPEG is stored, and served, as a PNG.
    await savePhoto(anna.id, { sessionId: session.id, slot: "side", mimeType: "image/jpeg", data: PNG }, database, storage)
    expect([...stored.values()]).toEqual(["image/png"])
    await expect(
      savePhoto(anna.id, { sessionId: session.id, slot: "side", mimeType: "application/pdf", data: new Uint8Array(1) }, database, storage)
    ).rejects.toThrow(FITNESS_ERRORS.photoType)
    await expect(
      savePhoto(
        anna.id,
        { sessionId: session.id, slot: "side", mimeType: "image/png", data: new Uint8Array(16 * 1024 * 1024) },
        database,
        storage
      )
    ).rejects.toThrow(FITNESS_ERRORS.photoTooBig)
    await expect(
      savePhoto(ben.id, { sessionId: session.id, slot: "side", mimeType: "image/png", data: PNG }, database, storage)
    ).rejects.toThrow(FITNESS_ERRORS.photoNotFound)
  })
})

describe("exercise library", () => {
  const own = {
    name: "Cable hug",
    routineType: "strength",
    muscles: ["chest" as const],
    equipment: ["cable" as const],
    movement: "isolation" as const,
    isBodyweight: false,
    isTimed: false,
    pictureUrl: null,
  }

  it("makes, changes and deletes a lift of your own", async () => {
    const made = await createExercise(anna.id, own, database)
    expect(made).toMatchObject({ name: "Cable hug", builtIn: false })
    await changeExerciseValue(anna.id, made.id, { name: "Cable crossover hug" }, database)
    expect((await listExercises(anna.id, database)).find((each) => each.id === made.id)?.name).toBe("Cable crossover hug")
    await expect(changeExerciseValue(ben.id, made.id, { name: "Mine" }, database)).rejects.toThrow(FITNESS_ERRORS.exerciseNotFound)
    await deleteExercise(anna.id, made.id, database)
    await expect(deleteExercise(anna.id, made.id, database)).rejects.toThrow(FITNESS_ERRORS.exerciseNotFound)
  })

  it("refuses to change a built-in lift or delete one with logged sets", async () => {
    const lifts = await builtInBySlug(database)
    await expect(changeExerciseValue(anna.id, lifts.get("deadlift")!.id, { name: "Mine" }, database)).rejects.toThrow(
      FITNESS_ERRORS.builtInExercise
    )
    const made = await createExercise(anna.id, own, database)
    const { id } = await startWorkout(anna.id, { from: "empty" }, database)
    await addExerciseToWorkout(anna.id, id, made.id, database)
    await expect(deleteExercise(anna.id, made.id, database)).rejects.toThrow(FITNESS_ERRORS.exerciseHasSets)
  })

  it("deletes several at once and keeps the ones it can't delete", async () => {
    const lifts = await builtInBySlug(database)
    const first = await createExercise(anna.id, own, database)
    const second = await createExercise(anna.id, { ...own, name: "Cable fly two" }, database)
    const logged = await createExercise(anna.id, { ...own, name: "Logged lift" }, database)
    const { id } = await startWorkout(anna.id, { from: "empty" }, database)
    await addExerciseToWorkout(anna.id, id, logged.id, database)
    const result = await deleteExercises(
      anna.id,
      [first.id, second.id, logged.id, lifts.get("deadlift")!.id],
      database
    )
    expect(result.done).toEqual([first.id, second.id])
    expect(result.kept).toEqual([logged.id, lifts.get("deadlift")!.id])
  })

  it("lists only one routine type's lifts when asked", async () => {
    await createExercise(anna.id, own, database)
    const strength = await listExercises(anna.id, database, "strength")
    expect(strength.length).toBeGreaterThan(100)
    expect(strength.every((exercise) => exercise.routineType === "strength")).toBe(true)
    const calisthenics = await listExercises(anna.id, database, "calisthenics")
    expect(calisthenics.map((exercise) => exercise.name)).toContain("Knee push-up")
    expect(calisthenics.every((exercise) => exercise.routineType === "calisthenics")).toBe(true)
    expect(await listExercises(anna.id, database, "running")).toEqual([])
  })
})
