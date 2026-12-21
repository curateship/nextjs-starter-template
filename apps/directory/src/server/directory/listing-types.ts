import { and, asc, count, eq, max, ne, sql } from "drizzle-orm"

import {
  LISTING_TYPE_NAME_MAX,
  readListingTypeColor,
  type ListingType,
  type ListingTypeColor,
} from "@/lib/directory/listing-types"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { directoryListings, directoryListingTypes } from "@/server/directory/schema"

/**
 * A site's listing types, such as Restaurant or Dentist (Tyler, 21 Dec 2026).
 * Everything is scoped to one site: a type's id from another site is simply
 * not found. A type shows only on the admin dashboard, so no public cache is
 * cleared here.
 */

const TYPE_IS_GONE = "That type no longer exists."

function cleanName(raw: string): string {
  const name = raw.trim().slice(0, LISTING_TYPE_NAME_MAX).trim()
  if (!name) throw new Error("A type needs a name.")
  return name
}

function thisType(workspaceId: string, id: string) {
  return and(eq(directoryListingTypes.id, id), eq(directoryListingTypes.workspaceId, workspaceId))
}

function nameTaken(name: string) {
  return `This site already has a type called ${name}.`
}

async function nameIsTaken(workspaceId: string, name: string, exceptId: string | null, database: CustomShellDb) {
  const [row] = await database
    .select({ id: directoryListingTypes.id })
    .from(directoryListingTypes)
    .where(
      and(
        eq(directoryListingTypes.workspaceId, workspaceId),
        sql`lower(${directoryListingTypes.name}) = lower(${name})`,
        exceptId ? ne(directoryListingTypes.id, exceptId) : undefined
      )
    )
    .limit(1)
  return Boolean(row)
}

async function requireFreeName(workspaceId: string, name: string, exceptId: string | null, database: CustomShellDb) {
  if (await nameIsTaken(workspaceId, name, exceptId, database)) {
    throw new Error(nameTaken(name))
  }
}

/** Two admins naming a type alike at once: the unique index refuses the second, in words. */
async function savingName<T>(name: string, save: () => Promise<T>): Promise<T> {
  try {
    return await save()
  } catch (error) {
    // Drizzle wraps the database's own error, which carries the index's name.
    const said = error instanceof Error ? `${error.message} ${error.cause instanceof Error ? error.cause.message : ""}` : ""
    if (said.includes("ux_directory_listing_types_workspace_name")) throw new Error(nameTaken(name))
    throw error
  }
}

/** The site's types in their order, each with how many listings have it, whatever their status. */
export async function listListingTypes(workspaceId: string, database: CustomShellDb = db): Promise<ListingType[]> {
  const rows = await database
    .select({
      id: directoryListingTypes.id,
      name: directoryListingTypes.name,
      color: directoryListingTypes.color,
      listingCount: count(directoryListings.id),
    })
    .from(directoryListingTypes)
    .leftJoin(directoryListings, eq(directoryListings.typeId, directoryListingTypes.id))
    .where(eq(directoryListingTypes.workspaceId, workspaceId))
    .groupBy(directoryListingTypes.id)
    // The id breaks ties, so two types never swap places between reads.
    .orderBy(asc(directoryListingTypes.displayOrder), asc(directoryListingTypes.name), asc(directoryListingTypes.id))
  return rows.map((row) => ({ ...row, color: readListingTypeColor(row.color) }))
}

export async function createListingType(
  workspaceId: string,
  input: { name: string; color: ListingTypeColor },
  database: CustomShellDb = db
): Promise<{ id: string }> {
  const name = cleanName(input.name)
  await requireFreeName(workspaceId, name, null, database)
  const [last] = await database
    .select({ order: max(directoryListingTypes.displayOrder) })
    .from(directoryListingTypes)
    .where(eq(directoryListingTypes.workspaceId, workspaceId))
  const at = now()
  const id = uuid()
  await savingName(name, async () => {
    await database.insert(directoryListingTypes).values({
      id,
      workspaceId,
      name,
      color: input.color,
      displayOrder: (last?.order ?? -1) + 1,
      createdAt: at,
      updatedAt: at,
    })
  })
  return { id }
}

export async function updateListingType(
  workspaceId: string,
  id: string,
  input: { name?: string; color?: ListingTypeColor },
  database: CustomShellDb = db
): Promise<void> {
  const values: Partial<typeof directoryListingTypes.$inferInsert> = { updatedAt: now() }
  if (input.name !== undefined) {
    values.name = cleanName(input.name)
    await requireFreeName(workspaceId, values.name, id, database)
  }
  if (input.color !== undefined) values.color = input.color
  const [row] = await savingName(values.name ?? "", () =>
    database
      .update(directoryListingTypes)
      .set(values)
      .where(thisType(workspaceId, id))
      .returning({ id: directoryListingTypes.id })
  )
  if (!row) throw new Error(TYPE_IS_GONE)
}

/** A copy last in the list: the same colour and the first free "… copy" name. No listing has it yet. */
export async function duplicateListingType(
  workspaceId: string,
  id: string,
  database: CustomShellDb = db
): Promise<{ id: string }> {
  const [source] = await database.select().from(directoryListingTypes).where(thisType(workspaceId, id)).limit(1)
  if (!source) throw new Error(TYPE_IS_GONE)
  for (let number = 1; ; number += 1) {
    const ending = number === 1 ? " copy" : ` copy ${number}`
    const name = `${source.name.slice(0, LISTING_TYPE_NAME_MAX - ending.length)}${ending}`
    if (await nameIsTaken(workspaceId, name, null, database)) continue
    return createListingType(workspaceId, { name, color: readListingTypeColor(source.color) }, database)
  }
}

/** Deletes a type. Its listings stay and go back to no type, which the foreign key does. */
export async function deleteListingType(workspaceId: string, id: string, database: CustomShellDb = db): Promise<void> {
  const [row] = await database
    .delete(directoryListingTypes)
    .where(thisType(workspaceId, id))
    .returning({ id: directoryListingTypes.id })
  if (!row) throw new Error(TYPE_IS_GONE)
}

/** The type's id when it is one of this site's, null for none, and a refusal in words for anything else. */
export async function requireListingType(
  workspaceId: string,
  typeId: string | null,
  database: CustomShellDb = db
): Promise<string | null> {
  if (typeId === null) return null
  const [row] = await database
    .select({ id: directoryListingTypes.id })
    .from(directoryListingTypes)
    .where(thisType(workspaceId, typeId))
    .limit(1)
  if (!row) throw new Error("That type no longer exists. Pick another one.")
  return row.id
}
