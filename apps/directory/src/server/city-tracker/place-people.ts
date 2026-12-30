import { and, asc, eq, inArray } from "drizzle-orm"

import { TRACKER_PEOPLE_MAX } from "@/lib/city-tracker/tracker-fields"
import { cityTrackerPlacePeople } from "@/server/city-tracker/schema"
import { db, type CustomShellDb } from "@/server/db"
import { directoryPeople } from "@/server/directory-people/schema"

/** The people behind a place (task city-tracker/01, Part 25), picked from the People page's list by an admin. */

export async function peopleBehind(workspaceId: string, placeId: string, database: CustomShellDb = db): Promise<string[]> {
  const rows = await database
    .select({ personId: cityTrackerPlacePeople.personId })
    .from(cityTrackerPlacePeople)
    .where(and(eq(cityTrackerPlacePeople.workspaceId, workspaceId), eq(cityTrackerPlacePeople.placeId, placeId)))
    .orderBy(asc(cityTrackerPlacePeople.position), asc(cityTrackerPlacePeople.personId))
  return rows.map((row) => row.personId)
}

/** Makes these the place's people, in this order. An id of another site's person, or of somebody deleted since, is left out. */
export async function setPeopleBehind(tx: CustomShellDb, workspaceId: string, placeId: string, personIds: string[]): Promise<void> {
  const wanted = [...new Set(personIds)]
  if (wanted.length > TRACKER_PEOPLE_MAX) throw new Error(`A place can have up to ${TRACKER_PEOPLE_MAX} people.`)
  const here = wanted.length
    ? await tx
        .select({ id: directoryPeople.id })
        .from(directoryPeople)
        .where(and(eq(directoryPeople.workspaceId, workspaceId), inArray(directoryPeople.id, wanted)))
    : []
  const found = new Set(here.map((row) => row.id))
  await tx
    .delete(cityTrackerPlacePeople)
    .where(and(eq(cityTrackerPlacePeople.workspaceId, workspaceId), eq(cityTrackerPlacePeople.placeId, placeId)))
  const rows = wanted.filter((id) => found.has(id)).map((personId, position) => ({ placeId, personId, workspaceId, position }))
  if (rows.length) await tx.insert(cityTrackerPlacePeople).values(rows)
}
