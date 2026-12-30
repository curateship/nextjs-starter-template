import { and, eq, inArray, or, sql, type SQL } from "drizzle-orm"

import type { CustomSection } from "@/lib/directory/custom-fields"
import type { FieldFilterCondition } from "@/lib/directory/field-filters"
import type { DirectoryNearPoint } from "@/lib/directory/public-search"
import { siteSearchPattern } from "@/lib/pages/site-search"
import type { PeoplePublicSort } from "@/lib/directory-people/people-page"
import { db, type CustomShellDb } from "@/server/db"
import { distanceKmFrom } from "@/server/directory/distance"
import { personIsFeatured } from "@/server/directory/featured"
import { LISTING_CONTENT_TYPE } from "@/server/directory/schema"
import { listedPeopleOnSite } from "@/server/directory-people/access"
import { BY_NAME, holdsRole, matchesPersonName, worksAt } from "@/server/directory-people/people"
import { directoryPeople, PERSON_CONTENT_TYPE } from "@/server/directory-people/schema"
import { personViewTotals } from "@/server/directory-people/views"

/**
 * The one place that decides which people a visitor's list holds, and in what
 * order (task people/01, Parts 24 to 28 and 38). The People page, its map, a
 * role's page, a category's row and the home page's rows all go through
 * `peopleMatching` and `pickPeople`, so no two of them can disagree.
 */

/** What this visitor may be told about where people work. A closed Directory page takes every listing with it. */
export type PeopleView = { directoryOpen: boolean }

export type PeopleFilters = {
  /** Words typed in the search box: a name, another name, a role or a place. */
  q?: string
  /** Somebody who holds this role, first or not. */
  roleId?: string
  /** A neighbourhood they serve, or that one of their published listings is in. */
  areaId?: string
  /** A category one of their published listings is in. A neighbourhood counts as `areaId` does. */
  categoryId?: string
  /** One published listing: everybody there. */
  listingId?: string
  fieldConditions?: (FieldFilterCondition & { roles?: string[] })[]
  /** Only somebody with a place the map can draw. */
  onMap?: boolean
}

/**
 * One of the table's columns, always written with the table's name in front:
 * Drizzle can leave it off in a hand-written piece of SQL, and inside another
 * table's rows a bare "id" would then mean theirs.
 */
const own = (column: string) => sql.raw(`"directory_people"."${column}"`)

/**
 * A person's places a visitor may be told about, as `spot`, with a listing's
 * row as `place`. A draft listing is never one, and a closed one is left out,
 * because nobody can be found there.
 */
function visiblePlaces(view: PeopleView): SQL {
  return sql`directory_person_places spot
    left join directory_listings place on place.id = spot.listing_id and place.status = 'published'
    where spot.person_id = ${own("id")}
      and (spot.listing_id is null${view.directoryOpen ? sql` or place.id is not null` : sql``})`
}

const spotLatitude = sql`(case when spot.listing_id is null then spot.latitude else place.latitude end)`
const spotLongitude = sql`(case when spot.listing_id is null then spot.longitude else place.longitude end)`

/** How far the closest of a person's places is, or null for somebody with none on the map. */
function closestKm(near: DirectoryNearPoint, view: PeopleView): SQL<number | null> {
  return sql<number | null>`(select min(${distanceKmFrom(near, spotLatitude, spotLongitude)}) from ${visiblePlaces(view)})`
}

/** Linked to a published listing filed in this category. */
function worksInCategory(categoryId: string): SQL {
  return sql`exists (
    select 1 from directory_person_places spot
    join directory_listings place on place.id = spot.listing_id and place.status = 'published'
    join category_relationships filed
      on filed.content_id = place.id and filed.content_type = ${LISTING_CONTENT_TYPE} and filed.category_id = ${categoryId}
    where spot.person_id = ${own("id")}
  )`
}

function servesArea(areaId: string): SQL {
  return sql`exists (
    select 1 from category_relationships served
    where served.content_type = ${PERSON_CONTENT_TYPE} and served.content_id = ${own("id")} and served.category_id = ${areaId}
  )`
}

/** Their neighbourhoods are the ones they serve and the ones their listings are in. A typed place adds none. */
function inArea(areaId: string, view: PeopleView): SQL {
  return view.directoryOpen ? sql`(${servesArea(areaId)} or ${worksInCategory(areaId)})` : servesArea(areaId)
}

function matchesWords(q: string, view: PeopleView): SQL {
  const pattern = siteSearchPattern(q)
  return or(
    matchesPersonName(q),
    sql`exists (
      select 1 from directory_person_roles held
      join directory_people_roles role on role.id = held.role_id
      where held.person_id = ${own("id")} and (role.name ilike ${pattern} or role.plural_name ilike ${pattern})
    )`,
    sql`exists (select 1 from ${visiblePlaces(view)} and coalesce(place.title, spot.place_name) ilike ${pattern})`
  )!
}

/**
 * One of the site's own fields. An answer kept from a role somebody no longer
 * holds shows nowhere, so it matches nothing either.
 */
function fieldFilterWhere(condition: FieldFilterCondition & { roles?: string[] }): SQL {
  const has = (answer: unknown) =>
    sql`${own("custom_values")} @> ${JSON.stringify({ [condition.section]: { [condition.key]: answer } })}::jsonb`
  const answered = condition.kind === "toggle" ? has(true) : sql`(${sql.join(condition.answers.map(has), sql` or `)})`
  if (!condition.roles) return answered
  return sql`(${answered} and exists (
    select 1 from directory_person_roles held
    where held.person_id = ${own("id")} and held.role_id in (${sql.join(condition.roles.map((id) => sql`${id}`), sql`, `)})
  ))`
}

/** The roles each condition's field is for, looked up in the site's own fields. */
export function withFieldRoles(sections: CustomSection[], conditions: FieldFilterCondition[]) {
  return conditions.map((condition) => ({
    ...condition,
    roles: sections
      .find((section) => section.slug === condition.section)
      ?.fields.find((field) => field.key === condition.key)?.roles,
  }))
}

/** The site's listed people that fit these filters. Every public list of people is built on this. */
export function peopleMatching(siteId: string, filters: PeopleFilters, view: PeopleView): SQL {
  return and(
    listedPeopleOnSite(siteId),
    filters.q?.trim() ? matchesWords(filters.q.trim(), view) : undefined,
    filters.roleId ? holdsRole(filters.roleId) : undefined,
    filters.areaId ? inArea(filters.areaId, view) : undefined,
    filters.categoryId ? inArea(filters.categoryId, view) : undefined,
    filters.listingId && view.directoryOpen ? worksAt(filters.listingId) : undefined,
    filters.onMap ? sql`exists (select 1 from ${visiblePlaces(view)} and ${spotLatitude} is not null)` : undefined,
    ...(filters.fieldConditions ?? []).map(fieldFilterWhere)
  )!
}

/** Their page is claimed (Part 50). */
const isConfirmed = sql<boolean>`exists (
  select 1 from directory_person_claims claim where claim.person_id = ${own("id")} and claim.status = 'approved'
)`

/** One person of a list: who, and what only the list's own read knows. */
export type PersonPick = { id: string; featured: boolean; confirmed: boolean; distanceKm: number | null }

/** "popular" is the most viewed in 30 days and "week" in seven; "views" is of all time, as Most viewed says. */
export type PeopleOrder = PeoplePublicSort | "popular" | "week"

/**
 * People matching `where` in their order. Somebody featured comes first
 * whatever the order (Part 55), unless the list says its order is its own.
 */
export async function pickPeople(
  siteId: string,
  where: SQL,
  options: { order: PeopleOrder; view: PeopleView; near?: DirectoryNearPoint; featuredFirst?: boolean; limit: number; offset?: number },
  database: CustomShellDb = db
): Promise<PersonPick[]> {
  const { order, view, near, featuredFirst = true, limit, offset = 0 } = options
  const totals = personViewTotals(siteId, order === "week" ? 7 : order === "popular" ? 30 : "all", database)
  const byViews = sql`coalesce(${totals.views}, 0) desc`
  const km = near ? closestKm(near, view) : sql<number | null>`null::double precision`
  const by: SQL[] = {
    name: BY_NAME,
    newest: [sql`${directoryPeople.firstPublishedAt} desc nulls last`, ...BY_NAME],
    views: [byViews, ...BY_NAME],
    popular: [byViews, ...BY_NAME],
    week: [byViews, ...BY_NAME],
    nearest: near ? [sql`${km} asc nulls last`, ...BY_NAME] : BY_NAME,
  }[order]
  const rows = await database
    .select({ id: directoryPeople.id, featured: personIsFeatured, confirmed: isConfirmed, km })
    .from(directoryPeople)
    .leftJoin(totals, eq(totals.slug, directoryPeople.slug))
    .where(where)
    .orderBy(...(featuredFirst ? [sql`${personIsFeatured} desc`] : []), ...by, directoryPeople.id)
    .limit(limit)
    .offset(offset)
  return rows.map((row) => ({
    id: row.id,
    featured: row.featured,
    confirmed: row.confirmed,
    distanceKm: row.km === null ? null : Number(row.km),
  }))
}

/** These people as picks, in the order given. Anybody `where` refuses is left out. */
export async function picksOf(where: SQL, ids: string[], database: CustomShellDb = db): Promise<PersonPick[]> {
  if (!ids.length) return []
  const rows = await database
    .select({ id: directoryPeople.id, featured: personIsFeatured, confirmed: isConfirmed })
    .from(directoryPeople)
    .where(and(where, inArray(directoryPeople.id, ids)))
  const found = new Map(rows.map((row) => [row.id, { ...row, distanceKm: null }]))
  return ids.flatMap((id) => found.get(id) ?? [])
}

/** How many people match, in one number. */
export async function countPeople(where: SQL, database: CustomShellDb = db): Promise<number> {
  const [row] = await database.select({ total: sql<number>`count(*)::int` }).from(directoryPeople).where(where)
  return row?.total ?? 0
}
