import type { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import type { CustomShellDb } from "@/server/db"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { addDays, moveDay, removeDays } from "@/server/travel/days"
import { createTrip, loadTripPage, setDayHours, setDayInfo, shareDescription } from "@/server/travel/trips"

/** Travel features 9, parts 104 and 105: one description over several days. */

let client: PGlite
let database: CustomShellDb
let anna: CustomShellUser
let tripId: string

beforeEach(async () => {
  ;({ client, db: database } = await createTestDatabase())
  anna = await insertUser(database, { name: "Anna" })
  tripId = (await createTrip(anna.id, { name: "Tokyo", days: 6, currency: "JPY", startDate: null }, database)).id
  await setDayInfo(anna.id, { tripId, day: 2, note: "Visit" }, database)
  await shareDescription(anna.id, { tripId, day: 2, last: 4 }, database)
})
afterEach(async () => await client.close())

const days = async () => (await loadTripPage(anna.id, tripId, database)).trip.dayInfo
const notes = async () => (await days()).map(({ note, shared }) => note + (shared ? "+" : ""))

describe("a shared description", () => {
  it("changes on every day from any of them, keeps their hours, and clears on one or all", async () => {
    await setDayHours(anna.id, { tripId, first: 3, last: 3, hours: { from: "06:00" } }, database)
    await setDayInfo(anna.id, { tripId, day: 4, note: "Mum visiting" }, database)
    expect(await notes()).toEqual(["", "Mum visiting+", "Mum visiting+", "Mum visiting+", "", ""])
    expect((await days())[2].hours?.from).toBe("06:00")
    await setDayInfo(anna.id, { tripId, day: 4, note: "", only: true }, database)
    expect(await notes()).toEqual(["", "Mum visiting+", "Mum visiting+", "", "", ""])
    await setDayInfo(anna.id, { tripId, day: 2, note: "" }, database)
    expect(await notes()).toEqual(["", "", "", "", "", ""])
  })

  it("takes in a day added inside it, not one after it, and closes up when one is removed", async () => {
    await addDays(anna.id, { tripId, after: 3 }, database)
    await addDays(anna.id, { tripId, after: 5 }, database)
    expect(await notes()).toEqual(["", "Visit+", "Visit+", "Visit+", "Visit+", "", "", ""])
    await removeDays(anna.id, { tripId, days: [3], activities: "bin" }, database)
    expect(await notes()).toEqual(["", "Visit+", "Visit+", "Visit+", "", "", ""])
  })

  it("lets go of a day moved away, which keeps the words when the rest change", async () => {
    await moveDay(anna.id, { tripId, from: 2, to: 6 }, database)
    await setDayInfo(anna.id, { tripId, day: 2, note: "Mum visiting" }, database)
    expect(await notes()).toEqual(["", "Mum visiting+", "Mum visiting+", "", "", "Visit"])
  })

  it("is refused past the trip's end, and for someone else's trip", async () => {
    await expect(shareDescription(anna.id, { tripId, day: 2, last: 7 }, database)).rejects.toThrow(TRAVEL_ERRORS.dayOutOfRange)
    const ben = await insertUser(database, { name: "Ben" })
    await expect(shareDescription(ben.id, { tripId, day: 2, last: 6 }, database)).rejects.toThrow(TRAVEL_ERRORS.tripNotFound)
  })
})
