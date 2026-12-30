import { and, asc, count, eq, inArray, max, ne, sql } from "drizzle-orm"

import { readListingTypeColor, type ListingTypeColor } from "@/lib/directory/listing-types"
import { slugFromTitle } from "@/lib/directory/slugs"
import { PERSON_ROLES_MAX, readPersonCardStyle, type PersonCardStyle } from "@/lib/directory-people/person-fields"
import { PERSON_ROLE_INTRO_MAX, PERSON_ROLE_NAME_MAX, pluralGuess, type PeopleRole } from "@/lib/directory-people/person-roles"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { directoryPeople, directoryPeopleRoles, directoryPersonRoles } from "@/server/directory-people/schema"
import { forgetAddressesOf, releaseAddress, saveKeepingOldAddress } from "@/server/directory/old-addresses"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { firstFreeSlug, requireFreeSlug } from "@/server/directory/slug-rules"

/**
 * A site's roles, such as Dentist or Chef (task people/01, Part 3): the shape
 * of its job kinds, with a name for many, an introduction and an address for
 * the role's own page. Everything is scoped to one site.
 */

const ROLE_IS_GONE = "That role no longer exists."
const ROLE_NOUN = { one: "role", many: "roles" }

const clean = (value: string, max: number) => value.replace(/\s+/g, " ").trim().slice(0, max).trim()

function cleanName(raw: string): string {
  const name = clean(raw, PERSON_ROLE_NAME_MAX)
  if (!name) throw new Error("A role needs a name.")
  return name
}

const thisRole = (workspaceId: string, id: string) =>
  and(eq(directoryPeopleRoles.id, id), eq(directoryPeopleRoles.workspaceId, workspaceId))

const nameTaken = (name: string) => `This site already has a role called ${name}.`

async function nameIsTaken(workspaceId: string, name: string, exceptId: string | null, database: CustomShellDb) {
  const [row] = await database
    .select({ id: directoryPeopleRoles.id })
    .from(directoryPeopleRoles)
    .where(
      and(
        eq(directoryPeopleRoles.workspaceId, workspaceId),
        sql`lower(${directoryPeopleRoles.name}) = lower(${name})`,
        exceptId ? ne(directoryPeopleRoles.id, exceptId) : undefined
      )
    )
    .limit(1)
  return Boolean(row)
}

async function slugIsTaken(workspaceId: string, slug: string, exceptId: string | null, database: CustomShellDb) {
  const [row] = await database
    .select({ id: directoryPeopleRoles.id })
    .from(directoryPeopleRoles)
    .where(
      and(
        eq(directoryPeopleRoles.workspaceId, workspaceId),
        eq(directoryPeopleRoles.slug, slug),
        exceptId ? ne(directoryPeopleRoles.id, exceptId) : undefined
      )
    )
    .limit(1)
  return Boolean(row)
}

/** Two admins naming a role alike at once: the unique index refuses the second, in words. */
async function savingName<T>(name: string, save: () => Promise<T>): Promise<T> {
  try {
    return await save()
  } catch (error) {
    const said = error instanceof Error ? `${error.message} ${error.cause instanceof Error ? error.cause.message : ""}` : ""
    if (said.includes("ux_directory_people_roles_name")) throw new Error(nameTaken(name))
    throw error
  }
}

/** The site's roles in their order, each with how many people hold it, first role or not. */
export async function listPeopleRoles(workspaceId: string, database: CustomShellDb = db): Promise<PeopleRole[]> {
  const rows = await database
    .select({
      id: directoryPeopleRoles.id,
      name: directoryPeopleRoles.name,
      pluralName: directoryPeopleRoles.pluralName,
      slug: directoryPeopleRoles.slug,
      color: directoryPeopleRoles.color,
      intro: directoryPeopleRoles.intro,
      cardStyle: directoryPeopleRoles.cardStyle,
      peopleCount: count(directoryPersonRoles.personId),
    })
    .from(directoryPeopleRoles)
    .leftJoin(directoryPersonRoles, eq(directoryPersonRoles.roleId, directoryPeopleRoles.id))
    .where(eq(directoryPeopleRoles.workspaceId, workspaceId))
    .groupBy(directoryPeopleRoles.id)
    .orderBy(asc(directoryPeopleRoles.displayOrder), asc(directoryPeopleRoles.name), asc(directoryPeopleRoles.id))
  return rows.map((row) => ({
    ...row,
    color: readListingTypeColor(row.color),
    cardStyle: readPersonCardStyle(row.cardStyle),
  }))
}

export async function createPeopleRole(
  workspaceId: string,
  input: { name: string; pluralName?: string; color: ListingTypeColor; intro?: string; cardStyle?: PersonCardStyle },
  database: CustomShellDb = db
): Promise<{ id: string }> {
  const name = cleanName(input.name)
  if (await nameIsTaken(workspaceId, name, null, database)) throw new Error(nameTaken(name))
  const pluralName = clean(input.pluralName ?? "", PERSON_ROLE_NAME_MAX) || pluralGuess(name).slice(0, PERSON_ROLE_NAME_MAX)
  const slug = await firstFreeSlug(
    slugFromTitle(pluralName) || "role",
    (candidate) => slugIsTaken(workspaceId, candidate, null, database),
    ROLE_NOUN
  )
  const [last] = await database
    .select({ order: max(directoryPeopleRoles.displayOrder) })
    .from(directoryPeopleRoles)
    .where(eq(directoryPeopleRoles.workspaceId, workspaceId))
  const at = now()
  const id = uuid()
  await savingName(name, async () => {
    await database.insert(directoryPeopleRoles).values({
      id,
      workspaceId,
      name,
      pluralName,
      slug,
      color: input.color,
      intro: (input.intro ?? "").trim().slice(0, PERSON_ROLE_INTRO_MAX),
      cardStyle: input.cardStyle ?? "square",
      displayOrder: (last?.order ?? -1) + 1,
      createdAt: at,
      updatedAt: at,
    })
  })
  await releaseAddress(database, workspaceId, "person-role", [slug])
  return { id }
}

export type PeopleRolePatch = {
  name?: string
  pluralName?: string
  slug?: string
  color?: ListingTypeColor
  intro?: string
  cardStyle?: PersonCardStyle
}

export async function updatePeopleRole(
  workspaceId: string,
  id: string,
  patch: PeopleRolePatch,
  database: CustomShellDb = db
): Promise<{ slug: string }> {
  const values: Partial<typeof directoryPeopleRoles.$inferInsert> = { updatedAt: now() }
  if (patch.name !== undefined) {
    values.name = cleanName(patch.name)
    if (await nameIsTaken(workspaceId, values.name, id, database)) throw new Error(nameTaken(values.name))
  }
  if (patch.pluralName !== undefined) {
    values.pluralName = clean(patch.pluralName, PERSON_ROLE_NAME_MAX)
    if (!values.pluralName) throw new Error("A role needs a name for many, such as Dentists.")
  }
  if (patch.color !== undefined) values.color = patch.color
  if (patch.intro !== undefined) values.intro = patch.intro.trim().slice(0, PERSON_ROLE_INTRO_MAX)
  if (patch.cardStyle !== undefined) values.cardStyle = patch.cardStyle
  if (patch.slug !== undefined) {
    const slug = patch.slug.trim()
    await requireFreeSlug(slug, (candidate) => slugIsTaken(workspaceId, candidate, id, database), ROLE_NOUN)
    values.slug = slug
  }
  const row = await savingName(values.name ?? "", () =>
    saveKeepingOldAddress(
      database,
      { siteId: workspaceId, kind: "person-role", changesAddress: values.slug !== undefined },
      async (tx) => {
        const [found] = await tx.select({ slug: directoryPeopleRoles.slug }).from(directoryPeopleRoles).where(thisRole(workspaceId, id))
        return found?.slug ?? null
      },
      async (tx) => {
        const [updated] = await tx.update(directoryPeopleRoles).set(values).where(thisRole(workspaceId, id)).returning()
        return updated
      }
    )
  )
  if (!row) throw new Error(ROLE_IS_GONE)
  clearPublicDirectoryCache(workspaceId)
  return { slug: row.slug }
}

/** The order they were dragged into. Ids that are gone, or another site's, are passed over. */
export async function reorderPeopleRoles(workspaceId: string, ids: string[], database: CustomShellDb = db): Promise<void> {
  const known = new Set((await listPeopleRoles(workspaceId, database)).map((role) => role.id))
  const order = [...new Set(ids)].filter((id) => known.has(id))
  await database.transaction(async (tx) => {
    for (const [index, id] of order.entries()) {
      await tx.update(directoryPeopleRoles).set({ displayOrder: index }).where(thisRole(workspaceId, id))
    }
  })
  clearPublicDirectoryCache(workspaceId)
}

/** Who holds these roles, and how many of them hold nothing else, said before one is deleted. */
export async function peopleRoleDeleteImpact(
  workspaceId: string,
  ids: string[],
  database: CustomShellDb = db
): Promise<{ people: number; leftWithNone: number }> {
  if (!ids.length) return { people: 0, leftWithNone: 0 }
  const rows = await database
    .select({
      going: sql<number>`count(*) filter (where ${inArray(directoryPersonRoles.roleId, ids)})::int`,
      held: sql<number>`count(*)::int`,
    })
    .from(directoryPersonRoles)
    .where(eq(directoryPersonRoles.workspaceId, workspaceId))
    .groupBy(directoryPersonRoles.personId)
  const losing = rows.filter((row) => row.going > 0)
  return { people: losing.length, leftWithNone: losing.filter((row) => row.going === row.held).length }
}

/** Deletes roles. The people stay up, and one left with no role joins Needs work. */
export async function deletePeopleRoles(workspaceId: string, ids: string[], database: CustomShellDb = db): Promise<void> {
  if (!ids.length) return
  await database.transaction(async (tx) => {
    const gone = await tx
      .delete(directoryPeopleRoles)
      .where(and(eq(directoryPeopleRoles.workspaceId, workspaceId), inArray(directoryPeopleRoles.id, ids)))
      .returning({ slug: directoryPeopleRoles.slug })
    if (!gone.length) throw new Error(ROLE_IS_GONE)
    await forgetAddressesOf(
      tx,
      workspaceId,
      "person-role",
      gone.map((row) => row.slug)
    )
  })
  clearPublicDirectoryCache(workspaceId)
}

/** These roles in the order given, or a refusal in words when one is not this site's. */
export async function requirePeopleRoles(workspaceId: string, roleIds: string[], database: CustomShellDb): Promise<string[]> {
  const ids = [...new Set(roleIds)]
  if (ids.length > PERSON_ROLES_MAX) throw new Error(`A person can have up to ${PERSON_ROLES_MAX} roles.`)
  if (!ids.length) return []
  const rows = await database
    .select({ id: directoryPeopleRoles.id })
    .from(directoryPeopleRoles)
    .where(and(eq(directoryPeopleRoles.workspaceId, workspaceId), inArray(directoryPeopleRoles.id, ids)))
  if (rows.length !== ids.length) throw new Error("That role no longer exists. Pick another one.")
  return ids
}

/** Makes a person's roles this list, in this order. Run inside the save. */
export async function writePersonRoles(
  tx: CustomShellDb,
  workspaceId: string,
  personId: string,
  roleIds: string[]
): Promise<void> {
  await tx.delete(directoryPersonRoles).where(eq(directoryPersonRoles.personId, personId))
  if (roleIds.length) {
    await tx
      .insert(directoryPersonRoles)
      .values(roleIds.map((roleId, position) => ({ personId, roleId, workspaceId, position })))
  }
}

/** Puts one role first on everybody picked. Anybody already full loses their last one. */
export async function setMainRole(
  workspaceId: string,
  ids: string[],
  roleId: string,
  database: CustomShellDb = db
): Promise<{ done: string[]; same: string[] }> {
  await requirePeopleRoles(workspaceId, [roleId], database)
  const done: string[] = []
  const same: string[] = []
  await database.transaction(async (tx) => {
    const people = await tx
      .select({ id: directoryPeople.id })
      .from(directoryPeople)
      .where(and(eq(directoryPeople.workspaceId, workspaceId), inArray(directoryPeople.id, ids)))
      .for("update")
    const held = people.length
      ? await tx
          .select()
          .from(directoryPersonRoles)
          .where(
            inArray(
              directoryPersonRoles.personId,
              people.map((person) => person.id)
            )
          )
          .orderBy(asc(directoryPersonRoles.position))
      : []
    for (const { id } of people) {
      const has = held.filter((row) => row.personId === id).map((row) => row.roleId)
      if (has[0] === roleId) {
        same.push(id)
        continue
      }
      await writePersonRoles(tx, workspaceId, id, [roleId, ...has.filter((each) => each !== roleId)].slice(0, PERSON_ROLES_MAX))
      await tx.update(directoryPeople).set({ updatedAt: now() }).where(eq(directoryPeople.id, id))
      done.push(id)
    }
  })
  if (done.length) clearPublicDirectoryCache(workspaceId)
  return { done, same }
}

/** Which of these addresses open a role's page, for old addresses. Every role has one. */
export async function rolePagesThatExist(siteId: string, slugs: string[], database: CustomShellDb = db): Promise<string[]> {
  const rows = await database
    .select({ slug: directoryPeopleRoles.slug })
    .from(directoryPeopleRoles)
    .where(and(eq(directoryPeopleRoles.workspaceId, siteId), inArray(directoryPeopleRoles.slug, slugs)))
  return rows.map((row) => row.slug)
}
