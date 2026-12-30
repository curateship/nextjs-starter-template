import { and, eq } from "drizzle-orm"

import { db, type CustomShellDb } from "@/server/db"
import {
  createSaveCollectionHolding,
  saveStateOf,
  setSubjectSaved,
  type SaveCollectionState,
} from "@/server/directory/saves"
import { peoplePagesOnSite } from "@/server/directory-people/access"
import { directoryPeople } from "@/server/directory-people/schema"

/**
 * Saving a person (task people/01, Part 37). A person goes into the visitor's
 * own saved lists, beside their places, and the rules about lists are the
 * directory's (`server/directory/saves.ts`). This file only decides who may be
 * saved: anybody with a page, so somebody retired can be too. Taking a person
 * out works on anybody of the site, a draft included.
 *
 * Saving somebody sends no emails, ever. Tyler passed on that idea.
 */

async function requirePerson(workspaceId: string, personId: string, withPage: boolean, database: CustomShellDb) {
  const [row] = await database
    .select({ id: directoryPeople.id })
    .from(directoryPeople)
    .where(
      and(withPage ? peoplePagesOnSite(workspaceId) : eq(directoryPeople.workspaceId, workspaceId), eq(directoryPeople.id, personId))
    )
    .limit(1)
  if (!row) throw new Error("That person is not available to save.")
}

/** The account's saved lists on this site, and which of them hold this person. */
export async function personSaveState(
  workspaceId: string,
  userId: string,
  personId: string,
  database: CustomShellDb = db
): Promise<SaveCollectionState[]> {
  await requirePerson(workspaceId, personId, true, database)
  return saveStateOf(workspaceId, userId, { personId }, database)
}

/** Puts a person into one list, or takes them out. */
export async function setPersonSaved(
  workspaceId: string,
  userId: string,
  input: { collectionId: string; personId: string; saved: boolean },
  database: CustomShellDb = db
): Promise<SaveCollectionState[]> {
  await requirePerson(workspaceId, input.personId, input.saved, database)
  return setSubjectSaved(workspaceId, userId, input, { personId: input.personId }, database)
}

/** Makes a named list and puts this person in it. */
export async function createPersonSaveCollection(
  workspaceId: string,
  userId: string,
  input: { personId: string; name: string },
  database: CustomShellDb = db
): Promise<SaveCollectionState[]> {
  await requirePerson(workspaceId, input.personId, true, database)
  return createSaveCollectionHolding(workspaceId, userId, input.name, { personId: input.personId }, database)
}
