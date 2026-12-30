import { and, asc, count, eq, inArray, max, ne, sql } from "drizzle-orm"

import { readListingTypeColor, type ListingTypeColor } from "@/lib/directory/listing-types"
import {
  readTrackerCardStyle,
  readTrackerIcon,
  TRACKER_KIND_INTRO_MAX,
  TRACKER_KIND_NAME_MAX,
  type TrackerCardStyle,
  type TrackerIcon,
  type TrackerKind,
} from "@/lib/city-tracker/tracker-fields"
import { slugFromTitle } from "@/lib/directory/slugs"
import { pluralGuess } from "@/lib/directory-people/person-roles"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { cityTrackerKinds, cityTrackerPlaces } from "@/server/city-tracker/schema"
import { forgetAddressesOf, releaseAddress, saveKeepingOldAddress } from "@/server/directory/old-addresses"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { firstFreeSlug, requireFreeSlug } from "@/server/directory/slug-rules"

/**
 * A site's kinds, such as Condo or Park (task city-tracker/01, Part 5): the
 * shape of its people's roles, with an icon. A place has one kind or none.
 * Everything is scoped to one site.
 */

const KIND_IS_GONE = "That kind no longer exists."
const KIND_NOUN = { one: "kind", many: "kinds" }

const clean = (value: string, max: number) => value.replace(/\s+/g, " ").trim().slice(0, max).trim()

function cleanName(raw: string): string {
  const name = clean(raw, TRACKER_KIND_NAME_MAX)
  if (!name) throw new Error("A kind needs a name.")
  return name
}

const thisKind = (workspaceId: string, id: string) =>
  and(eq(cityTrackerKinds.id, id), eq(cityTrackerKinds.workspaceId, workspaceId))

const nameTaken = (name: string) => `This site already has a kind called ${name}.`

async function nameIsTaken(workspaceId: string, name: string, exceptId: string | null, database: CustomShellDb) {
  const [row] = await database
    .select({ id: cityTrackerKinds.id })
    .from(cityTrackerKinds)
    .where(
      and(
        eq(cityTrackerKinds.workspaceId, workspaceId),
        sql`lower(${cityTrackerKinds.name}) = lower(${name})`,
        exceptId ? ne(cityTrackerKinds.id, exceptId) : undefined
      )
    )
    .limit(1)
  return Boolean(row)
}

async function slugIsTaken(workspaceId: string, slug: string, exceptId: string | null, database: CustomShellDb) {
  const [row] = await database
    .select({ id: cityTrackerKinds.id })
    .from(cityTrackerKinds)
    .where(
      and(
        eq(cityTrackerKinds.workspaceId, workspaceId),
        eq(cityTrackerKinds.slug, slug),
        exceptId ? ne(cityTrackerKinds.id, exceptId) : undefined
      )
    )
    .limit(1)
  return Boolean(row)
}

/** Two admins naming a kind alike at once: the unique index refuses the second, in words. */
async function savingName<T>(name: string, save: () => Promise<T>): Promise<T> {
  try {
    return await save()
  } catch (error) {
    const said = error instanceof Error ? `${error.message} ${error.cause instanceof Error ? error.cause.message : ""}` : ""
    if (said.includes("ux_city_tracker_kinds_name")) throw new Error(nameTaken(name))
    throw error
  }
}

/** The site's kinds in their order, each with how many places are of it, drafts included. */
export async function listTrackerKinds(workspaceId: string, database: CustomShellDb = db): Promise<TrackerKind[]> {
  const rows = await database
    .select({
      id: cityTrackerKinds.id,
      name: cityTrackerKinds.name,
      pluralName: cityTrackerKinds.pluralName,
      slug: cityTrackerKinds.slug,
      icon: cityTrackerKinds.icon,
      color: cityTrackerKinds.color,
      intro: cityTrackerKinds.intro,
      cardStyle: cityTrackerKinds.cardStyle,
      placeCount: count(cityTrackerPlaces.id),
    })
    .from(cityTrackerKinds)
    .leftJoin(cityTrackerPlaces, eq(cityTrackerPlaces.kindId, cityTrackerKinds.id))
    .where(eq(cityTrackerKinds.workspaceId, workspaceId))
    .groupBy(cityTrackerKinds.id)
    .orderBy(asc(cityTrackerKinds.displayOrder), asc(cityTrackerKinds.name), asc(cityTrackerKinds.id))
  return rows.map((row) => ({
    ...row,
    icon: readTrackerIcon(row.icon),
    color: readListingTypeColor(row.color),
    cardStyle: readTrackerCardStyle(row.cardStyle),
  }))
}

export async function createTrackerKind(
  workspaceId: string,
  input: { name: string; pluralName?: string; icon: TrackerIcon; color: ListingTypeColor; intro?: string; cardStyle?: TrackerCardStyle },
  database: CustomShellDb = db
): Promise<{ id: string }> {
  const name = cleanName(input.name)
  if (await nameIsTaken(workspaceId, name, null, database)) throw new Error(nameTaken(name))
  const pluralName = clean(input.pluralName ?? "", TRACKER_KIND_NAME_MAX) || pluralGuess(name).slice(0, TRACKER_KIND_NAME_MAX)
  const slug = await firstFreeSlug(
    slugFromTitle(pluralName) || "kind",
    (candidate) => slugIsTaken(workspaceId, candidate, null, database),
    KIND_NOUN
  )
  const [last] = await database
    .select({ order: max(cityTrackerKinds.displayOrder) })
    .from(cityTrackerKinds)
    .where(eq(cityTrackerKinds.workspaceId, workspaceId))
  const at = now()
  const id = uuid()
  await savingName(name, async () => {
    await database.insert(cityTrackerKinds).values({
      id,
      workspaceId,
      name,
      pluralName,
      slug,
      color: input.color,
      intro: (input.intro ?? "").trim().slice(0, TRACKER_KIND_INTRO_MAX),
      icon: input.icon,
      cardStyle: input.cardStyle ?? "photo",
      displayOrder: (last?.order ?? -1) + 1,
      createdAt: at,
      updatedAt: at,
    })
  })
  await releaseAddress(database, workspaceId, "tracker-kind", [slug])
  return { id }
}

export type TrackerKindPatch = {
  name?: string
  pluralName?: string
  slug?: string
  icon?: TrackerIcon
  color?: ListingTypeColor
  intro?: string
  cardStyle?: TrackerCardStyle
}

export async function updateTrackerKind(
  workspaceId: string,
  id: string,
  patch: TrackerKindPatch,
  database: CustomShellDb = db
): Promise<{ slug: string }> {
  const values: Partial<typeof cityTrackerKinds.$inferInsert> = { updatedAt: now() }
  if (patch.name !== undefined) {
    values.name = cleanName(patch.name)
    if (await nameIsTaken(workspaceId, values.name, id, database)) throw new Error(nameTaken(values.name))
  }
  if (patch.pluralName !== undefined) {
    values.pluralName = clean(patch.pluralName, TRACKER_KIND_NAME_MAX)
    if (!values.pluralName) throw new Error("A kind needs a name for many, such as Condos.")
  }
  if (patch.icon !== undefined) values.icon = patch.icon
  if (patch.color !== undefined) values.color = patch.color
  if (patch.intro !== undefined) values.intro = patch.intro.trim().slice(0, TRACKER_KIND_INTRO_MAX)
  if (patch.cardStyle !== undefined) values.cardStyle = patch.cardStyle
  if (patch.slug !== undefined) {
    const slug = patch.slug.trim()
    await requireFreeSlug(slug, (candidate) => slugIsTaken(workspaceId, candidate, id, database), KIND_NOUN)
    values.slug = slug
  }
  const row = await savingName(values.name ?? "", () =>
    saveKeepingOldAddress(
      database,
      { siteId: workspaceId, kind: "tracker-kind", changesAddress: values.slug !== undefined },
      async (tx) => {
        const [found] = await tx.select({ slug: cityTrackerKinds.slug }).from(cityTrackerKinds).where(thisKind(workspaceId, id))
        return found?.slug ?? null
      },
      async (tx) => {
        const [updated] = await tx.update(cityTrackerKinds).set(values).where(thisKind(workspaceId, id)).returning()
        return updated
      }
    )
  )
  if (!row) throw new Error(KIND_IS_GONE)
  clearPublicDirectoryCache(workspaceId)
  return { slug: row.slug }
}

/** The order they were dragged into. Ids that are gone, or another site's, are passed over. */
export async function reorderTrackerKinds(workspaceId: string, ids: string[], database: CustomShellDb = db): Promise<void> {
  const known = new Set((await listTrackerKinds(workspaceId, database)).map((kind) => kind.id))
  const order = [...new Set(ids)].filter((id) => known.has(id))
  await database.transaction(async (tx) => {
    for (const [index, id] of order.entries()) {
      await tx.update(cityTrackerKinds).set({ displayOrder: index }).where(thisKind(workspaceId, id))
    }
  })
  clearPublicDirectoryCache(workspaceId)
}

/** How many places lose their kind when these go, said before one is deleted. */
export async function trackerKindDeleteImpact(workspaceId: string, ids: string[], database: CustomShellDb = db): Promise<number> {
  if (!ids.length) return 0
  const [row] = await database
    .select({ places: count() })
    .from(cityTrackerPlaces)
    .where(and(eq(cityTrackerPlaces.workspaceId, workspaceId), inArray(cityTrackerPlaces.kindId, ids)))
  return row?.places ?? 0
}

/** Deletes kinds. Their places stay up and read "No kind". */
export async function deleteTrackerKinds(workspaceId: string, ids: string[], database: CustomShellDb = db): Promise<void> {
  if (!ids.length) return
  await database.transaction(async (tx) => {
    const gone = await tx
      .delete(cityTrackerKinds)
      .where(and(eq(cityTrackerKinds.workspaceId, workspaceId), inArray(cityTrackerKinds.id, ids)))
      .returning({ slug: cityTrackerKinds.slug })
    if (!gone.length) throw new Error(KIND_IS_GONE)
    await forgetAddressesOf(
      tx,
      workspaceId,
      "tracker-kind",
      gone.map((row) => row.slug)
    )
  })
  clearPublicDirectoryCache(workspaceId)
}

/** This kind's id, or a refusal in words when it is not one of the site's. */
export async function requireTrackerKind(workspaceId: string, id: string, database: CustomShellDb): Promise<string> {
  const [row] = await database.select({ id: cityTrackerKinds.id }).from(cityTrackerKinds).where(thisKind(workspaceId, id)).limit(1)
  if (!row) throw new Error("That kind no longer exists. Pick another one.")
  return row.id
}

/** Which of these addresses open a kind's page, for old addresses. Every kind has one. */
export async function kindPagesThatExist(siteId: string, slugs: string[], database: CustomShellDb = db): Promise<string[]> {
  const rows = await database
    .select({ slug: cityTrackerKinds.slug })
    .from(cityTrackerKinds)
    .where(and(eq(cityTrackerKinds.workspaceId, siteId), inArray(cityTrackerKinds.slug, slugs)))
  return rows.map((row) => row.slug)
}
