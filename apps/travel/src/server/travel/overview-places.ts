import { overviewPlacesOf, type OverviewPlaces } from "@/lib/travel/trips-lists"
import { db, type CustomShellDb } from "@/server/db"
import { listSavedPlaces } from "@/server/travel/saved-places"
import { listTripPlaces } from "@/server/travel/trips-dashboard"
import { listTypes } from "@/server/travel/types"

export type { OverviewPlaces } from "@/lib/travel/trips-lists"

/**
 * Overview's Best rated, Countries and World map, worked out here (the
 * performance audit of 31 Dec 2026). The dashboard used to be sent every place
 * done on any trip and every saved place, to draw a list of 50 and a few
 * countries. The rule is the page's own (`overviewPlacesOf`), so it counts as
 * the Places section does, which still reads every place for its own lists.
 */
export async function loadOverviewPlaces(userId: string, database: CustomShellDb = db): Promise<OverviewPlaces> {
  const [places, saved, types] = await Promise.all([listTripPlaces(userId, database), listSavedPlaces(userId, database), listTypes(userId, database)])
  return overviewPlacesOf(places, saved, types)
}
