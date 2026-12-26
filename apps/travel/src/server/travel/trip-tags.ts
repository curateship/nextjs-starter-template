import { eq } from "drizzle-orm"

import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import { hasTag, renamedTag, replaceTag } from "@/lib/travel/tags"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { travelTrips } from "@/server/travel/schema"

/**
 * Renaming or deleting a tag on every trip that has it, Archived and the Bin
 * included (Travel features 8, part 9), so a trip put back later has the new
 * name. A tag is only words on each trip, so this rewrites the lists together
 * or not at all, and only the person's own. Capital letters never make a
 * second tag, so "beach" and "Beach" change as one.
 */
async function changeTag(
  userId: string,
  from: string,
  nameFor: (trips: readonly string[][]) => string | null,
  database: CustomShellDb
) {
  return database.transaction(async (tx) => {
    const trips = await tx
      .select({ id: travelTrips.id, tags: travelTrips.tags })
      .from(travelTrips)
      .where(eq(travelTrips.ownerUserId, userId))
      .for("update")
    const having = trips.filter((trip) => hasTag(trip.tags, from))
    if (having.length === 0) throw new Error(TRAVEL_ERRORS.tagNotFound)
    const to = nameFor(trips.map((trip) => trip.tags))
    const updatedAt = now()
    for (const trip of having) {
      await tx
        .update(travelTrips)
        .set({ tags: replaceTag(trip.tags, from, to), updatedAt })
        .where(eq(travelTrips.id, trip.id))
    }
    return to
  })
}

/** Gives the tag's name as it was saved, which is another tag's spelling when the two are joined. */
export async function renameTag(userId: string, input: { from: string; to: string }, database: CustomShellDb = db) {
  const tag = await changeTag(userId, input.from, (trips) => renamedTag(input.from, input.to, trips).tag, database)
  return { tag: tag! }
}

export async function deleteTag(userId: string, tag: string, database: CustomShellDb = db) {
  await changeTag(userId, tag, () => null, database)
}
