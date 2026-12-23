import { and, asc, count, eq, isNull, max, ne, sql } from "drizzle-orm"

import { readListingTypeColor, type ListingTypeColor } from "@/lib/directory/listing-types"
import { REAL_ESTATE_KIND_NAME_MAX, type RealEstateKind } from "@/lib/real-estate/real-estate-kinds"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { realEstateKinds, siteRealEstate } from "@/server/real-estate/schema"

/**
 * A site's kinds of property, such as House or Condo (task real-estate/01, Part 1), the
 * same shape as the listing types. Everything is scoped to one site: a kind's
 * id from another site is simply not found. A kind shows on the public Real estate
 * page, so a change to one clears that page.
 */

const KIND_IS_GONE = "That kind no longer exists."

function cleanName(raw: string): string {
  const name = raw.trim().slice(0, REAL_ESTATE_KIND_NAME_MAX).trim()
  if (!name) throw new Error("A kind needs a name.")
  return name
}

function thisKind(workspaceId: string, id: string) {
  return and(eq(realEstateKinds.id, id), eq(realEstateKinds.workspaceId, workspaceId))
}

function nameTaken(name: string) {
  return `This site already has a kind called ${name}.`
}

async function nameIsTaken(workspaceId: string, name: string, exceptId: string | null, database: CustomShellDb) {
  const [row] = await database
    .select({ id: realEstateKinds.id })
    .from(realEstateKinds)
    .where(
      and(
        eq(realEstateKinds.workspaceId, workspaceId),
        sql`lower(${realEstateKinds.name}) = lower(${name})`,
        exceptId ? ne(realEstateKinds.id, exceptId) : undefined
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

/** Two admins naming a kind alike at once: the unique index refuses the second, in words. */
async function savingName<T>(name: string, save: () => Promise<T>): Promise<T> {
  try {
    return await save()
  } catch (error) {
    // Drizzle wraps the database's own error, which carries the index's name.
    const said = error instanceof Error ? `${error.message} ${error.cause instanceof Error ? error.cause.message : ""}` : ""
    if (said.includes("ux_real_estate_kinds_workspace_name")) throw new Error(nameTaken(name))
    throw error
  }
}

/** The site's kinds in their order, each with how many properties have it, whatever their status. */
export async function listRealEstateKinds(workspaceId: string, database: CustomShellDb = db): Promise<RealEstateKind[]> {
  const rows = await database
    .select({
      id: realEstateKinds.id,
      name: realEstateKinds.name,
      color: realEstateKinds.color,
      propertyCount: count(siteRealEstate.id),
    })
    .from(realEstateKinds)
    .leftJoin(siteRealEstate, and(eq(siteRealEstate.kindId, realEstateKinds.id), isNull(siteRealEstate.changesPropertyId)))
    .where(eq(realEstateKinds.workspaceId, workspaceId))
    .groupBy(realEstateKinds.id)
    // The id breaks ties, so two kinds never swap places between reads.
    .orderBy(asc(realEstateKinds.displayOrder), asc(realEstateKinds.name), asc(realEstateKinds.id))
  return rows.map((row) => ({ ...row, color: readListingTypeColor(row.color) }))
}

export async function createRealEstateKind(
  workspaceId: string,
  input: { name: string; color: ListingTypeColor },
  database: CustomShellDb = db
): Promise<{ id: string }> {
  const name = cleanName(input.name)
  await requireFreeName(workspaceId, name, null, database)
  const [last] = await database
    .select({ order: max(realEstateKinds.displayOrder) })
    .from(realEstateKinds)
    .where(eq(realEstateKinds.workspaceId, workspaceId))
  const at = now()
  const id = uuid()
  await savingName(name, async () => {
    await database.insert(realEstateKinds).values({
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

export async function updateRealEstateKind(
  workspaceId: string,
  id: string,
  input: { name?: string; color?: ListingTypeColor },
  database: CustomShellDb = db
): Promise<void> {
  const values: Partial<typeof realEstateKinds.$inferInsert> = { updatedAt: now() }
  if (input.name !== undefined) {
    values.name = cleanName(input.name)
    await requireFreeName(workspaceId, values.name, id, database)
  }
  if (input.color !== undefined) values.color = input.color
  const [row] = await savingName(values.name ?? "", () =>
    database
      .update(realEstateKinds)
      .set(values)
      .where(thisKind(workspaceId, id))
      .returning({ id: realEstateKinds.id })
  )
  if (!row) throw new Error(KIND_IS_GONE)
  clearPublicDirectoryCache(workspaceId)
}

/** A copy last in the list: the same colour and the first free "… copy" name. No property has it yet. */
export async function duplicateRealEstateKind(
  workspaceId: string,
  id: string,
  database: CustomShellDb = db
): Promise<{ id: string }> {
  const [source] = await database.select().from(realEstateKinds).where(thisKind(workspaceId, id)).limit(1)
  if (!source) throw new Error(KIND_IS_GONE)
  for (let number = 1; ; number += 1) {
    const ending = number === 1 ? " copy" : ` copy ${number}`
    const name = `${source.name.slice(0, REAL_ESTATE_KIND_NAME_MAX - ending.length)}${ending}`
    if (await nameIsTaken(workspaceId, name, null, database)) continue
    return createRealEstateKind(workspaceId, { name, color: readListingTypeColor(source.color) }, database)
  }
}

/** Deletes a kind. Its properties stay and go back to None, which the foreign key does. */
export async function deleteRealEstateKind(workspaceId: string, id: string, database: CustomShellDb = db): Promise<void> {
  const [row] = await database
    .delete(realEstateKinds)
    .where(thisKind(workspaceId, id))
    .returning({ id: realEstateKinds.id })
  if (!row) throw new Error(KIND_IS_GONE)
  clearPublicDirectoryCache(workspaceId)
}

/** The kind's id when it is one of this site's, null for none, and a refusal in words for anything else. */
export async function requireRealEstateKind(
  workspaceId: string,
  kindId: string | null,
  database: CustomShellDb = db
): Promise<string | null> {
  if (kindId === null) return null
  const [row] = await database
    .select({ id: realEstateKinds.id })
    .from(realEstateKinds)
    .where(thisKind(workspaceId, kindId))
    .limit(1)
  if (!row) throw new Error("That kind no longer exists. Pick another one.")
  return row.id
}
