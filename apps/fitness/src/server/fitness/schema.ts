import { sql } from "drizzle-orm"
import {
  boolean,
  date,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core"

import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import type { HistoryFilters } from "@/lib/fitness/history-filters"
import type { FitnessNoticeKind } from "@/lib/fitness/notices"
import type { WeightUnit } from "@/lib/fitness/weights"
import { customShellNotifications, customShellUsers } from "@/server/schema"

/**
 * Fitness's own tables, kept apart from the shell's `src/server/schema.ts` on
 * purpose: that file belongs to the shell and editing it would fork this app
 * off future shell merges. The SQL that creates them is
 * `drizzle/0096_fitness_strength_training.sql`; this file only describes them
 * to the query builder. Every weight is kilograms.
 */

const userRef = () => customShellUsers.id
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull()
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull()
const day = (name: string) => date(name, { mode: "string" })

/**
 * A person's own clock, calendar feed secret, units, plates and weekly goal
 * (`drizzle/0130_fitness_board_bin_and_own_units.sql`). The units are empty
 * only until the first read copies the app-wide answer in. Warm-ups, the "sex"
 * answer and reminders stay app-wide (`fitnessAppSettings`).
 */
export const fitnessProfiles = pgTable("fitness_profiles", {
  userId: varchar("user_id", { length: 36 })
    .primaryKey()
    .references(userRef, { onDelete: "cascade" }),
  timeZone: text("time_zone").notNull(),
  calendarToken: varchar("calendar_token", { length: 64 }),
  /** The person's own target bodyweight, drawn on the Bodyweight chart (`drizzle/0101_fitness_twelve_features.sql`). */
  targetWeightKg: doublePrecision("target_weight_kg"),
  /** When the last "Time for a photo day" went out. */
  photoNudgedAt: timestamp("photo_nudged_at", { withTimezone: true }),
  /** The Monday of the week the weekly check-in was last asked for. */
  checkInAskedFor: day("check_in_asked_for"),
  unit: varchar("unit", { length: 2 }).$type<WeightUnit>(),
  stepKg: doublePrecision("step_kg"),
  barKg: doublePrecision("bar_kg"),
  platesKg: doublePrecision("plates_kg").array(),
  weeklyGoal: smallint("weekly_goal"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

/**
 * Fitness's app-wide settings, one row per group (`units`, `workouts`,
 * `reminders`), edited by the site admin in the left ⋮ of Programs
 * (`drizzle/0097_fitness_programs_and_the_week.sql`).
 */
export const fitnessAppSettings = pgTable("fitness_app_settings", {
  key: varchar("key", { length: 40 }).primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: updatedAt(),
  updatedByUserId: varchar("updated_by_user_id", { length: 36 }).references(userRef, { onDelete: "set null" }),
})

export const fitnessPrograms = pgTable("fitness_programs", {
  id: varchar("id", { length: 36 }).primaryKey(),
  userId: varchar("user_id", { length: 36 })
    .notNull()
    .references(userRef, { onDelete: "cascade" }),
  name: varchar("name", { length: 80 }).notNull(),
  routineType: varchar("routine_type", { length: 32 }).notNull(),
  isActive: boolean("is_active").notNull(),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  builtByUserId: varchar("built_by_user_id", { length: 36 }).references(userRef, {
    onDelete: "set null",
  }),
  /** Pictures from the person's own uploads (`drizzle/0099_fitness_program_pictures.sql`). */
  bannerUrl: varchar("banner_url", { length: 2048 }),
  avatarUrl: varchar("avatar_url", { length: 2048 }),
  /** How many weeks the program runs from its start day. Null runs for good. */
  weeks: smallint("weeks"),
  /** The sample program: it is never the active one and isn't in the calendar feed. */
  sample: boolean("sample").notNull().default(false),
  /** In the Bin since; 30 days later it goes for good (`bin.ts`). */
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const fitnessStrengthSettings = pgTable("fitness_strength_settings", {
  programId: varchar("program_id", { length: 36 })
    .primaryKey()
    .references(() => fitnessPrograms.id, { onDelete: "cascade" }),
  startDay: day("start_day").notNull(),
  scheduledThrough: day("scheduled_through"),
  autoIncrease: boolean("auto_increase").notNull(),
  increaseKg: doublePrecision("increase_kg").notNull(),
  missesBeforeDrop: smallint("misses_before_drop").notNull(),
  dropPercent: smallint("drop_percent").notNull(),
  blockWeeks: smallint("block_weeks").notNull(),
  lightWeekPercent: smallint("light_week_percent").notNull(),
  shareSlug: varchar("share_slug", { length: 24 }),
})

export const fitnessExercises = pgTable("fitness_exercises", {
  id: varchar("id", { length: 36 }).primaryKey(),
  slug: varchar("slug", { length: 64 }),
  ownerUserId: varchar("owner_user_id", { length: 36 }).references(userRef, {
    onDelete: "cascade",
  }),
  name: varchar("name", { length: 80 }).notNull(),
  muscles: text("muscles").array().notNull(),
  equipment: text("equipment").array().notNull(),
  movement: varchar("movement", { length: 16 }).notNull(),
  /** The routine type the lift belongs to, such as `strength`. A program only offers its own type's lifts. */
  routineType: varchar("routine_type", { length: 32 }).notNull(),
  isBodyweight: boolean("is_bodyweight").notNull(),
  /** A hold such as a plank, logged in seconds kept in the set's `reps`. */
  isTimed: boolean("is_timed").notNull().default(false),
  pictureUrl: text("picture_url"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const fitnessBaselines = pgTable("fitness_baselines", {
  programId: varchar("program_id", { length: 36 })
    .primaryKey()
    .references(() => fitnessPrograms.id, { onDelete: "cascade" }),
  bodyweightKg: doublePrecision("bodyweight_kg"),
  heightCm: doublePrecision("height_cm"),
  chestCm: doublePrecision("chest_cm"),
  waistCm: doublePrecision("waist_cm"),
  hipsCm: doublePrecision("hips_cm"),
  armCm: doublePrecision("arm_cm"),
  thighCm: doublePrecision("thigh_cm"),
  goal: varchar("goal", { length: 16 }),
  experience: varchar("experience", { length: 16 }),
  equipment: text("equipment").array().notNull(),
  updatedAt: updatedAt(),
})

export const fitnessBaselineLifts = pgTable(
  "fitness_baseline_lifts",
  {
    programId: varchar("program_id", { length: 36 })
      .notNull()
      .references(() => fitnessPrograms.id, { onDelete: "cascade" }),
    exerciseId: varchar("exercise_id", { length: 36 })
      .notNull()
      .references(() => fitnessExercises.id, { onDelete: "cascade" }),
    weightKg: doublePrecision("weight_kg").notNull(),
    reps: smallint("reps").notNull(),
  },
  (table) => [primaryKey({ columns: [table.programId, table.exerciseId] })]
)

export const fitnessWeekDays = pgTable("fitness_week_days", {
  id: varchar("id", { length: 36 }).primaryKey(),
  programId: varchar("program_id", { length: 36 })
    .notNull()
    .references(() => fitnessPrograms.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 60 }).notNull(),
  /** 0 is Sunday, 6 is Saturday. A weekday with no row is a rest day. -1 only while two days swap. */
  weekday: smallint("weekday").notNull(),
  note: varchar("note", { length: 300 }).notNull().default(""),
})

export const fitnessDayExercises = pgTable("fitness_day_exercises", {
  id: varchar("id", { length: 36 }).primaryKey(),
  dayId: varchar("day_id", { length: 36 })
    .notNull()
    .references(() => fitnessWeekDays.id, { onDelete: "cascade" }),
  exerciseId: varchar("exercise_id", { length: 36 })
    .notNull()
    .references(() => fitnessExercises.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  sets: smallint("sets").notNull(),
  reps: smallint("reps").notNull(),
  weightKg: doublePrecision("weight_kg").notNull(),
  restSeconds: smallint("rest_seconds").notNull(),
  groupKey: varchar("group_key", { length: 36 }),
  missStreak: smallint("miss_streak").notNull(),
  /** Calisthenics: the move's rep range; `reps` is the target inside it. Null for a strength lift. */
  repsMin: smallint("reps_min"),
  repsMax: smallint("reps_max"),
  /** Calisthenics: good sessions in a row toward stepping up to the next version. */
  goodStreak: smallint("good_streak").notNull().default(0),
})

export const fitnessScheduledWorkouts = pgTable("fitness_scheduled_workouts", {
  id: varchar("id", { length: 36 }).primaryKey(),
  programId: varchar("program_id", { length: 36 })
    .notNull()
    .references(() => fitnessPrograms.id, { onDelete: "cascade" }),
  /** Null once its weekday became a rest day; the date's history stays (`drizzle/0098_fitness_calendar_keeps_history.sql`). */
  dayId: varchar("day_id", { length: 36 }).references(() => fitnessWeekDays.id, { onDelete: "set null" }),
  day: day("day").notNull(),
  status: varchar("status", { length: 8 }).$type<"planned" | "done">().notNull(),
  moved: boolean("moved").notNull(),
  /** The date a moved workout came from, so the week is never laid back onto it. */
  movedFrom: day("moved_from"),
  workoutId: varchar("workout_id", { length: 36 }),
  remindedAt: timestamp("reminded_at", { withTimezone: true }),
  nudgedAt: timestamp("nudged_at", { withTimezone: true }),
  /** Skipped on purpose: neither done nor missed. */
  skippedAt: timestamp("skipped_at", { withTimezone: true }),
  /** Stamped on each missed date of a run once the person's coaches were told. */
  coachNoticedAt: timestamp("coach_noticed_at", { withTimezone: true }),
  /** An extra on this one date, kept when the week is laid out again. */
  extra: boolean("extra").notNull().default(false),
  /** The date was made by logging a forgotten workout, so it goes when that workout does. */
  logged: boolean("logged").notNull().default(false),
  /** An extra's own name, since it may have no weekday behind it. */
  name: varchar("name", { length: 80 }),
})

export const fitnessPauses = pgTable("fitness_pauses", {
  id: varchar("id", { length: 36 }).primaryKey(),
  programId: varchar("program_id", { length: 36 })
    .notNull()
    .references(() => fitnessPrograms.id, { onDelete: "cascade" }),
  fromDay: day("from_day").notNull(),
  untilDay: day("until_day"),
  reason: varchar("reason", { length: 16 }).$type<"holiday" | "injury" | "other">().notNull(),
  createdAt: createdAt(),
})

export const fitnessWorkouts = pgTable("fitness_workouts", {
  id: varchar("id", { length: 36 }).primaryKey(),
  userId: varchar("user_id", { length: 36 })
    .notNull()
    .references(userRef, { onDelete: "cascade" }),
  programId: varchar("program_id", { length: 36 }).references(() => fitnessPrograms.id, {
    onDelete: "set null",
  }),
  dayId: varchar("day_id", { length: 36 }).references(() => fitnessWeekDays.id, {
    onDelete: "set null",
  }),
  scheduledId: varchar("scheduled_id", { length: 36 }).references(
    () => fitnessScheduledWorkouts.id,
    { onDelete: "set null" }
  ),
  name: varchar("name", { length: 80 }).notNull(),
  day: day("day").notNull(),
  source: varchar("source", { length: 8 })
    .$type<"day" | "empty" | "repeat" | "import">()
    .notNull(),
  lightWeek: boolean("light_week").notNull(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  effort: smallint("effort"),
  note: text("note").notNull(),
  importKey: varchar("import_key", { length: 160 }),
  /** In the Bin since. */
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  /** The calendar date it was on when it was binned, for Put back. Not always the day it was done. */
  hadDay: day("had_day"),
})

export const fitnessWorkoutSets = pgTable("fitness_workout_sets", {
  id: varchar("id", { length: 36 }).primaryKey(),
  workoutId: varchar("workout_id", { length: 36 })
    .notNull()
    .references(() => fitnessWorkouts.id, { onDelete: "cascade" }),
  exerciseId: varchar("exercise_id", { length: 36 })
    .notNull()
    .references(() => fitnessExercises.id, { onDelete: "restrict" }),
  dayExerciseId: varchar("day_exercise_id", { length: 36 }).references(
    () => fitnessDayExercises.id,
    { onDelete: "set null" }
  ),
  exercisePosition: smallint("exercise_position").notNull(),
  setNumber: smallint("set_number").notNull(),
  kind: varchar("kind", { length: 8 }).$type<"warmup" | "working">().notNull(),
  targetReps: smallint("target_reps"),
  targetWeightKg: doublePrecision("target_weight_kg"),
  weightKg: doublePrecision("weight_kg"),
  bodyweightKg: doublePrecision("bodyweight_kg"),
  reps: smallint("reps"),
  done: boolean("done").notNull(),
  groupKey: varchar("group_key", { length: 36 }),
  note: text("note").notNull(),
  updatedAt: updatedAt(),
})

export const fitnessWeighIns = pgTable(
  "fitness_weigh_ins",
  {
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(userRef, { onDelete: "cascade" }),
    day: day("day").notNull(),
    weightKg: doublePrecision("weight_kg").notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.day] })]
)

export const fitnessPhotoSessions = pgTable("fitness_photo_sessions", {
  id: varchar("id", { length: 36 }).primaryKey(),
  userId: varchar("user_id", { length: 36 })
    .notNull()
    .references(userRef, { onDelete: "cascade" }),
  day: day("day").notNull(),
  bodyweightKg: doublePrecision("bodyweight_kg"),
  chestCm: doublePrecision("chest_cm"),
  waistCm: doublePrecision("waist_cm"),
  hipsCm: doublePrecision("hips_cm"),
  armCm: doublePrecision("arm_cm"),
  thighCm: doublePrecision("thigh_cm"),
  frontKey: text("front_key"),
  sideKey: text("side_key"),
  backKey: text("back_key"),
  frontSmallKey: text("front_small_key"),
  sideSmallKey: text("side_small_key"),
  backSmallKey: text("back_small_key"),
  /** In the Bin since. */
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  note: text("note").notNull(),
  createdAt: createdAt(),
})

export const fitnessAvoidedExercises = pgTable(
  "fitness_avoided_exercises",
  {
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(userRef, { onDelete: "cascade" }),
    exerciseId: varchar("exercise_id", { length: 36 })
      .notNull()
      .references(() => fitnessExercises.id, { onDelete: "cascade" }),
    note: varchar("note", { length: 300 }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.exerciseId] })]
)

export const fitnessCoachClients = pgTable(
  "fitness_coach_clients",
  {
    coachUserId: varchar("coach_user_id", { length: 36 })
      .notNull()
      .references(userRef, { onDelete: "cascade" }),
    clientUserId: varchar("client_user_id", { length: 36 })
      .notNull()
      .references(userRef, { onDelete: "cascade" }),
    photosAllowed: boolean("photos_allowed").notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    /** When the coach last opened this client's check-ins. */
    checkInsSeenAt: timestamp("check_ins_seen_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.coachUserId, table.clientUserId] })]
)

export const fitnessNoticeLinks = pgTable("fitness_notice_links", {
  noticeId: varchar("notice_id", { length: 36 })
    .primaryKey()
    .references(() => customShellNotifications.id, { onDelete: "cascade" }),
  kind: varchar("kind", { length: 16 }).$type<FitnessNoticeKind>().notNull(),
  href: text("href").notNull(),
})

export const fitnessNavigationAdded = pgTable("fitness_navigation_added", {
  scope: varchar("scope", { length: 80 }).primaryKey(),
  addedAt: timestamp("added_at", { withTimezone: true }).notNull(),
})

/** A person's own named History filters on one program (`drizzle/0100_fitness_saved_views.sql`). */
export const fitnessSavedViews = pgTable("fitness_saved_views", {
  id: varchar("id", { length: 36 }).primaryKey(),
  userId: varchar("user_id", { length: 36 })
    .notNull()
    .references(userRef, { onDelete: "cascade" }),
  programId: varchar("program_id", { length: 36 })
    .notNull()
    .references(() => fitnessPrograms.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 60 }).notNull(),
  filters: jsonb("filters").$type<HistoryFilters>().notNull(),
  createdAt: createdAt(),
})

/** A coach's one-way note on a client's finished workout; a null position is the whole workout. */
export const fitnessCoachNotes = pgTable(
  "fitness_coach_notes",
  {
  id: varchar("id", { length: 36 }).primaryKey(),
  workoutId: varchar("workout_id", { length: 36 })
    .notNull()
    .references(() => fitnessWorkouts.id, { onDelete: "cascade" }),
  exercisePosition: smallint("exercise_position"),
  coachUserId: varchar("coach_user_id", { length: 36 })
    .notNull()
    .references(userRef, { onDelete: "cascade" }),
  text: varchar("text", { length: 1000 }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  },
  // One note per coach per place; the whole workout's place is the empty position.
  (table) => [
    uniqueIndex("ux_fitness_coach_notes_place").on(
      table.workoutId,
      table.coachUserId,
      sql`coalesce(${table.exercisePosition}, -1)`
    ),
  ]
)

/** A coached person's weekly check-in, one per week (its Monday). */
export const fitnessCheckIns = pgTable(
  "fitness_check_ins",
  {
  id: varchar("id", { length: 36 }).primaryKey(),
  userId: varchar("user_id", { length: 36 })
    .notNull()
    .references(userRef, { onDelete: "cascade" }),
  week: day("week").notNull(),
  sleep: smallint("sleep"),
  stress: smallint("stress"),
  training: smallint("training"),
  note: varchar("note", { length: 1000 }).notNull(),
  weighInDay: day("weigh_in_day"),
  sentAt: timestamp("sent_at", { withTimezone: true }).notNull(),
  },
  (table) => [uniqueIndex("ux_fitness_check_ins_week").on(table.userId, table.week)]
)

/** Calisthenics' own settings for one program. */
export const fitnessCalisthenicsSettings = pgTable("fitness_calisthenics_settings", {
  programId: varchar("program_id", { length: 36 })
    .primaryKey()
    .references(() => fitnessPrograms.id, { onDelete: "cascade" }),
  autoStepUp: boolean("auto_step_up").notNull(),
  sessionsToStep: smallint("sessions_to_step").notNull(),
})

/** The Board's Ideas column: exercises to try that aren't on a day. */
export const fitnessProgramIdeas = pgTable("fitness_program_ideas", {
  id: varchar("id", { length: 36 }).primaryKey(),
  programId: varchar("program_id", { length: 36 })
    .notNull()
    .references(() => fitnessPrograms.id, { onDelete: "cascade" }),
  exerciseId: varchar("exercise_id", { length: 36 })
    .notNull()
    .references(() => fitnessExercises.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  sets: smallint("sets").notNull(),
  reps: smallint("reps").notNull(),
  repsMin: smallint("reps_min"),
  repsMax: smallint("reps_max"),
  weightKg: doublePrecision("weight_kg").notNull(),
  restSeconds: smallint("rest_seconds").notNull(),
  createdAt: createdAt(),
})

/** A person's own notes on a program. A coach never reads them. */
export const fitnessProgramNotes = pgTable("fitness_program_notes", {
  id: varchar("id", { length: 36 }).primaryKey(),
  programId: varchar("program_id", { length: 36 })
    .notNull()
    .references(() => fitnessPrograms.id, { onDelete: "cascade" }),
  body: text("body").notNull(),
  pinnedAt: timestamp("pinned_at", { withTimezone: true }),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

/** A program's left page, one per person and program. The cover showing is the program's own `bannerUrl`. */
export const fitnessProgramPages = pgTable(
  "fitness_program_pages",
  {
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(userRef, { onDelete: "cascade" }),
    programId: varchar("program_id", { length: 36 })
      .notNull()
      .references(() => fitnessPrograms.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    coverImages: jsonb("cover_images").$type<string[]>().notNull(),
    locked: boolean("locked").notNull(),
    updatedAt: updatedAt(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.programId] })]
)

/** The Programs dashboard's left page, Overview's widgets and the Dashboards block's order, one per person. */
export const fitnessProgramsPages = pgTable("fitness_programs_pages", {
  userId: varchar("user_id", { length: 36 })
    .primaryKey()
    .references(userRef, { onDelete: "cascade" }),
  body: text("body").notNull(),
  coverUrl: text("cover_url"),
  coverImages: jsonb("cover_images").$type<string[]>().notNull(),
  locked: boolean("locked").notNull(),
  widgets: jsonb("widgets").$type<WidgetLayout>(),
  sections: jsonb("sections").$type<{ hidden?: string[]; order?: string[] }>().notNull(),
  updatedAt: updatedAt(),
})

/** Who was given the sample program, so a deleted one never comes back by itself. */
export const fitnessSampleGiven = pgTable("fitness_sample_given", {
  userId: varchar("user_id", { length: 36 })
    .primaryKey()
    .references(userRef, { onDelete: "cascade" }),
  givenAt: timestamp("given_at", { withTimezone: true }).notNull(),
})
