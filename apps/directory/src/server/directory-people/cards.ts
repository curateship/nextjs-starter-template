import { and, asc, count, eq, inArray, isNotNull, sql } from "drizzle-orm"

import { answerText, cleanCustomValues, isBlankValue, sectionsForRoles, type CustomSection } from "@/lib/directory/custom-fields"
import { readListingTypeColor } from "@/lib/directory/listing-types"
import { formatDirectoryDistance } from "@/lib/directory/public-search"
import { NEW_TAG_QUIET_DAYS, type PublicPersonCard } from "@/lib/directory-people/person-card"
import { personFullName, readPersonCardStyle } from "@/lib/directory-people/person-fields"
import type { PeopleRole } from "@/lib/directory-people/person-roles"
import { NEW_TAG_DAYS } from "@/lib/real-estate/real-estate-fields"
import { db, type CustomShellDb } from "@/server/db"
import { listCustomSections } from "@/server/directory/custom-sections"
import { listedPeopleOnSite } from "@/server/directory-people/access"
import { readPeople, type PersonPlace, type SitePerson } from "@/server/directory-people/people"
import { peopleMatching, picksOf, type PeopleView, type PersonPick } from "@/server/directory-people/public-filters"
import { directoryPeople, directoryPeopleRoles, directoryPersonRoles } from "@/server/directory-people/schema"

/**
 * People as the cards visitors see (task people/01, Parts 19 to 22), and who
 * is at a listing in the order an admin dragged them into (Part 11). This is
 * where a `SitePerson`, which holds a private email, becomes something that
 * may leave the server.
 */

const DAY_MS = 24 * 60 * 60 * 1000

/** The places a visitor may be told about: typed ones, and published listings while the Directory page is open to them. */
export function visiblePlacesOf(person: Pick<SitePerson, "places">, view: PeopleView): PersonPlace[] {
  return person.places.filter(
    (place) => place.listingId === null || (view.directoryOpen && place.listingStatus === "published")
  )
}

/** Somebody first published after this moment is New. Null while the site is too young for the tag (Part 22). */
export async function newPeopleSince(siteId: string, database: CustomShellDb, at: Date): Promise<Date | null> {
  const [row] = await database
    .select({ first: sql<Date | string | null>`min(${directoryPeople.firstPublishedAt})` })
    .from(directoryPeople)
    .where(and(eq(directoryPeople.workspaceId, siteId), isNotNull(directoryPeople.firstPublishedAt)))
  if (!row?.first || at.getTime() - new Date(row.first).getTime() < NEW_TAG_QUIET_DAYS * DAY_MS) return null
  return new Date(at.getTime() - NEW_TAG_DAYS * DAY_MS)
}

export const isNewPerson = (person: Pick<SitePerson, "firstPublishedAt">, since: Date | null) =>
  since !== null && person.firstPublishedAt !== null && person.firstPublishedAt > since

/** The answer ticked "Show on the card" for their main role, in as few words as it takes (Part 21). */
export function cardFact(person: Pick<SitePerson, "roles" | "customValues">, sections: CustomSection[]): string {
  const main = person.roles[0]
  if (!main) return ""
  const theirs = sectionsForRoles(sections, [main.id])
  const answers = cleanCustomValues(theirs, person.customValues)
  for (const section of theirs) {
    for (const field of section.fields) {
      const value = field.type !== "repeater" && field.card ? answers[section.slug]?.[field.key] : undefined
      if (value === undefined || isBlankValue(field, value)) continue
      if (field.type === "toggle") return field.label
      // A bare number says nothing without what it counts.
      return field.type === "number" ? `${field.label}: ${answerText(field, value)}` : answerText(field, value)
    }
  }
  return ""
}

/** "Serves Fernhill and Quayside", for somebody who works with no place of their own. */
function servesWords(areas: string[]): string {
  if (!areas.length) return ""
  if (areas.length <= 2) return `Serves ${areas.join(" and ")}`
  return `Serves ${areas[0]} and ${areas.length - 1} more areas`
}

type CardFacts = { sections: CustomSection[]; newSince: Date | null; view: PeopleView }

function cardOf(person: SitePerson, pick: PersonPick, { sections, newSince, view }: CardFacts): PublicPersonCard {
  const [main] = person.roles
  const places = visiblePlacesOf(person, view)
  return {
    id: person.id,
    slug: person.slug,
    name: personFullName(person),
    firstName: person.firstName,
    lastName: person.lastName,
    photo: person.photo,
    photoFocus: person.photoFocus,
    role: main ? { name: main.name, slug: main.slug, color: main.color } : null,
    place: places[0]?.name ?? servesWords(person.areas.map((area) => area.name)),
    morePlaces: Math.max(0, places.length - 1),
    fact: cardFact(person, sections),
    isNew: isNewPerson(person, newSince),
    featured: pick.featured,
    confirmed: pick.confirmed,
    distance: formatDirectoryDistance(pick.distanceKm),
  }
}

/** Cards for people a list picked, in its order. One read each for the people, their fields and the New tag. */
export async function peopleCards(
  siteId: string,
  picks: PersonPick[],
  view: PeopleView,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<PublicPersonCard[]> {
  if (!picks.length) return []
  const ids = [...new Set(picks.map((pick) => pick.id))]
  const [people, sections, newSince] = await Promise.all([
    readPeople(and(listedPeopleOnSite(siteId), inArray(directoryPeople.id, ids)), database),
    listCustomSections(siteId, database, "person"),
    newPeopleSince(siteId, database, at),
  ])
  const byId = new Map(people.map((person) => [person.id, person]))
  return picks.flatMap((pick) => {
    const person = byId.get(pick.id)
    return person ? [cardOf(person, pick, { sections, newSince, view })] : []
  })
}

/** Cards for these people, in the order asked. Somebody deleted, unpublished or off the lists drops out. */
export async function peopleCardsByIds(
  siteId: string,
  ids: string[],
  view: PeopleView,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<PublicPersonCard[]> {
  const wanted = [...new Set(ids)]
  return peopleCards(siteId, await picksOf(peopleMatching(siteId, {}, view), wanted, database), view, database, at)
}

/**
 * The order of the people at one listing (Part 11): as they were dragged in
 * the listing's own card, then by the order of the Roles list, then by last
 * name. For a query that joins `directory_person_places` as `spot`, and
 * `directory_people` as `person`.
 */
export const peopleAtListingOrder = sql.raw(`
  spot.listing_position asc nulls last,
  (select role.display_order from directory_person_roles held
    join directory_people_roles role on role.id = held.role_id
    where held.person_id = person.id order by held.position, held.role_id limit 1) asc nulls last,
  lower(coalesce(nullif(person.last_name, ''), person.first_name)),
  lower(person.first_name),
  person.id`)

export type PeopleAtListing = { ids: string[]; total: number }

/**
 * Who is at each of these listings, the first few of each with the whole
 * number, in one read however many listings. Listed people only, unless
 * `everybody` asks for drafts and people off the lists too, which the admin's
 * card does.
 */
export async function peopleAtEachListing(
  siteId: string,
  listingIds: string[],
  options: { limit: number; everybody?: boolean; exceptId?: string },
  database: CustomShellDb = db
): Promise<Map<string, PeopleAtListing>> {
  const wanted = [...new Set(listingIds)]
  if (!wanted.length) return new Map()
  const result = await database.execute(sql`
    select "listingId", "personId", "total" from (
      select
        spot.listing_id as "listingId",
        person.id as "personId",
        count(*) over (partition by spot.listing_id)::int as "total",
        row_number() over (partition by spot.listing_id order by ${peopleAtListingOrder})::int as "place"
      from directory_person_places spot
      join directory_people person on person.id = spot.person_id
      where spot.workspace_id = ${siteId}
        and spot.listing_id in (${sql.join(wanted.map((id) => sql`${id}`), sql`, `)})
        ${options.everybody ? sql`` : sql`and person.status = 'published'`}
        ${options.exceptId ? sql`and person.id <> ${options.exceptId}` : sql``}
    ) ranked
    where "place" <= ${options.limit}
    order by "listingId", "place"
  `)
  const out = new Map<string, PeopleAtListing>()
  for (const row of result.rows as { listingId: string; personId: string; total: number }[]) {
    const found = out.get(row.listingId) ?? { ids: [], total: row.total }
    found.ids.push(row.personId)
    out.set(row.listingId, found)
  }
  return out
}

/** One role as visitors meet it, with how many listed people hold it, first or not. */
export type PublicRole = Omit<PeopleRole, "peopleCount"> & { people: number; updatedAt: Date }

/** Every role of the site in the order of the Roles list, those nobody listed holds included. */
export async function publicRoles(siteId: string, database: CustomShellDb = db): Promise<PublicRole[]> {
  const rows = await database
    .select({ role: directoryPeopleRoles, people: count(directoryPeople.id) })
    .from(directoryPeopleRoles)
    .leftJoin(directoryPersonRoles, eq(directoryPersonRoles.roleId, directoryPeopleRoles.id))
    .leftJoin(directoryPeople, and(eq(directoryPeople.id, directoryPersonRoles.personId), eq(directoryPeople.status, "published")))
    .where(eq(directoryPeopleRoles.workspaceId, siteId))
    .groupBy(directoryPeopleRoles.id)
    .orderBy(asc(directoryPeopleRoles.displayOrder), asc(directoryPeopleRoles.name), asc(directoryPeopleRoles.id))
  return rows.map(({ role, people }) => ({
    id: role.id,
    name: role.name,
    pluralName: role.pluralName,
    slug: role.slug,
    color: readListingTypeColor(role.color),
    intro: role.intro,
    cardStyle: readPersonCardStyle(role.cardStyle),
    updatedAt: role.updatedAt,
    people,
  }))
}
