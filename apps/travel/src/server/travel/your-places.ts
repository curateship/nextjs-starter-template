import { and, eq, isNull, ne } from "drizzle-orm"

import { placeNoteLine } from "@/lib/travel/notes"
import type { YourPlaces } from "@/lib/travel/trip-places"
import { db, type CustomShellDb } from "@/server/db"
import { requireTrip } from "@/server/travel/access"
import { listSavedPlaces } from "@/server/travel/saved-places"
import { travelTrips } from "@/server/travel/schema"
import { listTripPlaces } from "@/server/travel/trips-dashboard"

/**
 * What a trip's place lists need beside the trip itself (Travel features 11,
 * parts 5 and 19): his saved places, and the places of his other trips that
 * were done or he would go back to. Notes are their first line alone, so 500
 * places with long notes don't slow the trip down. Add to another trip is
 * offered only when he has one, archived trips and the Bin left out.
 */
export async function loadYourPlaces(userId: string, tripId: string, database: CustomShellDb = db): Promise<YourPlaces> {
  await requireTrip(userId, tripId, database)
  const [saved, visited, others] = await Promise.all([
    listSavedPlaces(userId, database),
    listTripPlaces(userId, database),
    database
      .select({ id: travelTrips.id })
      .from(travelTrips)
      .where(and(eq(travelTrips.ownerUserId, userId), ne(travelTrips.id, tripId), isNull(travelTrips.deletedAt), isNull(travelTrips.archivedAt)))
      .limit(1),
  ])
  return {
    saved: saved.map(({ notes, ...place }) => ({ ...place, line: placeNoteLine(notes) })),
    past: visited.filter((card) => card.tripId !== tripId && card.place !== null && !card.flight),
    otherTrips: others.length > 0,
  }
}
