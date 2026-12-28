import { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, expect, it } from "vitest"

import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import type { CustomShellDb } from "@/server/db"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import type { AskAi } from "@/server/travel/ai"
import { suggestForTime } from "@/server/travel/suggest-time"
import { createActivity, createTrip, updateActivity } from "@/server/travel/trips"

/** Suggest something for a time (Travel features 9, parts 152 and 153). */

let client: PGlite
let database: CustomShellDb
let anna: CustomShellUser
let tripId: string

beforeEach(async () => {
  ;({ client, db: database } = await createTestDatabase())
  anna = await insertUser(database, { name: "Anna" })
  tripId = (await createTrip(anna.id, { name: "Kyoto", days: 3, currency: "JPY", startDate: "2026-11-02", destination: "Kyoto" }, database)).id
})
afterEach(() => client.close())

const asked: string[] = []
beforeEach(() => void asked.splice(0))
const ask: AskAi = async (_system, prompt) => {
  asked.push(prompt)
  const ideas = ["Nishiki Market", "Weekenders Coffee", "weekenders coffee", "Kurasu", "Gion walk", "Pontocho"]
  return JSON.stringify({ ideas: [{ title: "" }, ...ideas.map((title) => ({ title, kind: "food", minutes: 120, reason: "It is close." }))] })
}
const suggest = (patch: Partial<Parameters<typeof suggestForTime>[1]> = {}, who = anna) =>
  suggestForTime(who.id, { tripId, day: 2, startTime: "14:00", wish: "", ...patch }, { database, ask })

async function at(title: string, startTime: string, durationMinutes: number) {
  const { id } = await createActivity(anna.id, { tripId, day: 2, title, startTime }, database)
  await updateActivity(anna.id, { activityId: id, durationMinutes, place: { name: title, address: `${title} Street`, lat: 35, lng: 135.7, placeId: null } }, database)
}

it("names three new places that fit the free time, told what is on either side and what to look for", async () => {
  await at("Nishiki Market", "12:00", 90)
  await at("Kiyomizu-dera", "15:30", 60)
  const { items } = await suggest({ wish: "  coffee\nnear a park " })
  expect(items.map((item) => [item.title, item.day, item.startTime, item.durationMinutes])).toEqual([
    ["Weekenders Coffee", 2, "14:00", 90],
    ["Kurasu", 2, "14:00", 90],
    ["Gion walk", 2, "14:00", 90],
  ])
  expect(items[0].reason).toBe("It is close.")
  expect(asked[0]).toContain("Day 2, Tue 3 Nov, starting at 2:00 PM")
  expect(asked[0]).toContain("The free time is 14:00 to 15:30, 90 minutes")
  expect(asked[0]).toContain("Just before it is Nishiki Market (Nishiki Market Street).")
  expect(asked[0]).toContain("Next is Kiyomizu-dera (Kiyomizu-dera Street) at 3:30 PM.")
  expect(asked[0]).toContain('What they feel like: "coffee near a park".')
  expect(asked[0]).toContain("never plan these again")
})

it("runs to the end of the day's hours with nothing after, and works with nothing typed", async () => {
  expect((await suggest()).items).toHaveLength(3)
  expect(asked[0]).toContain("14:00 to 20:00")
  expect(asked[0]).not.toContain("feel like")
})

it("refuses a time that is taken, a day past the end and someone else's trip, and asks nothing", async () => {
  await at("Tour", "13:30", 60)
  await expect(suggest()).rejects.toThrow(TRAVEL_ERRORS.timeTaken)
  await expect(suggest({ day: 9 })).rejects.toThrow(TRAVEL_ERRORS.dayOutOfRange)
  await expect(suggest({}, await insertUser(database, { name: "Ben" }))).rejects.toThrow(TRAVEL_ERRORS.tripNotFound)
  expect(asked).toEqual([])
})
