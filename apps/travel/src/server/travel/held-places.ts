import { and, eq, isNull } from "drizzle-orm"

import { findSamePlace, type PlaceLike } from "@/lib/travel/same-place"
import type { CustomShellDb } from "@/server/db"
import { savedPlaceCity, travelSavedPlaces } from "@/server/travel/schema"

/** The person's saved places in use, as little of each as tells two places apart. Ones in the Bin don't count. */
export async function heldPlaces(userId: string, database: Pick<CustomShellDb, "select">) {
  return database
    .select({ id: travelSavedPlaces.id, title: travelSavedPlaces.title, place: travelSavedPlaces.place, ...savedPlaceCity })
    .from(travelSavedPlaces)
    .where(and(eq(travelSavedPlaces.ownerUserId, userId), isNull(travelSavedPlaces.deletedAt)))
}

/**
 * The ids of a trip's activities whose place is already in Places, so
 * their Save to Places reads "Saved" (Travel polish 3, part 22).
 */
export async function savedActivityIds(
  userId: string,
  activities: readonly (PlaceLike & { id: string })[],
  database: Pick<CustomShellDb, "select">
) {
  const held = await heldPlaces(userId, database)
  return activities.filter((activity) => findSamePlace(activity, held)).map((activity) => activity.id)
}
