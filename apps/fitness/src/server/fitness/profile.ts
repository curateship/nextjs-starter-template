import { randomBytes } from "node:crypto"

import { eq } from "drizzle-orm"

import { ownUnitsSchema, tidyPlates, type OwnUnits } from "@/lib/fitness/app-settings"
import type { WeightUnit } from "@/lib/fitness/weights"
import { now } from "@/server/auth/security"
import { db } from "@/server/db"
import type { FitnessDb } from "@/server/fitness/access"
import { loadAppSettings } from "@/server/fitness/app-settings"
import { fitnessProfiles } from "@/server/fitness/schema"

type FitnessProfile = typeof fitnessProfiles.$inferSelect

/**
 * Everything a screen needs to draw a person's numbers: their own units,
 * plates and goal, the app-wide answers every account shares, their own clock
 * and whether their calendar feed is on. The feed's secret never leaves the server.
 */
export type FitnessPreferences = {
  unit: WeightUnit
  stepKg: number
  barKg: number
  platesKg: number[]
  warmupsOn: boolean
  weeklyGoal: number
  sex: "male" | "female" | null
  remindersOn: boolean
  reminderTime: string
  reminderChannel: "bell" | "email" | "both"
  missedNudgeOn: boolean
  timeZone: string
  calendarFeedOn: boolean
}

/** A person's own row, made the first time anything asks for it. */
export async function profileFor(userId: string, database: FitnessDb = db): Promise<FitnessProfile> {
  const at = now()
  await database
    .insert(fitnessProfiles)
    .values({ userId, timeZone: "UTC", calendarToken: null, createdAt: at, updatedAt: at })
    .onConflictDoNothing()
  const [profile] = await database.select().from(fitnessProfiles).where(eq(fitnessProfiles.userId, userId)).limit(1)
  return profile
}

/**
 * The person's own units, plates and weekly goal. A new account's are empty
 * until this first read copies the app-wide answers in, so a later change by
 * the site admin moves nobody's numbers.
 */
export async function ownUnitsFor(userId: string, database: FitnessDb = db): Promise<OwnUnits> {
  const profile = await profileFor(userId, database)
  const held = { unit: profile.unit, stepKg: profile.stepKg, barKg: profile.barKg, platesKg: profile.platesKg, weeklyGoal: profile.weeklyGoal }
  const whole = ownUnitsSchema.safeParse(held)
  if (whole.success) return whole.data
  const { units, workouts } = await loadAppSettings(database)
  const filled = ownUnitsSchema.parse({
    unit: held.unit ?? units.unit,
    stepKg: held.stepKg ?? units.stepKg,
    barKg: held.barKg ?? units.barKg,
    platesKg: held.platesKg?.length ? held.platesKg : units.platesKg,
    weeklyGoal: held.weeklyGoal ?? workouts.weeklyGoal,
  })
  await database.update(fitnessProfiles).set(filled).where(eq(fitnessProfiles.userId, userId))
  return filled
}

/** Saves some of the person's own units. Nobody else's numbers move. */
export async function saveOwnUnits(userId: string, change: Partial<OwnUnits>, database: FitnessDb = db): Promise<OwnUnits> {
  const next = ownUnitsSchema.parse({ ...(await ownUnitsFor(userId, database)), ...change })
  const stored = { ...next, platesKg: tidyPlates(next.platesKg) }
  // Only what changed is written, so two quick changes both stay.
  const written = Object.fromEntries(Object.keys(change).map((key) => [key, stored[key as keyof OwnUnits]]))
  await database
    .update(fitnessProfiles)
    .set({ ...written, updatedAt: now() })
    .where(eq(fitnessProfiles.userId, userId))
  return stored
}

/** The numbers of the person who lifts: rounding, plates, the weight rules and the weekly goal always use these. */
export async function preferencesFor(userId: string, database: FitnessDb = db): Promise<FitnessPreferences> {
  const own = await ownUnitsFor(userId, database)
  const [profile, { workouts, reminders }] = await Promise.all([profileFor(userId, database), loadAppSettings(database)])
  return {
    ...own,
    warmupsOn: workouts.warmupsOn,
    sex: workouts.sex,
    remindersOn: reminders.remindersOn,
    reminderTime: reminders.time,
    reminderChannel: reminders.channel,
    missedNudgeOn: reminders.nudgeOn,
    timeZone: profile.timeZone,
    calendarFeedOn: Boolean(profile.calendarToken),
  }
}

/**
 * What a dashboard draws with: the numbers of the person who lifts, in kg or
 * pounds as the reader picked. A coach who uses pounds reads a client's 60 kg
 * as 132.3 lb, and the client's plates still decide what it rounds to.
 */
export async function screenPreferencesFor(readerId: string, personId: string, database: FitnessDb = db) {
  const person = await preferencesFor(personId, database)
  return readerId === personId ? person : { ...person, unit: (await ownUnitsFor(readerId, database)).unit }
}

/**
 * The person's time zone, which only their browser knows. Saved when the
 * browser's own differs, so "today", the calendar and reminders run on their
 * clock. Not a setting anybody types.
 */
export async function saveTimeZone(userId: string, timeZone: string, database: FitnessDb = db) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone })
  } catch {
    return
  }
  await profileFor(userId, database)
  await database
    .update(fitnessProfiles)
    .set({ timeZone, updatedAt: now() })
    .where(eq(fitnessProfiles.userId, userId))
}

/**
 * Turns the calendar feed on with a fresh secret, or makes a new one so the
 * old address stops working. Returns the secret for the address.
 */
export async function resetCalendarToken(userId: string, database: FitnessDb = db) {
  await profileFor(userId, database)
  const token = randomBytes(24).toString("hex")
  await database
    .update(fitnessProfiles)
    .set({ calendarToken: token, updatedAt: now() })
    .where(eq(fitnessProfiles.userId, userId))
  return token
}

export async function turnCalendarFeedOff(userId: string, database: FitnessDb = db) {
  await database
    .update(fitnessProfiles)
    .set({ calendarToken: null, updatedAt: now() })
    .where(eq(fitnessProfiles.userId, userId))
}

export async function calendarTokenFor(userId: string, database: FitnessDb = db) {
  return (await profileFor(userId, database)).calendarToken
}
