import { readdir, readFile } from "node:fs/promises"

import { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

const folder = new URL("../../../drizzle/", import.meta.url)
const NEW_FILE = "0130_fitness_board_bin_and_own_units.sql"

let client: PGlite

/** A database as it was the release before, with one person already in it. */
beforeEach(async () => {
  client = new PGlite()
  for (const file of (await readdir(folder)).filter((name) => name.endsWith(".sql")).sort()) {
    if (file >= NEW_FILE) break
    await client.exec(await readFile(new URL(file, folder), "utf8"))
  }
  await client.exec(`
    INSERT INTO "users" ("id", "email", "name", "role", "status", "password_hash", "created_at", "updated_at")
      VALUES ('u1', 'anna@example.test', 'Anna', 'member', 'active', 'x', now(), now());
    INSERT INTO "fitness_profiles" ("user_id", "time_zone", "created_at", "updated_at") VALUES ('u1', 'UTC', now(), now());
  `)
})

afterEach(async () => {
  await client.close()
})

const migrate = async () => client.exec(await readFile(new URL(NEW_FILE, folder), "utf8"))
const profile = async () =>
  (await client.query(`SELECT "unit", "step_kg", "bar_kg", "plates_kg", "weekly_goal" FROM "fitness_profiles"`)).rows[0]

describe("everyone keeps the numbers they had when units became their own", () => {
  it("copies the site admin's answers", async () => {
    await client.exec(`
      INSERT INTO "fitness_app_settings" ("key", "value", "updated_at") VALUES
        ('units', '{"unit":"lb","stepKg":2.26796185,"barKg":15,"platesKg":[10,20.41]}', now()),
        ('workouts', '{"warmupsOn":false,"weeklyGoal":5,"sex":null}', now())
      ON CONFLICT ("key") DO UPDATE SET "value" = excluded."value";
    `)
    await migrate()
    expect(await profile()).toEqual({ unit: "lb", step_kg: 2.26796185, bar_kg: 15, plates_kg: [20.41, 10], weekly_goal: 5 })
  })

  it("uses the app's defaults for a group or a field the admin never saved", async () => {
    await client.exec(`DELETE FROM "fitness_app_settings"`)
    await client.exec(`INSERT INTO "fitness_app_settings" ("key", "value", "updated_at") VALUES ('units', '{"unit":"lb"}', now())`)
    await migrate()
    expect(await profile()).toEqual({
      unit: "lb",
      step_kg: 2.5,
      bar_kg: 20,
      plates_kg: [25, 20, 15, 10, 5, 2.5, 1.25],
      weekly_goal: 3,
    })
  })

  it("lets the release before it keep writing, and changes nothing when it runs again", async () => {
    await migrate()
    const before = await profile()
    await client.exec(`
      INSERT INTO "users" ("id", "email", "name", "role", "status", "password_hash", "created_at", "updated_at")
        VALUES ('u2', 'ben@example.test', 'Ben', 'member', 'active', 'x', now(), now());
      INSERT INTO "fitness_programs" ("id", "user_id", "name", "routine_type", "is_active", "created_at", "updated_at")
        VALUES ('p1', 'u2', 'Strong', 'strength', true, now(), now());
      INSERT INTO "fitness_week_days" ("id", "program_id", "name", "weekday") VALUES ('d1', 'p1', 'Push', 1);
      INSERT INTO "fitness_scheduled_workouts" ("id", "program_id", "day_id", "day", "status", "moved") VALUES ('s1', 'p1', 'd1', '2027-01-04', 'planned', false);
    `)
    await migrate()
    expect(await profile()).toEqual(before)
  })
})
