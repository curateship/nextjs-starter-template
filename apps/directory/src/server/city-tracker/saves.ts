import { and, eq } from "drizzle-orm"

import { placesOnSite } from "@/server/city-tracker/access"
import { cityTrackerPlaces } from "@/server/city-tracker/schema"
import { db, type CustomShellDb } from "@/server/db"
import {
  createSaveCollectionHolding,
  saveStateOf,
  setSubjectSaved,
  type SaveCollectionState,
} from "@/server/directory/saves"

/**
 * Saving a City tracker place (task city-tracker/01, Part 46). A place goes
 * into the visitor's own saved lists, beside their listings, and the rules
 * about lists are the directory's (`server/directory/saves.ts`). This file
 * only decides what may be saved: a published place. Taking one out works on
 * any place of the site.
 *
 * Saving a place sends no emails, ever. Tyler passed on that idea.
 */

async function requirePlace(workspaceId: string, trackerPlaceId: string, onSite: boolean, database: CustomShellDb) {
  const [row] = await database
    .select({ id: cityTrackerPlaces.id })
    .from(cityTrackerPlaces)
    .where(
      and(onSite ? placesOnSite(workspaceId) : eq(cityTrackerPlaces.workspaceId, workspaceId), eq(cityTrackerPlaces.id, trackerPlaceId))
    )
    .limit(1)
  if (!row) throw new Error("That place is not available to save.")
}

/** The account's saved lists on this site, and which of them hold this place. */
export async function placeSaveState(
  workspaceId: string,
  userId: string,
  trackerPlaceId: string,
  database: CustomShellDb = db
): Promise<SaveCollectionState[]> {
  await requirePlace(workspaceId, trackerPlaceId, true, database)
  return saveStateOf(workspaceId, userId, { trackerPlaceId }, database)
}

/** Puts a place into one list, or takes it out. */
export async function setPlaceSaved(
  workspaceId: string,
  userId: string,
  input: { collectionId: string; trackerPlaceId: string; saved: boolean },
  database: CustomShellDb = db
): Promise<SaveCollectionState[]> {
  await requirePlace(workspaceId, input.trackerPlaceId, input.saved, database)
  return setSubjectSaved(workspaceId, userId, input, { trackerPlaceId: input.trackerPlaceId }, database)
}

/** Makes a new list with this place in it. */
export async function createPlaceSaveCollection(
  workspaceId: string,
  userId: string,
  input: { trackerPlaceId: string; name: string },
  database: CustomShellDb = db
): Promise<SaveCollectionState[]> {
  await requirePlace(workspaceId, input.trackerPlaceId, true, database)
  return createSaveCollectionHolding(workspaceId, userId, input.name, { trackerPlaceId: input.trackerPlaceId }, database)
}
