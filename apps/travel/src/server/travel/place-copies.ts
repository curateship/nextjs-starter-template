import { and, eq, isNull } from "drizzle-orm"

import { tripHasEnded } from "@/lib/travel/dates"
import { changedFields, fieldsToCarry, type SavedCopy, type TripCopies } from "@/lib/travel/place-copies"
import { findSamePlace, samePlace } from "@/lib/travel/same-place"
import type { ActivityRow, TravelDb } from "@/server/travel/access"
import { activityCity, travelActivities, travelSavedPlaces, travelTrips } from "@/server/travel/schema"

/**
 * The other copy of a place about to change (Travel features 11, part 29).
 * Both are looked for before the change is saved, because a new name or
 * address is what tells two places apart. What they answer with is a question
 * for the person: nothing here changes a copy (`change-copies.ts` does).
 */

type SavedRow = typeof travelSavedPlaces.$inferSelect

/** The saved place an activity is, asked again once the activity is saved. Null when nothing that goes across changed. */
export async function savedCopyOf(userId: string, before: ActivityRow, after: ActivityRow, database: Pick<TravelDb, "select">): Promise<SavedCopy | null> {
  const changed = changedFields(before, after)
  if (!changed.length) return null
  const saved = await database
    .select()
    .from(travelSavedPlaces)
    .where(and(eq(travelSavedPlaces.ownerUserId, userId), isNull(travelSavedPlaces.deletedAt)))
  const copy = findSamePlace(before, saved)
  return copy ? { savedPlaceId: copy.id, fields: fieldsToCarry(changed, after, copy) } : null
}

/** The activities that are a saved place, on his trips that aren't over. */
export async function tripCopiesOf(userId: string, before: SavedRow, after: SavedRow, database: Pick<TravelDb, "select">): Promise<TripCopies | null> {
  const changed = changedFields(before, after)
  if (!changed.length) return null
  const rows = await database
    .select({
      activityId: travelActivities.id,
      title: travelActivities.title,
      typeId: travelActivities.typeId,
      place: travelActivities.place,
      website: travelActivities.website,
      menuUrl: travelActivities.menuUrl,
      phone: travelActivities.phone,
      ...activityCity,
      tripId: travelTrips.id,
      tripName: travelTrips.name,
      startDate: travelTrips.startDate,
      days: travelTrips.days,
      timeZone: travelTrips.timeZone,
    })
    .from(travelActivities)
    .innerJoin(travelTrips, eq(travelTrips.id, travelActivities.tripId))
    .where(and(eq(travelTrips.ownerUserId, userId), isNull(travelTrips.deletedAt), isNull(travelTrips.archivedAt), isNull(travelActivities.deletedAt)))
  const copies = rows.filter((row) => samePlace(row, before) && !tripHasEnded(row) && fieldsToCarry(changed, after, row).length)
  if (!copies.length) return null
  return {
    copies: copies.map(({ activityId, tripId, tripName }) => ({ activityId, tripId, tripName })),
    fields: changed.filter((field) => copies.some((copy) => fieldsToCarry([field], after, copy).length)),
  }
}
