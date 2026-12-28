import { and, eq, isNull } from "drizzle-orm"

import { planTrip, type TripRepeats } from "@/lib/travel/repeat-cards"
import { db, type CustomShellDb } from "@/server/db"
import type { TripRow } from "@/server/travel/access"
import { listRepeats } from "@/server/travel/repeats"
import { travelActivities, travelActivityTypes } from "@/server/travel/schema"
import { tripHolidays } from "@/server/travel/trip-outlook"
import { loadTripWeather } from "@/server/travel/weather"

/**
 * What a trip's repeats put on each day, worked out on the server by the same
 * `planTrip` the trip page uses, for the phone calendar, the AI and Overview's
 * money (Travel features 9, stage 2). The holidays and the forecast are only
 * read for a repeat that skips on them, and one that can't be read leaves the
 * repeat showing, as it does on the page.
 */
export async function planTripRepeats(trip: TripRow, database: CustomShellDb = db, at: Date = new Date()): Promise<TripRepeats> {
  const repeats = await listRepeats(trip.id, database)
  if (!repeats.length) return planTrip({ trip, activities: [], types: [] }, { forecast: [], holidays: [] }, at)
  const [activities, types, holidays, forecast] = await Promise.all([
    database
      .select()
      .from(travelActivities)
      .where(and(eq(travelActivities.tripId, trip.id), isNull(travelActivities.deletedAt))),
    database
      .select({ id: travelActivityTypes.id, builtin: travelActivityTypes.builtin })
      .from(travelActivityTypes)
      .where(eq(travelActivityTypes.ownerUserId, trip.ownerUserId)),
    repeats.some((repeat) => repeat.skipHolidays) ? tripHolidays(trip, database, at).catch(() => []) : [],
    repeats.some((repeat) => repeat.skipRain)
      ? loadTripWeather(trip.ownerUserId, trip.id, database, at).then(({ days }) => days, () => [])
      : [],
  ])
  return planTrip({ trip, activities, types, repeats }, { forecast, holidays }, at)
}
