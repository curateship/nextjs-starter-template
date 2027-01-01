-- Fitness matches the 3 panel design (Tyler, 1 Jan 2027;
-- workspace/tasks/Program dashboard/02-match-the-3-panel-design.md, Part 2).
-- It only adds: the release before this one keeps working while it runs, so
-- every new column is empty or has a default.

-- The Bin. A deleted program, workout or photo day waits here for 30 days.
ALTER TABLE "fitness_programs" ADD COLUMN IF NOT EXISTS "deleted_at" timestamptz;
ALTER TABLE "fitness_workouts" ADD COLUMN IF NOT EXISTS "deleted_at" timestamptz;
ALTER TABLE "fitness_photo_sessions" ADD COLUMN IF NOT EXISTS "deleted_at" timestamptz;
CREATE INDEX IF NOT EXISTS "ix_fitness_programs_deleted" ON "fitness_programs" ("deleted_at") WHERE "deleted_at" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "ix_fitness_workouts_deleted" ON "fitness_workouts" ("deleted_at") WHERE "deleted_at" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "ix_fitness_photo_sessions_deleted" ON "fitness_photo_sessions" ("deleted_at") WHERE "deleted_at" IS NOT NULL;
-- The calendar date a binned workout was on, which Put back links again. It is
-- not always the day it was done: Monday's can be trained on Saturday.
ALTER TABLE "fitness_workouts" ADD COLUMN IF NOT EXISTS "had_day" date;

-- A note on a weekday's workout.
ALTER TABLE "fitness_week_days" ADD COLUMN IF NOT EXISTS "note" varchar(300) NOT NULL DEFAULT '';
-- Two weekdays that swap trade places through -1, because a weekday holds one workout.
ALTER TABLE "fitness_week_days" DROP CONSTRAINT IF EXISTS "fitness_week_days_weekday";
ALTER TABLE "fitness_week_days"
  ADD CONSTRAINT "fitness_week_days_weekday" CHECK ("weekday" BETWEEN -1 AND 6);

-- An extra workout on one date, kept when the week is laid out again. `logged`
-- marks a date that logging a forgotten workout made, which goes with it.
ALTER TABLE "fitness_scheduled_workouts" ADD COLUMN IF NOT EXISTS "extra" boolean NOT NULL DEFAULT false;
ALTER TABLE "fitness_scheduled_workouts" ADD COLUMN IF NOT EXISTS "logged" boolean NOT NULL DEFAULT false;
ALTER TABLE "fitness_scheduled_workouts" ADD COLUMN IF NOT EXISTS "name" varchar(80);

-- The Board's Ideas column: exercises to try that aren't on a day.
CREATE TABLE IF NOT EXISTS "fitness_program_ideas" (
  "id" varchar(36) PRIMARY KEY,
  "program_id" varchar(36) NOT NULL REFERENCES "fitness_programs" ("id") ON DELETE CASCADE,
  "exercise_id" varchar(36) NOT NULL REFERENCES "fitness_exercises" ("id") ON DELETE CASCADE,
  "position" integer NOT NULL,
  "sets" smallint NOT NULL,
  "reps" smallint NOT NULL,
  "reps_min" smallint,
  "reps_max" smallint,
  "weight_kg" double precision NOT NULL,
  "rest_seconds" smallint NOT NULL,
  "created_at" timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS "ix_fitness_program_ideas_program" ON "fitness_program_ideas" ("program_id", "position");

-- A person's own notes on a program.
CREATE TABLE IF NOT EXISTS "fitness_program_notes" (
  "id" varchar(36) PRIMARY KEY,
  "program_id" varchar(36) NOT NULL REFERENCES "fitness_programs" ("id") ON DELETE CASCADE,
  "body" text NOT NULL DEFAULT '',
  "pinned_at" timestamptz,
  "deleted_at" timestamptz,
  "created_at" timestamptz NOT NULL,
  "updated_at" timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS "ix_fitness_program_notes_program" ON "fitness_program_notes" ("program_id");

-- The left page of a program, one per person and program. The cover showing
-- stays `fitness_programs.banner_url`; this keeps only the pictures to pick again.
CREATE TABLE IF NOT EXISTS "fitness_program_pages" (
  "user_id" varchar(36) NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE,
  "program_id" varchar(36) NOT NULL REFERENCES "fitness_programs" ("id") ON DELETE CASCADE,
  "body" text NOT NULL DEFAULT '',
  "cover_images" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "locked" boolean NOT NULL DEFAULT false,
  "updated_at" timestamptz NOT NULL,
  PRIMARY KEY ("user_id", "program_id")
);

-- The Programs dashboard's left page, Overview's widgets and the order of the
-- Dashboards block, one per person.
CREATE TABLE IF NOT EXISTS "fitness_programs_pages" (
  "user_id" varchar(36) PRIMARY KEY REFERENCES "users" ("id") ON DELETE CASCADE,
  "body" text NOT NULL DEFAULT '',
  "cover_url" text,
  "cover_images" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "locked" boolean NOT NULL DEFAULT false,
  "widgets" jsonb,
  "sections" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "updated_at" timestamptz NOT NULL
);

-- The sample program, given once to a person who asks for it.
ALTER TABLE "fitness_programs" ADD COLUMN IF NOT EXISTS "sample" boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS "fitness_sample_given" (
  "user_id" varchar(36) PRIMARY KEY REFERENCES "users" ("id") ON DELETE CASCADE,
  "given_at" timestamptz NOT NULL
);

-- A small copy of each photo, for the lists.
ALTER TABLE "fitness_photo_sessions" ADD COLUMN IF NOT EXISTS "front_small_key" text;
ALTER TABLE "fitness_photo_sessions" ADD COLUMN IF NOT EXISTS "side_small_key" text;
ALTER TABLE "fitness_photo_sessions" ADD COLUMN IF NOT EXISTS "back_small_key" text;

-- Each person's own units, plates and weekly goal. Empty until copied from the
-- app-wide answer, which the app does the first time it reads an empty one.
ALTER TABLE "fitness_profiles" ADD COLUMN IF NOT EXISTS "unit" varchar(2);
ALTER TABLE "fitness_profiles" ADD COLUMN IF NOT EXISTS "step_kg" double precision;
ALTER TABLE "fitness_profiles" ADD COLUMN IF NOT EXISTS "bar_kg" double precision;
ALTER TABLE "fitness_profiles" ADD COLUMN IF NOT EXISTS "plates_kg" double precision[];
ALTER TABLE "fitness_profiles" ADD COLUMN IF NOT EXISTS "weekly_goal" smallint;
ALTER TABLE "fitness_profiles" DROP CONSTRAINT IF EXISTS "fitness_profiles_own_unit";
ALTER TABLE "fitness_profiles"
  ADD CONSTRAINT "fitness_profiles_own_unit" CHECK ("unit" IS NULL OR "unit" IN ('kg', 'lb'));

-- Everyone keeps the numbers they see today. A field the admin never saved
-- takes the same default the app uses (`DEFAULT_APP_SETTINGS`).
UPDATE "fitness_profiles" SET
  "unit" = coalesce("unit", (SELECT "value"->>'unit' FROM "fitness_app_settings" WHERE "key" = 'units'), 'kg'),
  "step_kg" = coalesce("step_kg", (SELECT ("value"->>'stepKg')::double precision FROM "fitness_app_settings" WHERE "key" = 'units'), 2.5),
  "bar_kg" = coalesce("bar_kg", (SELECT ("value"->>'barKg')::double precision FROM "fitness_app_settings" WHERE "key" = 'units'), 20),
  "plates_kg" = coalesce(
    "plates_kg",
    (SELECT array_agg(plate::double precision ORDER BY plate::double precision DESC)
      FROM "fitness_app_settings", jsonb_array_elements_text("value"->'platesKg') AS plate
      WHERE "key" = 'units'),
    ARRAY[25, 20, 15, 10, 5, 2.5, 1.25]::double precision[]
  ),
  "weekly_goal" = coalesce("weekly_goal", (SELECT ("value"->>'weeklyGoal')::smallint FROM "fitness_app_settings" WHERE "key" = 'workouts'), 3);
