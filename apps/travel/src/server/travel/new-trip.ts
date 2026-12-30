import type { CreateTripInput } from "@/lib/travel/schemas"
import { db, type CustomShellDb } from "@/server/db"
import { addPlacesToTrip } from "@/server/travel/saved-places"
import { createTrip } from "@/server/travel/trips"

/**
 * New trip, with the saved places ticked in it in the trip's Ideas, in the
 * order listed (Travel features 11, part 33). A place that isn't his, or was
 * deleted meanwhile, is left out, and nothing about them stops the trip from
 * being made: `placesFailed` says when none of them could be added.
 */
export async function createTripWithPlaces(userId: string, { placeIds = [], ...input }: CreateTripInput, database: CustomShellDb = db) {
  const { id } = await createTrip(userId, input, database)
  if (!placeIds.length) return { id, placesFailed: false }
  try {
    const { added } = await addPlacesToTrip(userId, { tripId: id, places: placeIds.map((placeId) => ({ id: placeId, from: "saved" })) }, database)
    return { id, placesFailed: added === 0 }
  } catch (error) {
    console.error("A new trip's saved places could not be added", error)
    return { id, placesFailed: true }
  }
}
