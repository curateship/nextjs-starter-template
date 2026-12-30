import { and, eq, inArray, sql, type SQL } from "drizzle-orm"

import { cityFields } from "@/lib/travel/city"
import { db, type CustomShellDb } from "@/server/db"
import { travelActivities, travelSavedPlaces, travelTrips } from "@/server/travel/schema"

/** The most addresses one visit reads the city of, from each list; the rest wait for the next. */
const CATCH_UP_MAX = 500

/** A place whose city was never read, or was read from another address. One typed by hand is never due. */
const due = (table: typeof travelActivities | typeof travelSavedPlaces) =>
  sql`${table.place}->>'address' <> '' and not ${table.cityByHand} and ${table.cityFor} is distinct from ${table.place}->>'address'`

const onOwnTrips = (userId: string, database: Pick<CustomShellDb, "select">) =>
  inArray(travelActivities.tripId, database.select({ id: travelTrips.id }).from(travelTrips).where(eq(travelTrips.ownerUserId, userId)))

/** Whether any of the person's places still needs its city read (Travel features 11, part 2). */
export async function citiesAreDue(userId: string, database: Pick<CustomShellDb, "select"> = db) {
  const [cards, saved] = await Promise.all([
    database.select({ id: travelActivities.id }).from(travelActivities).where(and(onOwnTrips(userId, database), due(travelActivities))).limit(1),
    database
      .select({ id: travelSavedPlaces.id })
      .from(travelSavedPlaces)
      .where(and(eq(travelSavedPlaces.ownerUserId, userId), due(travelSavedPlaces)))
      .limit(1),
  ])
  return cards.length + saved.length > 0
}

/**
 * Records the city of places saved before cities were kept. The Trips
 * dashboard asks for this once it has loaded, so no page waits. Nothing is
 * looked up: the city is read from each address, as a list reads it meanwhile
 * (`cityOf`), so nothing on the page changes when it is done.
 */
export async function fillPlaceCities(userId: string, database: CustomShellDb = db) {
  await fill(travelActivities, onOwnTrips(userId, database), database)
  await fill(travelSavedPlaces, eq(travelSavedPlaces.ownerUserId, userId), database)
}

async function fill(table: typeof travelActivities | typeof travelSavedPlaces, own: SQL, database: CustomShellDb) {
  const address = sql<string>`${table.place}->>'address'`
  const rows = await database.selectDistinct({ address }).from(table).where(and(own, due(table))).limit(CATCH_UP_MAX)
  for (const row of rows) {
    await database
      .update(table)
      .set(cityFields({ address: row.address }))
      .where(and(own, due(table), sql`${table.place}->>'address' = ${row.address}`))
  }
}
