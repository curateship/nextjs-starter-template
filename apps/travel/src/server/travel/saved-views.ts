import { and, eq, inArray } from "drizzle-orm"

import { SAVED_VIEW_ERRORS } from "@/lib/saved-views"
import { pickedIn, readTripFilters } from "@/lib/travel/trip-search"
import { ALL_TRIPS_VIEW_KIND, isAllTrips, keptTripFilters, TRIP_VIEW_KIND } from "@/lib/travel/trip-views"
import type { SavedViewScreen } from "@/server/app-options"
import { requireTrip } from "@/server/travel/access"
import { travelActivityTypes } from "@/server/travel/schema"

/** What a view keeps and the names it points at, the same for one trip or all of them. */
const tripFilters: Pick<SavedViewScreen, "keep" | "namesOf"> = {
  keep: ({ filters }) => keptTripFilters(filters),
  namesOf: async ({ userId, filters, database }): Promise<Record<string, string>> => {
    const ids = pickedIn(readTripFilters(filters).type)
    if (!ids.length) return {}
    const rows = await database
      .select({ id: travelActivityTypes.id, name: travelActivityTypes.name })
      .from(travelActivityTypes)
      .where(and(inArray(travelActivityTypes.id, ids), eq(travelActivityTypes.ownerUserId, userId)))
    return Object.fromEntries(rows.map(({ id, name }) => [id, name]))
  },
}

/**
 * The shell asks Travel about views on a trip's board. Only the trip's owner
 * keeps one on a trip. One for every trip belongs to nobody's record: the
 * shell keeps it under the signed-in person, who alone lists it.
 */
export const travelSavedViewScreens: Record<string, SavedViewScreen> = {
  [TRIP_VIEW_KIND]: {
    authorize: async ({ userId, recordId, database }) => {
      await requireTrip(userId, recordId, database)
    },
    ...tripFilters,
  },
  [ALL_TRIPS_VIEW_KIND]: {
    authorize: async ({ recordId }) => {
      if (!isAllTrips(recordId)) throw new Error(SAVED_VIEW_ERRORS.unknownScreen)
    },
    ...tripFilters,
  },
}
