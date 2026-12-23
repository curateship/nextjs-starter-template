import { and, eq } from "drizzle-orm"

import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import {
  createSaveCollectionHolding,
  saveStateOf,
  setSubjectSaved,
  type SaveCollectionState,
} from "@/server/directory/saves"
import { ensureMailReader, savedChangesMailOn } from "@/server/real-estate/alerts"
import { isAProperty } from "@/server/real-estate/lister"
import { activeRealEstateOnSite } from "@/server/real-estate/public-filters"
import { siteRealEstate } from "@/server/real-estate/schema"

/**
 * Saving a property (task real-estate/01, Part 39). A property goes into the
 * visitor's own saved lists, the ones their saved listings are in, and the
 * rules about lists are the directory's (`server/directory/saves.ts`). This
 * file only decides which property may be saved.
 *
 * Only a property that is up can be saved. One that ended stays in the lists
 * it was in, saying so, and can still be taken out.
 */

/** A property's lists for this account, and whether a change to it will be emailed (Part 41). */
export type PropertySaveState = { lists: SaveCollectionState[]; emails: boolean }

const NOT_SAVEABLE = "That property is not available to save."

async function requireActiveProperty(workspaceId: string, propertyId: string, database: CustomShellDb) {
  const [row] = await database
    .select({ id: siteRealEstate.id })
    .from(siteRealEstate)
    .where(and(activeRealEstateOnSite(workspaceId, now()), eq(siteRealEstate.id, propertyId)))
    .limit(1)
  if (!row) throw new Error(NOT_SAVEABLE)
}

/** One of this site's properties, up or not: enough to take it out of a list. */
async function requireSiteProperty(workspaceId: string, propertyId: string, database: CustomShellDb) {
  const [row] = await database
    .select({ id: siteRealEstate.id })
    .from(siteRealEstate)
    .where(and(eq(siteRealEstate.id, propertyId), eq(siteRealEstate.workspaceId, workspaceId), isAProperty))
    .limit(1)
  if (!row) throw new Error(NOT_SAVEABLE)
}

async function stateWith(
  workspaceId: string,
  userId: string,
  lists: SaveCollectionState[],
  database: CustomShellDb
): Promise<PropertySaveState> {
  return { lists, emails: await savedChangesMailOn(workspaceId, userId, database) }
}

/** The account's saved lists on this site, and which of them hold this property. */
export async function propertySaveState(
  workspaceId: string,
  userId: string,
  propertyId: string,
  database: CustomShellDb = db
): Promise<PropertySaveState> {
  await requireActiveProperty(workspaceId, propertyId, database)
  return stateWith(workspaceId, userId, await saveStateOf(workspaceId, userId, { propertyId }, database), database)
}

/**
 * Puts a property into one list, or takes it out. The first save is also what
 * starts the emails about saved properties, which are on from then.
 */
export async function setPropertySaved(
  workspaceId: string,
  userId: string,
  input: { collectionId: string; propertyId: string; saved: boolean },
  database: CustomShellDb = db
): Promise<PropertySaveState> {
  if (input.saved) {
    await requireActiveProperty(workspaceId, input.propertyId, database)
    await ensureMailReader(workspaceId, userId, database)
  } else {
    await requireSiteProperty(workspaceId, input.propertyId, database)
  }
  const lists = await setSubjectSaved(workspaceId, userId, input, { propertyId: input.propertyId }, database)
  return stateWith(workspaceId, userId, lists, database)
}

/** Makes a named list and puts this property in it. */
export async function createPropertySaveCollection(
  workspaceId: string,
  userId: string,
  input: { propertyId: string; name: string },
  database: CustomShellDb = db
): Promise<PropertySaveState> {
  await requireActiveProperty(workspaceId, input.propertyId, database)
  await ensureMailReader(workspaceId, userId, database)
  const lists = await createSaveCollectionHolding(workspaceId, userId, input.name, { propertyId: input.propertyId }, database)
  return stateWith(workspaceId, userId, lists, database)
}
