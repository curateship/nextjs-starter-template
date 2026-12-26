import { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, expect, it } from "vitest"

import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import type { CustomShellDb } from "@/server/db"
import { customShellUsers, type CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { listCountryMarks, setCountryMark } from "@/server/travel/country-marks"

/** Countries marked by hand on the World map (Travel features 8, part 4). */
let client: PGlite
let database: CustomShellDb
let anna: CustomShellUser
let ben: CustomShellUser

beforeEach(async () => {
  ;({ client, db: database } = await createTestDatabase())
  anna = await insertUser(database)
  ben = await insertUser(database)
})

afterEach(async () => {
  await client.close()
})

it("keeps one mark per country, changes it, and clears it", async () => {
  await setCountryMark(anna.id, { country: "BR", mark: "been" }, database)
  await setCountryMark(anna.id, { country: "PE", mark: "want" }, database)
  await setCountryMark(anna.id, { country: "PE", mark: "been" }, database)
  expect((await listCountryMarks(anna.id, database)).sort((a, b) => a.country.localeCompare(b.country))).toEqual([
    { country: "BR", mark: "been" },
    { country: "PE", mark: "been" },
  ])
  await setCountryMark(anna.id, { country: "PE", mark: null }, database)
  expect(await listCountryMarks(anna.id, database)).toEqual([{ country: "BR", mark: "been" }])
})

it("is each person's own, and goes with their account", async () => {
  await setCountryMark(anna.id, { country: "BR", mark: "been" }, database)
  expect(await listCountryMarks(ben.id, database)).toEqual([])
  await setCountryMark(ben.id, { country: "BR", mark: "want" }, database)
  await setCountryMark(ben.id, { country: "BR", mark: null }, database)
  expect(await listCountryMarks(anna.id, database)).toEqual([{ country: "BR", mark: "been" }])
  await database.delete(customShellUsers).where(eq(customShellUsers.id, anna.id))
  expect(await listCountryMarks(anna.id, database)).toEqual([])
})

it("refuses a code no country has", async () => {
  await expect(setCountryMark(anna.id, { country: "ZZ", mark: "been" }, database)).rejects.toThrow(TRAVEL_ERRORS.unknownCountry)
  await expect(setCountryMark(anna.id, { country: "jp", mark: null }, database)).rejects.toThrow(TRAVEL_ERRORS.unknownCountry)
})
