import { and, eq, inArray, ne, notInArray, sql, type SQL } from "drizzle-orm"

import { cleanCustomValues, customSectionsForDisplay, sectionsForRoles, type CustomSection, type CustomSectionView } from "@/lib/directory/custom-fields"
import { buildUrlHref, menuLinkHref, socialLinkHref } from "@/lib/directory/contact-links"
import {
  countedFieldFilters,
  fieldFilterBoxes,
  fieldFilterConditions,
  fieldFilterToken,
  readDirectoryFieldFilters,
  type DirectoryFieldFilter,
} from "@/lib/directory/field-filters"
import { cleanListingHours, type ListingHours } from "@/lib/directory/listing-details"
import { listingShareImageVersion } from "@/lib/directory/listing-share-image"
import { parseDirectoryNearPoint, type DirectoryNearPoint } from "@/lib/directory/public-search"
import {
  PEOPLE_GROUP_SIZE,
  PEOPLE_MAP_LIMIT,
  PEOPLE_PAGE_SIZE,
  peopleShowGroups,
  peopleSortOf,
  type PeoplePageSearch,
} from "@/lib/directory-people/people-page"
import type { PublicPersonCard } from "@/lib/directory-people/person-card"
import {
  LEFT_REASON_PAGE_WORDS,
  personFullName,
  personName,
  type LeftReason,
  type MainButton,
  type PersonCardStyle,
  type PhotoFocus,
} from "@/lib/directory-people/person-fields"
import type { WrittenPageNode } from "@/lib/pages/written-page-body"
import { readPageVisibility } from "@/server/content/pages"
import { db, type CustomShellDb } from "@/server/db"
import { listCustomSections } from "@/server/directory/custom-sections"
import { personIsFeatured } from "@/server/directory/featured"
import type { PublicSite, VisitorSite } from "@/server/directory/public"
import { cachedPublicDirectoryRead } from "@/server/directory/public-cache"
import { categories, directoryListings, LISTING_CONTENT_TYPE } from "@/server/directory/schema"
import { directoryMapDisplayKey, directorySettingsFor } from "@/server/directory/settings"
import { listedPeopleOnSite, peoplePagesOnSite } from "@/server/directory-people/access"
import {
  isNewPerson,
  newPeopleSince,
  peopleAtEachListing,
  peopleCards,
  peopleCardsByIds,
  publicRoles,
  visiblePlacesOf,
  type PublicRole,
} from "@/server/directory-people/cards"
import { BY_NAME, readPeople, siteNeighbourhoods, type SitePerson } from "@/server/directory-people/people"
import {
  countPeople,
  peopleMatching,
  pickPeople,
  picksOf,
  withFieldRoles,
  type PeopleFilters,
  type PeopleView,
} from "@/server/directory-people/public-filters"
import { directoryPeople, PERSON_CONTENT_TYPE } from "@/server/directory-people/schema"
import { readPeopleSettings } from "@/server/directory-people/settings"
import { personViewTotals } from "@/server/directory-people/views"

/**
 * The People page, a role's page and a person's page (task people/01, Parts 8
 * and 24 to 35). Every read takes the site from the visited address, and a
 * `PeopleView` its caller got from `peopleViewFor`, which is the one rule on
 * who may see people.
 *
 * A draft has no page and is in no list. Somebody off the lists has a page
 * that says so, with no phone and no main button. A private email is on
 * nothing here.
 */

// ---------------------------------------------------------------------------
// The list
// ---------------------------------------------------------------------------

/** A role as the page's heading and links need it. */
export type PublicRoleLink = Pick<PublicRole, "name" | "pluralName" | "slug" | "intro">

export type PeopleGroup = {
  /** Null for "More people", who have no role. */
  role: PublicRoleLink | null
  cardStyle: PersonCardStyle
  people: PublicPersonCard[]
  /** Everybody the role's page lists, holders of it as a second role included. */
  total: number
}

/** One of the panel's choices, with how many people it would show under everything else picked. */
export type PeopleChoice = { slug: string; name: string; count: number }

export type PeopleFilterChoices = { roles: PeopleChoice[]; areas: PeopleChoice[]; fields: DirectoryFieldFilter[] }

export type PeoplePin = {
  id: string
  title: string
  latitude: number
  longitude: number
  people: PublicPersonCard[]
}

export type PeopleMap = {
  apiKey: string
  pins: PeoplePin[]
  /** People drawn, people with a place in all, and people with none. */
  shown: number
  total: number
  unplaced: number
}

export type PublicPeoplePage = {
  site: PublicSite
  /** The role whose page this is, or that the address picked. */
  role: PublicRoleLink | null
  /** Everybody on the lists who holds that role, whatever else is picked. */
  roleTotal: number
  /** Set while the page shows its headings. Null once it is one list. */
  groups: PeopleGroup[] | null
  people: PublicPersonCard[]
  total: number
  page: number
  pageSize: number
  cardStyle: PersonCardStyle
  choices: PeopleFilterChoices
  /** The category the address holds, for the chip with an ×. */
  category: { slug: string; name: string } | null
  /** The same for one listing, whose People box linked here. */
  listing: { slug: string; name: string } | null
  mapAvailable: boolean
  map: PeopleMap | null
}

/** One heading per role with its first people, from one read (Part 24). Somebody shows under their main role only. */
async function readGroups(site: VisitorSite, roles: PublicRole[], view: PeopleView, database: CustomShellDb, at: Date) {
  const totals = personViewTotals(site.id, 30, database)
  const mainRole = sql<string | null>`(
    select held.role_id from directory_person_roles held
    where held.person_id = "directory_people"."id" order by held.position, held.role_id limit 1
  )`
  const ranked = database
    .select({
      id: directoryPeople.id,
      roleId: mainRole.as("main_role_id"),
      place: sql<number>`row_number() over (
        partition by ${mainRole}
        order by ${sql.join([sql`${personIsFeatured} desc`, sql`coalesce(${totals.views}, 0) desc`, ...BY_NAME, sql`${directoryPeople.id}`], sql`, `)}
      )`.as("place"),
      inGroup: sql<number>`count(*) over (partition by ${mainRole})::int`.as("in_group"),
    })
    .from(directoryPeople)
    .leftJoin(totals, eq(totals.slug, directoryPeople.slug))
    .where(listedPeopleOnSite(site.id))
    .as("ranked")
  const rows = await database
    .select({ id: ranked.id, roleId: ranked.roleId, inGroup: ranked.inGroup })
    .from(ranked)
    // Nobody without a role has another page to be found on, so more of them show here.
    .where(sql`${ranked.place} <= case when ${ranked.roleId} is null then ${PEOPLE_PAGE_SIZE}::int else ${PEOPLE_GROUP_SIZE}::int end`)
    .orderBy(ranked.roleId, ranked.place)
  if (new Set(rows.map((row) => row.roleId)).size < 2) return null
  const cards = await peopleCards(site.id, await picksOf(listedPeopleOnSite(site.id)!, rows.map((row) => row.id), database), view, database, at)
  const card = new Map(cards.map((each) => [each.id, each]))
  const of = (roleId: string | null) => rows.filter((row) => row.roleId === roleId)
  const drawn = (roleId: string | null) => of(roleId).flatMap((row) => card.get(row.id) ?? [])
  const groups: PeopleGroup[] = roles
    .filter((role) => of(role.id).length)
    .map((role) => ({ role: linkOf(role), cardStyle: role.cardStyle, people: drawn(role.id), total: role.people }))
  const rest = drawn(null)
  // "More people" are squares, whatever the site picked: no role says how to draw them.
  if (rest.length) groups.push({ role: null, cardStyle: "square", people: rest, total: of(null)[0]!.inGroup })
  return groups
}

const linkOf = ({ name, pluralName, slug, intro }: PublicRole): PublicRoleLink => ({ name, pluralName, slug, intro })

/** How many people each role would show under the other filters. */
async function countedRoles(roles: PublicRole[], where: SQL, database: CustomShellDb): Promise<PeopleChoice[]> {
  const result = await database.execute(sql`
    select held.role_id as "id", count(*)::int as "count"
    from directory_people join directory_person_roles held on held.person_id = "directory_people"."id"
    where ${where} group by held.role_id`)
  const counts = new Map((result.rows as { id: string; count: number }[]).map((row) => [row.id, row.count]))
  return roles.map((role) => ({ slug: role.slug, name: role.pluralName, count: counts.get(role.id) ?? 0 }))
}

/** The same for neighbourhoods: the ones people serve, and the ones their published listings are in, each person once. */
async function countedAreas(
  areas: { id: string; name: string; slug: string }[],
  where: SQL,
  view: PeopleView,
  database: CustomShellDb
): Promise<PeopleChoice[]> {
  if (!areas.length) return []
  const known = sql`(${sql.join(areas.map((area) => sql`${area.id}`), sql`, `)})`
  const through = view.directoryOpen
    ? sql`union
        select filed.category_id, "directory_people"."id"
        from directory_people
        join directory_person_places spot on spot.person_id = "directory_people"."id"
        join directory_listings place on place.id = spot.listing_id and place.status = 'published'
        join category_relationships filed on filed.content_id = place.id and filed.content_type = ${LISTING_CONTENT_TYPE}
        where ${where} and filed.category_id in ${known}`
    : sql``
  const result = await database.execute(sql`
    select area_id as "id", count(*)::int as "count" from (
      select served.category_id as area_id, "directory_people"."id" as person_id
      from directory_people
      join category_relationships served
        on served.content_id = "directory_people"."id" and served.content_type = ${PERSON_CONTENT_TYPE}
      where ${where} and served.category_id in ${known}
      ${through}
    ) found group by area_id`)
  const counts = new Map((result.rows as { id: string; count: number }[]).map((row) => [row.id, row.count]))
  return areas.map((area) => ({ slug: area.slug, name: area.name, count: counts.get(area.id) ?? 0 }))
}

/**
 * The site's own fields with their counts. A field's own boxes are counted
 * without that field, so ticking one answer never empties the number beside
 * another. Only somebody holding one of a field's roles counts for it.
 */
async function countedFields(
  siteId: string,
  sections: CustomSection[],
  filters: PeopleFilters,
  ticked: readonly string[],
  view: PeopleView,
  database: CustomShellDb
): Promise<DirectoryFieldFilter[]> {
  const fields = fieldFilterBoxes(sections)
  if (!fields.length) return []
  const conditions = filters.fieldConditions ?? []
  const isOwn = (field: (typeof fields)[number], condition: (typeof conditions)[number]) =>
    condition.section === field.section && condition.key === field.key
  const free = fields.filter((field) => !conditions.some((condition) => isOwn(field, condition)))
  const batches = [free, ...fields.filter((field) => !free.includes(field)).map((field) => [field])].filter((batch) => batch.length)
  const rolesOf = (field: (typeof fields)[number]) =>
    sections.find((section) => section.slug === field.section)?.fields.find((each) => each.key === field.key)?.roles
  const counts = new Map<string, number>()
  await Promise.all(
    batches.map(async (batch) => {
      const where = peopleMatching(
        siteId,
        { ...filters, fieldConditions: conditions.filter((condition) => !batch.some((field) => isOwn(field, condition))) },
        view
      )
      const result = await database.execute(sql`
        select
          wanted.section as "section",
          wanted.key as "key",
          jsonb_typeof("directory_people"."custom_values" -> wanted.section -> wanted.key) as "kind",
          "directory_people"."custom_values" -> wanted.section ->> wanted.key as "answer",
          count(*)::int as "count"
        from directory_people
        cross join (values ${sql.join(
          batch.map((field) => sql`(${field.section}::text, ${field.key}::text, ${rolesOf(field)?.join(",") ?? null}::text)`),
          sql`, `
        )}) as wanted(section, key, roles)
        where ${where}
          and "directory_people"."custom_values" -> wanted.section ->> wanted.key is not null
          and (wanted.roles is null or exists (
            select 1 from directory_person_roles held
            where held.person_id = "directory_people"."id" and held.role_id = any(string_to_array(wanted.roles, ','))
          ))
        group by 1, 2, 3, 4`)
      for (const row of result.rows as { section: string; key: string; kind: string; answer: string; count: number }[]) {
        if (row.kind === "boolean" && row.answer === "true") counts.set(fieldFilterToken(row.section, row.key), row.count)
        else if (row.kind === "string") counts.set(fieldFilterToken(row.section, row.key, row.answer), row.count)
      }
    })
  )
  return countedFieldFilters(fields, (token) => counts.get(token) ?? 0, ticked)
}

async function categoryBySlug(siteId: string, slug: string, database: CustomShellDb) {
  const [row] = await database
    .select({ id: categories.id, slug: categories.slug, name: categories.name })
    .from(categories)
    .where(and(eq(categories.workspaceId, siteId), eq(categories.slug, slug)))
    .limit(1)
  return row ?? null
}

/** The listing whose people are asked for, by its address part. Only one visitors can open. */
async function listingBySlug(siteId: string, slug: string, database: CustomShellDb) {
  const [row] = await database
    .select({ id: directoryListings.id, slug: directoryListings.slug, title: directoryListings.title })
    .from(directoryListings)
    .where(and(eq(directoryListings.workspaceId, siteId), eq(directoryListings.slug, slug), eq(directoryListings.status, "published")))
    .limit(1)
  return row ?? null
}

/** One pin per place, with everybody there behind it (Part 27). */
async function mapPins(siteId: string, ids: string[], cards: PublicPersonCard[], view: PeopleView, database: CustomShellDb): Promise<PeoplePin[]> {
  if (!ids.length) return []
  const people = await readPeople(and(listedPeopleOnSite(siteId), inArray(directoryPeople.id, ids)), database)
  const places = new Map(people.map((person) => [person.id, visiblePlacesOf(person, view)]))
  const pins = new Map<string, PeoplePin>()
  for (const card of cards) {
    for (const place of places.get(card.id) ?? []) {
      if (place.latitude === null || place.longitude === null) continue
      const key = place.listingId ?? `${place.latitude},${place.longitude}`
      const pin = pins.get(key) ?? { id: key, title: place.name, latitude: place.latitude, longitude: place.longitude, people: [] }
      if (!pin.people.some((person) => person.id === card.id)) pin.people.push(card)
      pins.set(key, pin)
    }
  }
  return [...pins.values()]
}

async function readPeoplePageUncached(
  site: VisitorSite,
  search: PeoplePageSearch,
  rolePage: string | null,
  view: PeopleView,
  database: CustomShellDb,
  at: Date
) {
  const [roles, areas, sections, settings, peopleSettings, category, listing] = await Promise.all([
    publicRoles(site.id, database),
    siteNeighbourhoods(site.id, database),
    listCustomSections(site.id, database, "person"),
    directorySettingsFor(site.id, database),
    readPeopleSettings(site.id, database),
    search.category ? categoryBySlug(site.id, search.category, database) : null,
    search.at && view.directoryOpen ? listingBySlug(site.id, search.at, database) : null,
  ])
  const role = roles.find((each) => each.slug === (rolePage ?? search.role)) ?? null
  if (rolePage && !role) return null
  // A stale link still shows people: a role or an area the site no longer has is dropped, never an error.
  const area = areas.find((each) => each.slug === search.area) ?? null
  const near = parseDirectoryNearPoint(search.near) ?? undefined
  const ticked = readDirectoryFieldFilters(search.filter)
  // The panel offers the picked role's fields, or with none picked the ones for every role.
  const offered = sectionsForRoles(sections, role ? [role.id] : [])
  const filters: PeopleFilters = {
    q: search.q,
    roleId: role?.id,
    areaId: area?.id,
    categoryId: category?.id,
    listingId: listing?.id,
    fieldConditions: withFieldRoles(offered, fieldFilterConditions(offered, ticked)),
  }
  const matching = (patch: Partial<PeopleFilters>) => peopleMatching(site.id, { ...filters, ...patch }, view)
  const where = matching({})
  const mapAvailable = settings.mapEnabled && settings.hasMapKey
  const onMap = search.view === "map" && mapAvailable
  const page = search.page ?? 1
  const order = peopleSortOf(search) ?? "name"

  const [total, placed, roleChoices, areaChoices, fields, groups] = await Promise.all([
    countPeople(where, database),
    onMap ? countPeople(matching({ onMap: true }), database) : 0,
    rolePage ? [] : countedRoles(roles, matching({ roleId: undefined, fieldConditions: [] }), database),
    countedAreas(areas, matching({ areaId: undefined }), view, database),
    countedFields(site.id, offered, filters, ticked, view, database),
    !rolePage && peopleShowGroups(search) ? readGroups(site, roles, view, database, at) : null,
  ])
  const picks = groups
    ? []
    : await pickPeople(
        site.id,
        onMap ? matching({ onMap: true }) : where,
        {
          order,
          near,
          view,
          limit: onMap ? PEOPLE_MAP_LIMIT : PEOPLE_PAGE_SIZE,
          offset: onMap ? 0 : (page - 1) * PEOPLE_PAGE_SIZE,
        },
        database
      )
  const cards = await peopleCards(site.id, picks, view, database, at)
  const inUse = roles.filter((each) => each.people > 0)
  const styledBy = role ?? (inUse.length === 1 ? inUse[0] : null)
  return {
    role: role ? linkOf(role) : null,
    roleTotal: role?.people ?? 0,
    groups,
    people: onMap ? [] : cards,
    total,
    page,
    cardStyle: styledBy?.cardStyle ?? peopleSettings.cardStyle,
    choices: {
      roles: roleChoices.filter((each) => each.count > 0 || each.slug === role?.slug),
      areas: areaChoices.filter((each) => each.count > 0 || each.slug === area?.slug),
      fields,
    },
    category: category ? { slug: category.slug, name: category.name } : null,
    listing: listing ? { slug: listing.slug, name: listing.title } : null,
    mapAvailable,
    map: onMap
      ? { pins: await mapPins(site.id, picks.map((pick) => pick.id), cards, view, database), shown: picks.length, total: placed, unplaced: total - placed }
      : null,
  }
}

/**
 * The People page, or a role's page when `rolePage` names one. Null when the
 * site has no such role. `search` is read with the route's own rule first.
 */
export async function readPeoplePage(
  site: VisitorSite,
  search: PeoplePageSearch,
  view: PeopleView,
  rolePage: string | null = null,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<PublicPeoplePage | null> {
  const found = await cachedPublicDirectoryRead(site.id, "people", { ...search, ...view, rolePage }, () =>
    readPeoplePageUncached(site, search, rolePage, view, database, at)
  )
  if (!found) return null
  // Read after the cache, as every key handed to a browser is.
  const apiKey = found.map ? await directoryMapDisplayKey(site.id, database) : null
  return {
    ...found,
    site: { name: site.name, url: site.url },
    pageSize: PEOPLE_PAGE_SIZE,
    map: found.map && apiKey ? { apiKey, ...found.map } : null,
  }
}

// ---------------------------------------------------------------------------
// One person
// ---------------------------------------------------------------------------

/** One place on a person's page (Part 29). A closed one is only its name. */
export type PublicPlace = {
  id: string
  name: string
  /** The listing's address part, or null for a typed place. */
  slug: string | null
  closed: boolean
  address: string
  latitude: number | null
  longitude: number | null
  /** The place's own hours, never the person's. Null when it has none. */
  hours: ListingHours | null
}

export type PublicPerson = {
  id: string
  slug: string
  name: string
  /** "Anna Lee", for headings and the browser tab. */
  shortName: string
  firstName: string
  lastName: string
  /** Only the ones an admin chose to show. */
  otherNames: string[]
  tagline: string
  body: WrittenPageNode
  photo: string
  photoFocus: PhotoFocus
  gallery: string[]
  roles: { name: string; pluralName: string; slug: string; color: PublicRole["color"] }[]
  /** Empty once they are off the lists. */
  phone: string
  phoneHref: string
  website: string
  socialLinks: { label: string; href: string }[]
  mainButton: { kind: Exclude<MainButton, "none">; href: string } | null
  sections: CustomSectionView[]
  places: PublicPlace[]
  /** The neighbourhoods they serve. */
  areas: { name: string; slug: string }[]
  isNew: boolean
  featured: boolean
  confirmed: boolean
  /** Why they are off the lists, in the page's words, or null. */
  left: { reason: LeftReason; words: string } | null
}

export type PublicPersonPage = {
  site: PublicSite
  person: PublicPerson
  /** Everybody else at each of their listings, up to six of them (Part 34). */
  alsoAt: { place: string; people: PublicPersonCard[] }[]
  /** Up to four with the same main role (Part 35). */
  similar: PublicPersonCard[]
  similarStyle: PersonCardStyle
  /** The zone the places' hours are in. */
  timeZone: string
  mapKey: string | null
  shareImageVersion: string
  updatedAt: Date
  createdAt: Date
}

const ALSO_AT_COUNT = 6
const SIMILAR_COUNT = 4

/** The main button, only when it leads somewhere (Part 30). */
function mainButtonOf(person: SitePerson, phoneHref: string, website: string): PublicPerson["mainButton"] {
  const href = { none: "", book: buildUrlHref(person.bookUrl), call: phoneHref, website }[person.mainButton]
  return person.mainButton !== "none" && href ? { kind: person.mainButton, href } : null
}

async function readSimilar(site: VisitorSite, person: SitePerson, except: string[], view: PeopleView, database: CustomShellDb, at: Date) {
  const [main] = person.roles
  if (!main) return []
  const spot = visiblePlacesOf(person, view).find((place) => place.latitude !== null && place.longitude !== null)
  const near: DirectoryNearPoint | undefined = spot ? { latitude: spot.latitude!, longitude: spot.longitude! } : undefined
  const where = and(
    peopleMatching(site.id, {}, view),
    sql`(select held.role_id from directory_person_roles held where held.person_id = "directory_people"."id" order by held.position, held.role_id limit 1) = ${main.id}`,
    ne(directoryPeople.id, person.id),
    except.length ? notInArray(directoryPeople.id, except) : undefined
  )!
  const picks = await pickPeople(
    site.id,
    where,
    // Its order is "like this one", so a paid spot buys nothing here.
    { order: near ? "nearest" : "popular", near, view, featuredFirst: false, limit: SIMILAR_COUNT },
    database
  )
  return peopleCards(site.id, picks.map((pick) => ({ ...pick, distanceKm: null })), view, database, at)
}

/** Changes with everything the drawn share picture shows, a renamed role or place included. */
export function personShareVersion(site: VisitorSite, person: SitePerson, view: PeopleView): string {
  const [main] = person.roles
  return listingShareImageVersion({
    title: personFullName(person),
    kicker: [main?.name, main?.color, visiblePlacesOf(person, view)[0]?.name].filter(Boolean).join(" "),
    siteName: site.name,
    accentColor: site.accentColor ?? "",
    updatedAt: person.updatedAt,
  })
}

async function readPersonUncached(site: VisitorSite, person: SitePerson, view: PeopleView, database: CustomShellDb, at: Date) {
  // Closed listings keep their name on the page. Drafts, and every listing while the Directory page is closed, are left out.
  const shown = person.places.filter(
    (place) => place.listingId === null || (view.directoryOpen && place.listingStatus !== null && place.listingStatus !== "draft")
  )
  const linked = shown.flatMap((place) => (place.listingId && place.listingStatus === "published" ? [place.listingId] : []))
  const [settings, sections, hours, newSince, [pick], atPlaces] = await Promise.all([
    directorySettingsFor(site.id, database),
    listCustomSections(site.id, database, "person"),
    linked.length
      ? database.select({ id: directoryListings.id, hours: directoryListings.hours }).from(directoryListings).where(inArray(directoryListings.id, linked))
      : [],
    newPeopleSince(site.id, database, at),
    picksOf(peoplePagesOnSite(site.id)!, [person.id], database),
    peopleAtEachListing(site.id, linked, { limit: ALSO_AT_COUNT, exceptId: person.id }, database),
  ])
  const hoursOf = new Map(hours.map((row) => [row.id, cleanListingHours(row.hours)]))
  const others = [...new Set([...atPlaces.values()].flatMap((place) => place.ids))]
  const [cards, similar, mapKey] = await Promise.all([
    peopleCardsByIds(site.id, others, view, database, at),
    readSimilar(site, person, others, view, database, at),
    settings.mapEnabled && settings.hasMapKey ? directoryMapDisplayKey(site.id, database) : null,
  ])
  const card = new Map(cards.map((each) => [each.id, each]))
  const gone = person.status === "left"
  const reason = person.leftReason ?? "none"
  const phoneHref = gone ? "" : menuLinkHref({ id: "phone", type: "phone", label: "", value: person.phone })
  const website = buildUrlHref(person.website)
  const theirs = sectionsForRoles(sections, person.roles.map((role) => role.id))
  const main = person.roles[0]
  const shownPerson: PublicPerson = {
    id: person.id,
    slug: person.slug,
    name: personFullName(person),
    shortName: personName(person),
    firstName: person.firstName,
    lastName: person.lastName,
    otherNames: person.otherNames.filter((other) => other.shown).map((other) => other.name),
    tagline: person.tagline,
    body: person.body,
    photo: person.photo,
    photoFocus: person.photoFocus,
    gallery: person.gallery,
    roles: person.roles.map(({ name, pluralName, slug, color }) => ({ name, pluralName, slug, color })),
    phone: phoneHref ? person.phone : "",
    phoneHref,
    website,
    socialLinks: person.socialLinks.flatMap((link) => {
      const href = socialLinkHref(link)
      return href ? [{ label: link.platform.trim() || "Profile", href }] : []
    }),
    mainButton: gone ? null : mainButtonOf(person, phoneHref, website),
    sections: customSectionsForDisplay(theirs, cleanCustomValues(theirs, person.customValues)),
    places: shown.map((place) => {
      const closed = place.listingStatus === "closed"
      const week = place.listingId ? hoursOf.get(place.listingId) : undefined
      return {
        id: place.id,
        name: place.name,
        slug: place.listingSlug,
        closed,
        address: closed ? "" : place.address,
        latitude: closed ? null : place.latitude,
        longitude: closed ? null : place.longitude,
        // Hours under somebody who has left would read as when to find them.
        hours: !gone && week && Object.values(week).some(Boolean) ? week : null,
      }
    }),
    areas: person.areas.map(({ name, slug }) => ({ name, slug })),
    isNew: !gone && isNewPerson(person, newSince),
    featured: !gone && Boolean(pick?.featured),
    confirmed: Boolean(pick?.confirmed),
    left: gone ? { reason, words: LEFT_REASON_PAGE_WORDS[reason] } : null,
  }
  return {
    person: shownPerson,
    alsoAt: shown.flatMap((place) => {
      const people = (place.listingId ? (atPlaces.get(place.listingId)?.ids ?? []) : []).flatMap((id) => card.get(id) ?? [])
      return people.length ? [{ place: place.name, people }] : []
    }),
    similar,
    similarStyle: main?.cardStyle ?? ("square" as const),
    timeZone: settings.timeZone,
    hasMapKey: Boolean(mapKey),
    shareImageVersion: personShareVersion(site, person, view),
    updatedAt: person.updatedAt,
    createdAt: person.createdAt,
  }
}

/** One person by their address, or null: no such address, a draft, and another site's all answer the same. */
export async function readPublicPerson(
  site: VisitorSite,
  slug: string,
  view: PeopleView,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<PublicPersonPage | null> {
  const found = await cachedPublicDirectoryRead(
    site.id,
    "person",
    { slug, ...view, name: site.name, accent: site.accentColor ?? "" },
    async () => {
      const [person] = await readPeople(and(peoplePagesOnSite(site.id), eq(directoryPeople.slug, slug)), database, { limit: 1 })
      return person ? readPersonUncached(site, person, view, database, at) : null
    }
  )
  if (!found) return null
  const { hasMapKey, ...page } = found
  return {
    ...page,
    site: { name: site.name, url: site.url },
    mapKey: hasMapKey ? await directoryMapDisplayKey(site.id, database) : null,
  }
}

/**
 * A draft as visitors would see it, for the admin's own look before
 * publishing (Part 15). Never from the shared cache, and never put in it.
 */
export async function previewPerson(
  site: VisitorSite,
  id: string,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<PublicPersonPage | null> {
  const [person] = await readPeople(and(eq(directoryPeople.workspaceId, site.id), eq(directoryPeople.id, id)), database, { limit: 1 })
  if (!person) return null
  // An admin is signed in, so a Directory page kept for members is open to them too.
  const directoryOpen = (await readPageVisibility(site.id, "/directory", database)) !== "off"
  const { hasMapKey, ...page } = await readPersonUncached(site, person, { directoryOpen }, database, at)
  return {
    ...page,
    site: { name: site.name, url: site.url },
    mapKey: hasMapKey ? await directoryMapDisplayKey(site.id, database) : null,
  }
}
