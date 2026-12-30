import { and, inArray, ne } from "drizzle-orm"

import { dropSavedPlaces, savedPlacesIn } from "@/lib/travel/note-blocks"
import { readNotes, storedNotes } from "@/lib/travel/notes"
import type { CustomShellDb } from "@/server/db"
import { travelSavedPlaces } from "@/server/travel/schema"

/**
 * A note as it is saved, without the Place blocks that point at somebody
 * else's saved place (Travel features 11, part 36). One that is in the Bin, or
 * deleted for good, stays: the block says the place is no longer in Places.
 */
export async function ownNotes(
  userId: string,
  text: string,
  database: Pick<CustomShellDb, "select">,
  options?: Parameters<typeof storedNotes>[1]
) {
  const stored = storedNotes(text, options)
  const note = readNotes(stored)
  const ids = savedPlacesIn(note)
  if (!ids.length) return stored
  const others = await database
    .select({ id: travelSavedPlaces.id })
    .from(travelSavedPlaces)
    .where(and(inArray(travelSavedPlaces.id, ids), ne(travelSavedPlaces.ownerUserId, userId)))
  return others.length ? storedNotes(JSON.stringify(dropSavedPlaces(note, new Set(others.map((row) => row.id)))), options) : stored
}
