import { and, asc, count, eq, exists, inArray, ne, not, sql, type SQL } from "drizzle-orm"
import type { PgUpdateSetSource } from "drizzle-orm/pg-core"

import { noBulkChange, RECORD_IS_GONE, type BulkChange } from "@/lib/bulk-change"
import { buildUrlHref, cleanContactLinks, type SocialLink } from "@/lib/directory/contact-links"
import { cleanCustomValues, type CustomValues } from "@/lib/directory/custom-fields"
import type { ListingViewRange } from "@/lib/directory/listing-sort"
import { readListingStatus, type ListingStatus } from "@/lib/directory/listing-status"
import { readListingTypeColor } from "@/lib/directory/listing-types"
import { hasWords } from "@/lib/directory/needs-work"
import { slugFromTitle } from "@/lib/directory/slugs"
import {
  cleanOtherNames,
  cleanPersonGallery,
  cleanPersonPhoto,
  cleanPhotoFocus,
  PERSON_AREAS_MAX,
  PERSON_EMAIL_MAX,
  PERSON_GAPS,
  PERSON_LINK_MAX,
  PERSON_NAME_AFTER_MAX,
  PERSON_NAME_BEFORE_MAX,
  PERSON_NAME_MAX,
  PERSON_PHONE_MAX,
  PERSON_PLACE_ADDRESS_MAX,
  PERSON_PLACE_NAME_MAX,
  PERSON_PLACES_MAX,
  PERSON_SOCIAL_MAX,
  PERSON_TAGLINE_MAX,
  personName,
  personPublishProblem,
  personSearchText,
  readLeftReason,
  readMainButton,
  readPersonCardStyle,
  readPersonStatus,
  RESERVED_PERSON_SLUGS,
  type LeftReason,
  type PersonDetails,
  type PersonGap,
  type PersonRole,
  type PersonStatus,
} from "@/lib/directory-people/person-fields"
import { peopleSortDirection, type PeopleListTab, type PeopleSortColumn } from "@/lib/directory-people/person-sort"
import { looksLikeEmail } from "@/lib/directory/submission-fields"
import { cleanWrittenPageBody } from "@/lib/pages/written-page-body"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { requirePeopleRoles, setMainRole, writePersonRoles } from "@/server/directory-people/roles"
import {
  directoryPeople,
  directoryPeopleRoles,
  directoryPersonPlaces,
  directoryPersonRoles,
  type DirectoryPersonRow,
  PERSON_CONTENT_TYPE,
} from "@/server/directory-people/schema"
import { personViewTotals } from "@/server/directory-people/views"
import { deleteCategoryRowsFor, setContentCategories } from "@/server/directory/content-categories"
import { listCustomSections } from "@/server/directory/custom-sections"
import { filledIn } from "@/server/directory/custom-sections"
import { locateAddress } from "@/server/directory/geocode"
import { forgetAddressesOf, releaseAddress, saveKeepingOldAddress } from "@/server/directory/old-addresses"
import { endPersonSpots, prepareFeaturedPeopleForDeletion } from "@/server/directory/featured"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { categories, categoryRelationships, directoryListingReports, directoryListings } from "@/server/directory/schema"
import { directorySettingsFor } from "@/server/directory/settings"
import { firstFreeSlug, requireFreeSlug } from "@/server/directory/slug-rules"

/**
 * The admin's side of people (task people/01). Every read and write takes the
 * site first and filters on it, so one site's people never reach another's.
 *
 * `readPeople` is also what the public reads start from. It returns the
 * private email under `privateEmail`, so **a public read picks the fields it
 * sends and never passes a `SitePerson` on** (`public.ts`).
 */

export const PERSON_ERRORS = {
  gone: "That person no longer exists.",
  reservedSlug: "The site keeps that address for itself. Pick another one.",
  askedToComeDown: "They asked for this page to come down. Publish them from their own page to put it back up.",
  noRole: "it has no role yet",
} as const

const PERSON_NOUN = { one: "person", many: "people" }

export type PersonPlace = {
  id: string
  /** Null for a typed place. */
  listingId: string | null
  listingSlug: string | null
  listingStatus: ListingStatus | null
  image: string
  name: string
  address: string
  latitude: number | null
  longitude: number | null
}

export type PersonArea = { id: string; name: string; slug: string }

export type SitePerson = PersonDetails & {
  id: string
  workspaceId: string
  slug: string
  status: PersonStatus
  leftReason: LeftReason | null
  leftAt: Date | null
  /** **Never sent to a visitor.** */
  privateEmail: string
  firstPublishedAt: Date | null
  takeDownGrantedAt: Date | null
  createdAt: Date
  updatedAt: Date
  /** The first is the main one. */
  roles: PersonRole[]
  places: PersonPlace[]
  areas: PersonArea[]
}

const thisPerson = (workspaceId: string, id: string) =>
  and(eq(directoryPeople.id, id), eq(directoryPeople.workspaceId, workspaceId))

const thesePeople = (workspaceId: string, ids: string[]) =>
  and(eq(directoryPeople.workspaceId, workspaceId), inArray(directoryPeople.id, ids))

/** The main role's own row, joined as `directoryPeopleRoles`. */
export const mainRoleOfPerson = eq(
  directoryPeopleRoles.id,
  sql`(select held.role_id from directory_person_roles held where held.person_id = ${directoryPeople.id} order by held.position, held.role_id limit 1)`
)

function groupBy<Row, Value>(rows: Row[], key: (row: Row) => string, value: (row: Row) => Value): Map<string, Value[]> {
  const out = new Map<string, Value[]>()
  for (const row of rows) {
    const list = out.get(key(row))
    if (list) list.push(value(row))
    else out.set(key(row), [value(row)])
  }
  return out
}

export async function rolesOfPeople(ids: string[], database: CustomShellDb = db): Promise<Map<string, PersonRole[]>> {
  if (!ids.length) return new Map()
  const rows = await database
    .select({ personId: directoryPersonRoles.personId, role: directoryPeopleRoles })
    .from(directoryPersonRoles)
    .innerJoin(directoryPeopleRoles, eq(directoryPeopleRoles.id, directoryPersonRoles.roleId))
    .where(inArray(directoryPersonRoles.personId, ids))
    .orderBy(asc(directoryPersonRoles.position), asc(directoryPersonRoles.roleId))
  return groupBy(
    rows,
    (row) => row.personId,
    ({ role }) => ({
      id: role.id,
      name: role.name,
      pluralName: role.pluralName,
      slug: role.slug,
      color: readListingTypeColor(role.color),
      cardStyle: readPersonCardStyle(role.cardStyle),
    })
  )
}

/** Each person's places in their own order. A listing's name, address, photo and pin are always as they are today. */
export async function placesOfPeople(ids: string[], database: CustomShellDb = db): Promise<Map<string, PersonPlace[]>> {
  if (!ids.length) return new Map()
  const rows = await database
    .select({
      place: directoryPersonPlaces,
      title: directoryListings.title,
      slug: directoryListings.slug,
      status: directoryListings.status,
      image: directoryListings.featuredImage,
      address: sql<string | null>`${directoryListings.contactLinks}->>'address'`,
      latitude: directoryListings.latitude,
      longitude: directoryListings.longitude,
    })
    .from(directoryPersonPlaces)
    .leftJoin(
      directoryListings,
      and(
        eq(directoryListings.id, directoryPersonPlaces.listingId),
        eq(directoryListings.workspaceId, directoryPersonPlaces.workspaceId)
      )
    )
    .where(inArray(directoryPersonPlaces.personId, ids))
    .orderBy(asc(directoryPersonPlaces.position), asc(directoryPersonPlaces.id))
  return groupBy(
    rows.filter((row) => row.place.listingId === null || row.slug !== null),
    (row) => row.place.personId,
    ({ place, ...listing }) => {
      const listed = place.listingId !== null
      return {
        id: place.id,
        listingId: place.listingId,
        listingSlug: listing.slug,
        listingStatus: listing.status === null ? null : readListingStatus(listing.status),
        image: listing.image ?? "",
        name: listed ? (listing.title ?? "") : place.placeName,
        address: listed ? (listing.address ?? "") : place.placeAddress,
        latitude: listed ? numberOrNull(listing.latitude) : place.latitude,
        longitude: listed ? numberOrNull(listing.longitude) : place.longitude,
      }
    }
  )
}

const numberOrNull = (value: unknown) => (value === null || value === undefined ? null : Number(value))

async function areasOfPeople(ids: string[], database: CustomShellDb): Promise<Map<string, PersonArea[]>> {
  if (!ids.length) return new Map()
  const rows = await database
    .select({
      personId: categoryRelationships.contentId,
      id: categories.id,
      name: categories.name,
      slug: categories.slug,
    })
    .from(categoryRelationships)
    .innerJoin(categories, eq(categories.id, categoryRelationships.categoryId))
    .where(and(eq(categoryRelationships.contentType, PERSON_CONTENT_TYPE), inArray(categoryRelationships.contentId, ids)))
    .orderBy(asc(categories.name), asc(categories.id))
  return groupBy(
    rows,
    (row) => row.personId,
    ({ id, name, slug }) => ({ id, name, slug })
  )
}

export function detailsOfRow(row: DirectoryPersonRow): PersonDetails {
  return {
    firstName: row.firstName,
    lastName: row.lastName,
    nameBefore: row.nameBefore,
    nameAfter: row.nameAfter,
    otherNames: cleanOtherNames(row.otherNames),
    tagline: row.tagline,
    body: cleanWrittenPageBody(row.body),
    photo: row.photo,
    photoFocus: row.photoFocusX === null || row.photoFocusY === null ? null : { x: row.photoFocusX, y: row.photoFocusY },
    gallery: cleanPersonGallery(row.gallery),
    phone: row.phone,
    website: row.website,
    socialLinks: cleanSocialLinks(row.socialLinks),
    mainButton: readMainButton(row.mainButton),
    bookUrl: row.bookUrl,
    customValues: row.customValues as CustomValues,
  }
}

function toPerson(row: DirectoryPersonRow, roles: PersonRole[], places: PersonPlace[], areas: PersonArea[]): SitePerson {
  return {
    ...detailsOfRow(row),
    id: row.id,
    workspaceId: row.workspaceId,
    slug: row.slug,
    status: readPersonStatus(row.status),
    leftReason: readLeftReason(row.leftReason),
    leftAt: row.leftAt,
    privateEmail: row.privateEmail,
    firstPublishedAt: row.firstPublishedAt,
    takeDownGrantedAt: row.takeDownGrantedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    roles,
    places,
    areas,
  }
}

/** These rows with everything that hangs off them, in the order given. Three reads, however many people. */
export async function fillPeople(rows: DirectoryPersonRow[], database: CustomShellDb = db): Promise<SitePerson[]> {
  const ids = rows.map((row) => row.id)
  const [roles, places, areas] = await Promise.all([
    rolesOfPeople(ids, database),
    placesOfPeople(ids, database),
    areasOfPeople(ids, database),
  ])
  return rows.map((row) => toPerson(row, roles.get(row.id) ?? [], places.get(row.id) ?? [], areas.get(row.id) ?? []))
}

/** Full people matching `where`. Every caller's `where` names the site. */
export async function readPeople(
  where: SQL | undefined,
  database: CustomShellDb = db,
  options: { order?: SQL[]; limit?: number; offset?: number } = {}
): Promise<SitePerson[]> {
  let query = database
    .select()
    .from(directoryPeople)
    .where(where)
    .orderBy(...(options.order ?? BY_NAME), asc(directoryPeople.id))
    .$dynamic()
  if (options.limit !== undefined) query = query.limit(options.limit)
  if (options.offset) query = query.offset(options.offset)
  return fillPeople(await query, database)
}

/** By last name, then first. Somebody with one name is filed under it, whichever box it is in. */
export const BY_NAME: SQL[] = [
  sql`lower(coalesce(nullif(${directoryPeople.lastName}, ''), ${directoryPeople.firstName}))`,
  sql`lower(${directoryPeople.firstName})`,
]

export async function findPerson(workspaceId: string, id: string, database: CustomShellDb = db): Promise<SitePerson | null> {
  const [person] = await readPeople(thisPerson(workspaceId, id), database, { limit: 1 })
  return person ?? null
}

// ---------------------------------------------------------------------------
// The list
// ---------------------------------------------------------------------------

/** Each gap in SQL about `directory_people`, true when the person has it (Part 14). */
const GAP_SQL: Record<PersonGap, SQL> = {
  photo: sql`${directoryPeople.photo} = ''`,
  // The editor only writes a text node that holds letters.
  writeUp: sql`not jsonb_path_exists(${directoryPeople.body}, '$.** ? (@.type == "text")')`,
  role: sql`not exists (select 1 from directory_person_roles held where held.person_id = ${directoryPeople.id})`,
  closed: sql`(
    exists (select 1 from directory_person_places spot where spot.person_id = ${directoryPeople.id})
    and not exists (
      select 1 from directory_person_places spot
      left join directory_listings place on place.id = spot.listing_id
      where spot.person_id = ${directoryPeople.id} and (spot.listing_id is null or place.status <> 'closed')
    )
  )`,
}

/** True when a person has this gap, or any of the four. */
export function hasGap(gap: PersonGap | "any"): SQL {
  if (gap !== "any") return GAP_SQL[gap]
  return sql`(${sql.join(
    PERSON_GAPS.map((each) => sql`(${GAP_SQL[each]})`),
    sql` or `
  )})`
}

/** The same four, worked out from a person already read, for their open record. */
export function gapsOf(person: SitePerson): PersonGap[] {
  const gaps: PersonGap[] = []
  if (!person.photo) gaps.push("photo")
  if (!hasWords(person.body)) gaps.push("writeUp")
  if (!person.roles.length) gaps.push("role")
  if (person.places.length && person.places.every((place) => place.listingStatus === "closed")) gaps.push("closed")
  return gaps
}

/** What `search_text` is compared with for the words typed. */
export function personNamePattern(typed: string): string {
  const words = typed.trim().toLowerCase().replace(/\s+/g, " ")
  return `%${words.replace(/[\\%_]/g, "\\$&")}%`
}

/** The words typed, looked for in the names and every other name, never in "Dr." or "DDS". */
export function matchesPersonName(typed: string): SQL {
  return sql`${directoryPeople.searchText} like ${personNamePattern(typed)}`
}

/** Holds this role, first or not. */
export function holdsRole(roleId: string, database: CustomShellDb = db): SQL {
  return exists(
    database
      .select({ one: sql`1` })
      .from(directoryPersonRoles)
      .where(and(eq(directoryPersonRoles.personId, directoryPeople.id), eq(directoryPersonRoles.roleId, roleId)))
  )
}

/** Linked to this listing. */
export function worksAt(listingId: string, database: CustomShellDb = db): SQL {
  return exists(
    database
      .select({ one: sql`1` })
      .from(directoryPersonPlaces)
      .where(and(eq(directoryPersonPlaces.personId, directoryPeople.id), eq(directoryPersonPlaces.listingId, listingId)))
  )
}

/** Somebody looks after their own page. For a query over `directory_people`. */
export const isClaimed = sql`exists (
  select 1 from directory_person_claims held
  where held.person_id = "directory_people"."id" and held.status = 'approved'
)`

export type PersonListRow = {
  id: string
  slug: string
  name: string
  firstName: string
  lastName: string
  photo: string
  photoFocus: PersonDetails["photoFocus"]
  status: PersonStatus
  leftReason: LeftReason | null
  roles: PersonRole[]
  places: PersonPlace[]
  views: number
  updatedAt: Date
}

/** What narrows the list, and with it the count on every tab of people. */
type PeopleNarrowing = {
  search?: string
  roleId?: string
  listingId?: string
  gap?: PersonGap | "any"
  /** Whether somebody looks after their own page. */
  claimed?: boolean
  /** Only the ones with something under this section of custom fields. */
  filled?: string
}

export type PeopleQuery = PeopleNarrowing & {
  tab?: PeopleListTab
  views?: ListingViewRange
  sort?: PeopleSortColumn
  direction?: "asc" | "desc"
  limit?: number
  offset?: number
}

function narrowed(workspaceId: string, { search, roleId, listingId, claimed, gap, filled }: PeopleNarrowing, database: CustomShellDb) {
  return and(
    eq(directoryPeople.workspaceId, workspaceId),
    search?.trim() ? matchesPersonName(search) : undefined,
    roleId ? holdsRole(roleId, database) : undefined,
    listingId ? worksAt(listingId, database) : undefined,
    claimed === undefined ? undefined : claimed ? isClaimed : not(isClaimed),
    // Only published people need work: a draft is still being written.
    gap ? and(eq(directoryPeople.status, "published"), hasGap(gap)) : undefined,
    filled ? filledIn(directoryPeople.customValues, filled) : undefined
  )
}

/** Every person the tab, the search and the filters find, over all the pages, for Select. */
export async function matchingPersonIds(
  workspaceId: string,
  query: PeopleNarrowing & { tab?: PeopleListTab },
  database: CustomShellDb = db
): Promise<string[]> {
  const rows = await database
    .select({ id: directoryPeople.id })
    .from(directoryPeople)
    .where(and(narrowed(workspaceId, query, database), query.tab && eq(directoryPeople.status, query.tab)))
  return rows.map((row) => row.id)
}

/** How many people on this tab each of Filter's choices would leave, with the other filters kept on. */
export async function peopleFilterCounts(
  workspaceId: string,
  query: PeopleNarrowing & { tab?: PeopleListTab },
  database: CustomShellDb = db
): Promise<Record<"role" | "gap" | "claimed", Record<string, number>>> {
  const where = (others: PeopleNarrowing) => and(narrowed(workspaceId, others, database), query.tab && eq(directoryPeople.status, query.tab))
  const how = (found: SQL) => sql<number>`count(*) filter (where ${found})`.mapWith(Number)
  const [roles, [gaps], [claims]] = await Promise.all([
    database
      .select({ id: directoryPersonRoles.roleId, total: count() })
      .from(directoryPersonRoles)
      .innerJoin(directoryPeople, eq(directoryPeople.id, directoryPersonRoles.personId))
      .where(where({ ...query, roleId: undefined }))
      .groupBy(directoryPersonRoles.roleId),
    database
      .select({
        any: how(hasGap("any")),
        ...(Object.fromEntries(PERSON_GAPS.map((gap) => [gap, how(hasGap(gap))])) as Record<PersonGap, SQL<number>>),
      })
      .from(directoryPeople)
      // A gap is work only for a published person, as the filter itself has it.
      .where(and(where({ ...query, gap: undefined }), eq(directoryPeople.status, "published"))),
    database
      .select({ yes: how(isClaimed), no: how(not(isClaimed)) })
      .from(directoryPeople)
      .where(where({ ...query, claimed: undefined })),
  ])
  return { role: Object.fromEntries(roles.map((role) => [role.id, role.total])), gap: gaps ?? {}, claimed: claims ?? {} }
}

/** One tab of the People list, a page of it, with the total. The server sorts the whole list. */
export async function listPeople(
  workspaceId: string,
  query: PeopleQuery,
  database: CustomShellDb = db
): Promise<{ people: PersonListRow[]; total: number }> {
  const where = and(narrowed(workspaceId, query, database), query.tab && eq(directoryPeople.status, query.tab))
  const totals = personViewTotals(workspaceId, query.views ?? "all", database)
  const views = sql<number>`coalesce(${totals.views}, 0)::int`.mapWith(Number)
  const sort = query.sort ?? (query.tab === "published" ? "name" : "changed")
  const way = sql.raw((query.direction ?? peopleSortDirection(sort)) === "asc" ? "asc" : "desc")
  const firstPlace = sql`(
    select lower(coalesce(place.title, spot.place_name)) from directory_person_places spot
    left join directory_listings place on place.id = spot.listing_id
    where spot.person_id = ${directoryPeople.id} order by spot.position, spot.id limit 1
  )`
  const by: SQL[] = {
    name: BY_NAME,
    role: [sql`lower(${directoryPeopleRoles.name})`, ...BY_NAME],
    place: [firstPlace, ...BY_NAME],
    views: [sql`${views}`],
    changed: [sql`${directoryPeople.updatedAt}`],
  }[sort]
  const [rows, [found]] = await Promise.all([
    database
      .select({ person: directoryPeople, views })
      .from(directoryPeople)
      .leftJoin(directoryPeopleRoles, mainRoleOfPerson)
      .leftJoin(totals, eq(totals.slug, directoryPeople.slug))
      .where(where)
      .orderBy(...by.map((part) => sql`${part} ${way} nulls last`), asc(directoryPeople.id))
      .limit(query.limit ?? 50)
      .offset(query.offset ?? 0),
    database.select({ total: count() }).from(directoryPeople).where(where),
  ])
  const ids = rows.map((row) => row.person.id)
  const [roles, places] = await Promise.all([rolesOfPeople(ids, database), placesOfPeople(ids, database)])
  return {
    people: rows.map(({ person, views: seen }) => ({
      id: person.id,
      slug: person.slug,
      name: personName(person),
      firstName: person.firstName,
      lastName: person.lastName,
      photo: person.photo,
      photoFocus: detailsOfRow(person).photoFocus,
      status: readPersonStatus(person.status),
      leftReason: readLeftReason(person.leftReason),
      roles: roles.get(person.id) ?? [],
      places: places.get(person.id) ?? [],
      views: seen,
      updatedAt: person.updatedAt,
    })),
    total: found?.total ?? 0,
  }
}

/** How many people each status holds, among those the search and Filter leave. */
export async function peopleStatusCounts(
  workspaceId: string,
  narrowing: PeopleNarrowing = {},
  database: CustomShellDb = db
): Promise<Record<PersonStatus, number>> {
  const rows = await database
    .select({ status: directoryPeople.status, total: count() })
    .from(directoryPeople)
    .where(narrowed(workspaceId, narrowing, database))
    .groupBy(directoryPeople.status)
  const of = (status: PersonStatus) => rows.find((row) => row.status === status)?.total ?? 0
  return { published: of("published"), draft: of("draft"), left: of("left") }
}

// ---------------------------------------------------------------------------
// Cleaning what was typed
// ---------------------------------------------------------------------------

const oneLine = (value: string, max: number) => value.replace(/\s+/g, " ").trim().slice(0, max).trim()

/** The social links of a listing, cleaned by the listing's own rule, at a person's number. */
export function cleanSocialLinks(value: unknown): SocialLink[] {
  return cleanContactLinks({ socialLinks: value }).socialLinks.slice(0, PERSON_SOCIAL_MAX)
}

/**
 * A person's details ready for their columns. The answers to the site's own
 * fields are cleaned against every field the site has, those of a role they
 * don't hold included, so putting a role back brings its answers back.
 */
export async function cleanPersonDetails(
  workspaceId: string,
  details: PersonDetails,
  database: CustomShellDb
): Promise<PersonDetails> {
  return {
    firstName: oneLine(details.firstName, PERSON_NAME_MAX),
    lastName: oneLine(details.lastName, PERSON_NAME_MAX),
    nameBefore: oneLine(details.nameBefore, PERSON_NAME_BEFORE_MAX),
    nameAfter: oneLine(details.nameAfter, PERSON_NAME_AFTER_MAX),
    otherNames: cleanOtherNames(details.otherNames),
    tagline: oneLine(details.tagline, PERSON_TAGLINE_MAX),
    body: cleanWrittenPageBody(details.body),
    photo: cleanPersonPhoto(details.photo),
    photoFocus: cleanPersonPhoto(details.photo) ? cleanPhotoFocus(details.photoFocus) : null,
    gallery: cleanPersonGallery(details.gallery),
    phone: oneLine(details.phone, PERSON_PHONE_MAX),
    website: cleanPersonLink(details.website),
    socialLinks: cleanSocialLinks(details.socialLinks),
    mainButton: readMainButton(details.mainButton),
    bookUrl: cleanPersonLink(details.bookUrl),
    customValues: cleanCustomValues(await listCustomSections(workspaceId, database, "person"), details.customValues),
  }
}

/** A web address made followable, or empty for one that could never be safe to follow. */
export function cleanPersonLink(value: string): string {
  const href = buildUrlHref(value.trim().slice(0, PERSON_LINK_MAX))
  return /^https?:\/\//i.test(href) ? href.slice(0, PERSON_LINK_MAX) : ""
}

/** The columns these details are kept in. */
export function detailColumns(details: PersonDetails) {
  const { photoFocus, ...rest } = details
  return {
    ...rest,
    photoFocusX: photoFocus?.x ?? null,
    photoFocusY: photoFocus?.y ?? null,
    searchText: personSearchText(details),
  }
}

export function emptyPersonDetails(): PersonDetails {
  return {
    firstName: "",
    lastName: "",
    nameBefore: "",
    nameAfter: "",
    otherNames: [],
    tagline: "",
    body: { type: "doc", content: [] },
    photo: "",
    photoFocus: null,
    gallery: [],
    phone: "",
    website: "",
    socialLinks: [],
    mainButton: "none",
    bookUrl: "",
    customValues: {},
  }
}

// ---------------------------------------------------------------------------
// Addresses, places and areas
// ---------------------------------------------------------------------------

async function slugIsTaken(workspaceId: string, slug: string, exceptId: string | null, database: CustomShellDb) {
  if (RESERVED_PERSON_SLUGS.includes(slug)) return true
  const [row] = await database
    .select({ id: directoryPeople.id })
    .from(directoryPeople)
    .where(
      and(
        eq(directoryPeople.workspaceId, workspaceId),
        eq(directoryPeople.slug, slug),
        exceptId ? ne(directoryPeople.id, exceptId) : undefined
      )
    )
    .limit(1)
  return Boolean(row)
}

/** The first free address for a name. A name with no letters an address can hold starts at "person". */
function freePersonSlug(workspaceId: string, name: string, database: CustomShellDb): Promise<string> {
  return firstFreeSlug(
    slugFromTitle(name) || "person",
    (candidate) => slugIsTaken(workspaceId, candidate, null, database),
    PERSON_NOUN
  )
}

/** One place as the form sends it: a listing's id, or a typed name and address. */
export type PersonPlaceInput = { listingId: string | null; name?: string; address?: string }

/**
 * Makes a person's places this list, in this order. A place that was already
 * there keeps its row, and so its spot in the listing's own order of people
 * and the pin looked up for a typed address.
 */
export async function writePersonPlaces(
  tx: CustomShellDb,
  workspaceId: string,
  personId: string,
  wanted: PersonPlaceInput[]
): Promise<void> {
  const seen = new Set<string>()
  type Kept = { listingId: string | null; placeName: string; placeAddress: string }
  const list = wanted.flatMap((place): Kept[] => {
    if (place.listingId) {
      if (seen.has(place.listingId)) return []
      seen.add(place.listingId)
      return [{ listingId: place.listingId, placeName: "", placeAddress: "" }]
    }
    const placeName = oneLine(place.name ?? "", PERSON_PLACE_NAME_MAX)
    return placeName
      ? [{ listingId: null, placeName, placeAddress: oneLine(place.address ?? "", PERSON_PLACE_ADDRESS_MAX) }]
      : []
  })
  if (list.length > PERSON_PLACES_MAX) throw new Error(`A person can have up to ${PERSON_PLACES_MAX} places.`)
  const listingIds = [...seen]
  if (listingIds.length) {
    const found = await tx
      .select({ id: directoryListings.id })
      .from(directoryListings)
      .where(and(eq(directoryListings.workspaceId, workspaceId), inArray(directoryListings.id, listingIds)))
    if (found.length !== listingIds.length) throw new Error("That listing is not on this site any more.")
  }

  const before = await tx.select().from(directoryPersonPlaces).where(eq(directoryPersonPlaces.personId, personId))
  const free = new Map(before.map((row) => [row.id, row]))
  const take = (matches: (row: (typeof before)[number]) => boolean) => {
    const row = [...free.values()].find(matches)
    if (row) free.delete(row.id)
    return row
  }
  // Exact matches first, so a renamed typed place never takes another's row.
  const kept = list.map((place) =>
    take((row) =>
      place.listingId
        ? row.listingId === place.listingId
        : row.listingId === null && row.placeName === place.placeName && row.placeAddress === place.placeAddress
    )
  )
  if (free.size) await tx.delete(directoryPersonPlaces).where(inArray(directoryPersonPlaces.id, [...free.keys()]))
  for (const [position, place] of list.entries()) {
    const row = kept[position]
    if (row) {
      if (row.position !== position) {
        await tx.update(directoryPersonPlaces).set({ position }).where(eq(directoryPersonPlaces.id, row.id))
      }
    } else {
      await tx.insert(directoryPersonPlaces).values({ id: uuid(), workspaceId, personId, position, ...place })
    }
  }
}

/**
 * Looks a person's typed addresses up once they are saved, for the map and
 * for Nearest. Nothing is asked twice about one address, and a failure is not
 * an error: the next save tries again.
 */
export async function locatePersonPlaces(workspaceId: string, personId: string, database: CustomShellDb = db): Promise<void> {
  const rows = await database
    .select()
    .from(directoryPersonPlaces)
    .where(
      and(
        eq(directoryPersonPlaces.workspaceId, workspaceId),
        eq(directoryPersonPlaces.personId, personId),
        ne(directoryPersonPlaces.placeAddress, ""),
        sql`${directoryPersonPlaces.locatedFor} is distinct from ${directoryPersonPlaces.placeAddress}`
      )
    )
  for (const row of rows) {
    const found = await locateAddress(workspaceId, row.placeAddress, database)
    if (!found.found && found.reason === "unavailable") return
    await database
      .update(directoryPersonPlaces)
      .set({
        latitude: found.found ? found.latitude : null,
        longitude: found.found ? found.longitude : null,
        locatedFor: row.placeAddress,
      })
      // Somebody may have changed the place while Google was answering.
      .where(and(eq(directoryPersonPlaces.id, row.id), eq(directoryPersonPlaces.placeAddress, row.placeAddress)))
  }
  if (rows.length) clearPublicDirectoryCache(workspaceId)
}

/** The neighbourhoods a person can serve: the children of the category picked as Neighbourhoods, in the left ⋮ of Listings. */
export async function siteNeighbourhoods(workspaceId: string, database: CustomShellDb = db): Promise<PersonArea[]> {
  const { neighbourhoodCategoryId } = await directorySettingsFor(workspaceId, database)
  if (!neighbourhoodCategoryId) return []
  return database
    .select({ id: categories.id, name: categories.name, slug: categories.slug })
    .from(categories)
    .where(and(eq(categories.workspaceId, workspaceId), eq(categories.parentId, neighbourhoodCategoryId)))
    .orderBy(asc(categories.displayOrder), asc(categories.name), asc(categories.id))
}

/** Files a person under these neighbourhoods. Anything that is not one of the site's is left out. */
export async function writePersonAreas(
  tx: CustomShellDb,
  workspaceId: string,
  personId: string,
  areaIds: string[]
): Promise<void> {
  const known = new Set((await siteNeighbourhoods(workspaceId, tx)).map((area) => area.id))
  await setContentCategories(
    workspaceId,
    PERSON_CONTENT_TYPE,
    personId,
    areaIds.filter((id) => known.has(id)).slice(0, PERSON_AREAS_MAX),
    tx
  )
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

export type NewPerson = {
  firstName: string
  lastName: string
  roleId?: string | null
  place?: PersonPlaceInput | null
}

/** A new person from the New person dropdown: a name, and a role and a place when they were given. Always a draft. */
export async function createPerson(
  workspaceId: string,
  input: NewPerson,
  by: { userId: string },
  database: CustomShellDb = db
): Promise<{ id: string }> {
  return insertPerson(
    workspaceId,
    { ...emptyPersonDetails(), firstName: input.firstName, lastName: input.lastName },
    { roleIds: input.roleId ? [input.roleId] : [], places: input.place ? [input.place] : [], areaIds: [], userId: by.userId },
    database
  )
}

type NewPersonRest = { roleIds: string[]; places: PersonPlaceInput[]; areaIds: string[]; userId: string | null }

/** Writes a new draft with everything given. The dashboard and Duplicate come through here. */
export async function insertPerson(
  workspaceId: string,
  details: PersonDetails,
  rest: NewPersonRest,
  database: CustomShellDb = db
): Promise<{ id: string; slug: string }> {
  const made = await database.transaction((tx) => writeNewPerson(tx, workspaceId, details, rest))
  await locatePersonPlaces(workspaceId, made.id, database)
  return made
}

/**
 * The same inside somebody else's transaction, as an accepted suggestion
 * needs. Whoever calls it looks up the typed addresses afterwards with
 * `locatePersonPlaces`, because that asks another service and may take a while.
 */
export async function writeNewPerson(
  tx: CustomShellDb,
  workspaceId: string,
  details: PersonDetails,
  rest: NewPersonRest
): Promise<{ id: string; slug: string }> {
  const cleaned = await cleanPersonDetails(workspaceId, details, tx)
  const name = personName(cleaned)
  if (!name) throw new Error("Add a first or last name.")
  const slug = await freePersonSlug(workspaceId, name, tx)
  const id = uuid()
  const at = now()
  const roleIds = await requirePeopleRoles(workspaceId, rest.roleIds, tx)
  await tx.insert(directoryPeople).values({
    ...detailColumns(cleaned),
    id,
    workspaceId,
    slug,
    createdByUserId: rest.userId,
    createdAt: at,
    updatedAt: at,
  })
  await writePersonRoles(tx, workspaceId, id, roleIds)
  await writePersonPlaces(tx, workspaceId, id, rest.places)
  if (rest.areaIds.length) await writePersonAreas(tx, workspaceId, id, rest.areaIds)
  await releaseAddress(tx, workspaceId, "person", [slug])
  return { id, slug }
}

export type PersonPatch = Partial<PersonDetails> & {
  slug?: string
  privateEmail?: string
  roleIds?: string[]
  places?: PersonPlaceInput[]
  areaIds?: string[]
}

const DETAIL_KEYS = Object.keys(emptyPersonDetails()) as (keyof PersonDetails)[]

/**
 * Saves some of a person's fields. The dashboard saves by itself, so a patch
 * holds only what changed, and only that is written. Somebody on the site
 * never loses their last role here: a role going takes it away, an edit can't.
 */
export async function updatePerson(
  workspaceId: string,
  id: string,
  patch: PersonPatch,
  database: CustomShellDb = db
): Promise<SitePerson> {
  const before = await findPerson(workspaceId, id, database)
  if (!before) throw new Error(PERSON_ERRORS.gone)
  const { slug: wantedSlug, privateEmail, roleIds, places, areaIds, ...details } = patch
  const values: PgUpdateSetSource<typeof directoryPeople> = { updatedAt: now() }

  const touched = DETAIL_KEYS.filter((key) => details[key] !== undefined)
  if (touched.length) {
    const next = await cleanPersonDetails(workspaceId, { ...before, ...details }, database)
    if (!personName(next)) throw new Error("A person needs a first or last name.")
    const columns = detailColumns(next)
    const write = new Set<string>(touched)
    // A new photo starts with its own focus, and the names go with their search words.
    if (write.has("photo") || write.has("photoFocus")) for (const key of ["photo", "photoFocusX", "photoFocusY"]) write.add(key)
    if (["firstName", "lastName", "otherNames"].some((key) => write.has(key))) write.add("searchText")
    write.delete("photoFocus")
    for (const key of write) Object.assign(values, { [key]: columns[key as keyof typeof columns] })
  }
  if (privateEmail !== undefined) {
    const email = privateEmail.trim().toLowerCase().slice(0, PERSON_EMAIL_MAX)
    if (email && !looksLikeEmail(email)) throw new Error("That does not look like an email address.")
    values.privateEmail = email
  }
  if (wantedSlug !== undefined) {
    const slug = wantedSlug.trim()
    if (RESERVED_PERSON_SLUGS.includes(slug)) throw new Error(PERSON_ERRORS.reservedSlug)
    await requireFreeSlug(slug, (candidate) => slugIsTaken(workspaceId, candidate, id, database), PERSON_NOUN)
    values.slug = slug
  }
  if (roleIds && !roleIds.length && before.status === "published" && before.roles.length) {
    throw new Error("Somebody on the site needs a role. Add the new one before taking this one off.")
  }

  const saved = await database.transaction(async (tx) => {
    const row = await saveKeepingOldAddress(
      tx,
      { siteId: workspaceId, kind: "person", changesAddress: values.slug !== undefined },
      async (inner) => {
        const [found] = await inner.select({ slug: directoryPeople.slug }).from(directoryPeople).where(thisPerson(workspaceId, id))
        return found?.slug ?? null
      },
      async (inner) => {
        const [updated] = await inner.update(directoryPeople).set(values).where(thisPerson(workspaceId, id)).returning()
        return updated
      }
    )
    if (!row) throw new Error(PERSON_ERRORS.gone)
    if (roleIds) await writePersonRoles(tx, workspaceId, id, await requirePeopleRoles(workspaceId, roleIds, tx))
    if (places) await writePersonPlaces(tx, workspaceId, id, places)
    if (areaIds) await writePersonAreas(tx, workspaceId, id, areaIds)
    return (await findPerson(workspaceId, id, tx))!
  })
  clearPublicDirectoryCache(workspaceId)
  if (places) await locatePersonPlaces(workspaceId, id, database)
  return saved
}

/**
 * Puts a draft on the site. Somebody who asked for their page to come down is
 * only published when the admin has been told so and said yes (`evenSo`).
 */
export async function publishPerson(
  workspaceId: string,
  id: string,
  options: { evenSo?: boolean } = {},
  database: CustomShellDb = db,
  at: Date = now()
): Promise<void> {
  const person = await findPerson(workspaceId, id, database)
  if (!person) throw new Error(PERSON_ERRORS.gone)
  const problem = personPublishProblem(person)
  if (problem) throw new Error(problem)
  if (person.takeDownGrantedAt && !options.evenSo) throw new Error(PERSON_ERRORS.askedToComeDown)
  await database
    .update(directoryPeople)
    .set({
      status: "published",
      leftReason: null,
      leftAt: null,
      takeDownGrantedAt: null,
      firstPublishedAt: sql`coalesce(${directoryPeople.firstPublishedAt}, ${at.toISOString()}::timestamptz)`,
      updatedAt: at,
    })
    .where(thisPerson(workspaceId, id))
  clearPublicDirectoryCache(workspaceId)
}

/** Publish, Unpublish and Set a role on Select's action bar. */
export type PeopleBulkChange = { kind: "status"; status: "draft" | "published" } | { kind: "role"; roleId: string } | { kind: "featured"; featured: boolean }

export async function changePeople(
  workspaceId: string,
  ids: string[],
  change: PeopleBulkChange,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<BulkChange> {
  if (!ids.length) return noBulkChange()
  if (change.kind === "role") {
    const { done, same } = await setMainRole(workspaceId, ids, change.roleId, database)
    const known = new Set([...done, ...same])
    return { done, same, kept: ids.filter((id) => !known.has(id)).map((id) => ({ id, reason: RECORD_IS_GONE })) }
  }
  if (change.kind === "featured") return featurePeople(workspaceId, ids, change.featured, database, at)
  const people = await database
    .select({
      id: directoryPeople.id,
      status: directoryPeople.status,
      asked: directoryPeople.takeDownGrantedAt,
      hasRole: sql<boolean>`not (${GAP_SQL.role})`,
    })
    .from(directoryPeople)
    .where(thesePeople(workspaceId, ids))
  const same = people.filter((person) => person.status === change.status).map((person) => person.id)
  const kept: BulkChange["kept"] = []
  const going: string[] = []
  for (const person of people) {
    if (person.status === change.status) continue
    if (change.status === "published" && person.status === "left") kept.push({ id: person.id, reason: "they are off the lists" })
    else if (change.status === "published" && !person.hasRole) kept.push({ id: person.id, reason: PERSON_ERRORS.noRole })
    else if (change.status === "published" && person.asked) kept.push({ id: person.id, reason: "they asked for their page to come down" })
    else going.push(person.id)
  }
  if (going.length) {
    await database
      .update(directoryPeople)
      .set({
        status: change.status,
        leftReason: null,
        leftAt: null,
        updatedAt: at,
        ...(change.status === "published"
          ? { firstPublishedAt: sql`coalesce(${directoryPeople.firstPublishedAt}, ${at.toISOString()}::timestamptz)` }
          : {}),
      })
      .where(thesePeople(workspaceId, going))
    clearPublicDirectoryCache(workspaceId)
  }
  const found = new Set(people.map((person) => person.id))
  return { done: going, same, kept: [...kept, ...ids.filter((id) => !found.has(id)).map((id) => ({ id, reason: RECORD_IS_GONE }))] }
}

/** The admin's free switch on several people. A paid spot is never touched, and only somebody on the lists can come first. */
async function featurePeople(workspaceId: string, ids: string[], featured: boolean, database: CustomShellDb, at: Date): Promise<BulkChange> {
  const people = await database
    .select({ id: directoryPeople.id, status: directoryPeople.status, featured: directoryPeople.featured })
    .from(directoryPeople)
    .where(thesePeople(workspaceId, ids))
  const same = people.filter((person) => person.featured === featured).map((person) => person.id)
  const wanted = people.filter((person) => person.featured !== featured)
  const done = wanted.filter((person) => !featured || person.status === "published").map((person) => person.id)
  if (done.length) {
    await database.update(directoryPeople).set({ featured, updatedAt: at }).where(thesePeople(workspaceId, done))
    clearPublicDirectoryCache(workspaceId)
  }
  const found = new Set(people.map((person) => person.id))
  return {
    done,
    same,
    kept: [
      ...wanted.filter((person) => !done.includes(person.id)).map(({ id }) => ({ id, reason: "they are not on the lists" })),
      ...ids.filter((id) => !found.has(id)).map((id) => ({ id, reason: RECORD_IS_GONE })),
    ],
  }
}

/** Takes a published person off every list, or changes why somebody already is. Their page stays up and says so. */
export async function takePersonOffLists(
  workspaceId: string,
  id: string,
  reason: LeftReason,
  adminId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<void> {
  await database.transaction(async (tx) => {
    const [row] = await tx
      .update(directoryPeople)
      .set({
        status: "left",
        leftReason: reason,
        leftAt: sql`coalesce(${directoryPeople.leftAt}, ${at.toISOString()}::timestamptz)`,
        updatedAt: at,
      })
      .where(and(thisPerson(workspaceId, id), inArray(directoryPeople.status, ["published", "left"])))
      .returning({ id: directoryPeople.id })
    if (!row) throw new Error("Only somebody on the site can be taken off the lists.")
    await endPersonSpots(workspaceId, id, adminId, tx)
  })
  clearPublicDirectoryCache(workspaceId)
}

/** Undoes it, with everything that was hidden back as it was. */
export async function putPersonBack(
  workspaceId: string,
  id: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<void> {
  const [row] = await database
    .update(directoryPeople)
    .set({ status: "published", leftReason: null, leftAt: null, updatedAt: at })
    .where(and(thisPerson(workspaceId, id), eq(directoryPeople.status, "left")))
    .returning({ id: directoryPeople.id })
  if (!row) throw new Error("They are not off the lists any more.")
  clearPublicDirectoryCache(workspaceId)
}

// ---------------------------------------------------------------------------
// "This is me and I want it taken down"
// ---------------------------------------------------------------------------

/** The open requests for one person's page to come down. */
const openTakeDowns = (workspaceId: string, personId: string) =>
  and(
    eq(directoryListingReports.workspaceId, workspaceId),
    eq(directoryListingReports.personId, personId),
    eq(directoryListingReports.reason, "take_down"),
    eq(directoryListingReports.status, "open")
  )

export type TakeDownRequest = { id: string; email: string; note: string; createdAt: Date }

export async function takeDownRequestsFor(
  workspaceId: string,
  personId: string,
  database: CustomShellDb = db
): Promise<TakeDownRequest[]> {
  return database
    .select({
      id: directoryListingReports.id,
      email: directoryListingReports.reporterEmail,
      note: directoryListingReports.note,
      createdAt: directoryListingReports.createdAt,
    })
    .from(directoryListingReports)
    .where(openTakeDowns(workspaceId, personId))
    .orderBy(asc(directoryListingReports.createdAt))
}

/** Answers every open request at once. "Take it down" makes the page a draft and keeps the day it was asked. */
export async function answerTakeDown(
  workspaceId: string,
  personId: string,
  input: { takeDown: boolean; adminId: string },
  database: CustomShellDb = db,
  at: Date = now()
): Promise<void> {
  await database.transaction(async (tx) => {
    const closed = await tx
      .update(directoryListingReports)
      .set({
        status: input.takeDown ? "fixed" : "dismissed",
        closedAt: at,
        closedByUserId: input.adminId,
        updatedAt: at,
      })
      .where(openTakeDowns(workspaceId, personId))
      .returning({ createdAt: directoryListingReports.createdAt })
    if (!closed.length) throw new Error("Somebody has already dealt with this one.")
    if (!input.takeDown) return
    await tx
      .update(directoryPeople)
      .set({
        status: "draft",
        leftReason: null,
        leftAt: null,
        takeDownGrantedAt: closed.map((row) => row.createdAt).sort((a, b) => a.getTime() - b.getTime())[0],
        updatedAt: at,
      })
      .where(thisPerson(workspaceId, personId))
  })
  clearPublicDirectoryCache(workspaceId)
}

// ---------------------------------------------------------------------------
// Copying and deleting
// ---------------------------------------------------------------------------

/** A copy as a draft: no photo, no views, no claim, no private email, and an address of its own. */
export async function duplicatePerson(
  workspaceId: string,
  id: string,
  by: { userId: string },
  database: CustomShellDb = db
): Promise<{ id: string }> {
  const source = await findPerson(workspaceId, id, database)
  if (!source) throw new Error(PERSON_ERRORS.gone)
  const details = Object.fromEntries(DETAIL_KEYS.map((key) => [key, source[key]])) as PersonDetails
  // The word goes on the name an admin sees first, so two drafts are never told apart by luck.
  const words = source.lastName ? { lastName: `${source.lastName} (copy)` } : { firstName: `${source.firstName} (copy)` }
  return insertPerson(
    workspaceId,
    { ...details, ...words, photo: "", photoFocus: null, gallery: [] },
    {
      roleIds: source.roles.map((role) => role.id),
      places: source.places.map((place) => ({ listingId: place.listingId, name: place.name, address: place.address })),
      areaIds: source.areas.map((area) => area.id),
      userId: by.userId,
    },
    database
  )
}

/** Deletes people. Their roles, places and reports go by foreign key; their areas and old addresses have none. */
export async function deletePeople(
  workspaceId: string,
  ids: string[],
  database: CustomShellDb = db
): Promise<{ done: string[]; kept: string[] }> {
  if (!ids.length) return { done: [], kept: [] }
  // An open checkout stops the delete, as it does for a listing.
  await prepareFeaturedPeopleForDeletion(workspaceId, ids, database)
  const done = await database.transaction(async (tx) => {
    const deleted = await tx
      .delete(directoryPeople)
      .where(thesePeople(workspaceId, ids))
      .returning({ id: directoryPeople.id, slug: directoryPeople.slug })
    const gone = deleted.map((row) => row.id)
    await deleteCategoryRowsFor(workspaceId, PERSON_CONTENT_TYPE, gone, tx)
    await forgetAddressesOf(
      tx,
      workspaceId,
      "person",
      deleted.map((row) => row.slug)
    )
    return gone
  })
  if (done.length) clearPublicDirectoryCache(workspaceId)
  const went = new Set(done)
  return { done, kept: ids.filter((id) => !went.has(id)) }
}
