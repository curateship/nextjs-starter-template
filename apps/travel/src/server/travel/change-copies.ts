import { cityOf } from "@/lib/travel/city"
import type { CopiedField } from "@/lib/travel/place-copies"
import { db, type CustomShellDb } from "@/server/db"
import { requireActivity } from "@/server/travel/access"
import { requireSavedPlace, updateSavedPlace } from "@/server/travel/saved-places"
import type { travelActivities, travelSavedPlaces } from "@/server/travel/schema"
import { updateActivity } from "@/server/travel/trips"

/**
 * Change it too (Travel features 11, part 29): a place's other copy gets the
 * details that were just changed. They are read from the copy that has them,
 * never sent by the browser, and nothing else on either copy moves.
 */

type Source = typeof travelActivities.$inferSelect | typeof travelSavedPlaces.$inferSelect

function valuesOf(source: Source, fields: readonly CopiedField[]) {
  const values = Object.fromEntries(fields.map((field) => [field, source[field]])) as Partial<Pick<Source, CopiedField>>
  return fields.includes("place") ? { ...values, foundCity: cityOf(source) } : values
}

/** From a trip's activity to the saved place. */
export async function changeSavedCopy(
  userId: string,
  input: { activityId: string; savedPlaceId: string; fields: CopiedField[] },
  database: CustomShellDb = db
) {
  const { activity } = await requireActivity(userId, input.activityId, database)
  await updateSavedPlace(userId, { savedPlaceId: input.savedPlaceId, ...valuesOf(activity, input.fields) }, database)
}

/** From a saved place to its activities, all of them or none: one that is refused leaves the others as they were. */
export async function changeTripCopies(
  userId: string,
  input: { savedPlaceId: string; activityIds: string[]; fields: CopiedField[] },
  database: CustomShellDb = db
) {
  const saved = await requireSavedPlace(userId, input.savedPlaceId, database)
  const values = valuesOf(saved, input.fields)
  await database.transaction(async (tx) => {
    for (const activityId of input.activityIds) await updateActivity(userId, { activityId, ...values }, tx)
  })
}
