import { and, asc, desc, eq, ilike, inArray, isNotNull, or, sql } from "drizzle-orm"

import { DIRECTORY_SUGGESTION_MIN_LENGTH, type PersonSuggestion } from "@/lib/directory/public-search"
import type { PublicPersonCard } from "@/lib/directory-people/person-card"
import { cleanOtherNames, personFullName, personName, type PersonCardStyle } from "@/lib/directory-people/person-fields"
import { ROLE_PAGE_LISTED_FROM } from "@/lib/directory-people/person-roles"
import type { LinkedName } from "@/lib/directory-people/name-links"
import { searchSnippet, siteSearchPattern, type SiteSearchResult } from "@/lib/pages/site-search"
import type { SitemapChunkFile, SitemapEntry } from "@/server/app-options"
import { db, type CustomShellDb } from "@/server/db"
import { cachedPublicDirectoryRead } from "@/server/directory/public-cache"
import { numberedSitemapChunk, numberedSitemapFiles, type NumberedSitemapSource } from "@/server/directory/sitemap"
import { listedPeopleOnSite, peopleArePublic, peoplePagesOnSite, publicPeopleView } from "@/server/directory-people/access"
import { peopleAtEachListing, peopleCards, peopleCardsByIds, publicRoles, visiblePlacesOf } from "@/server/directory-people/cards"
import { BY_NAME, matchesPersonName, readPeople, type SitePerson } from "@/server/directory-people/people"
import { countPeople, peopleMatching, pickPeople, type PeopleView } from "@/server/directory-people/public-filters"
import { directoryPeople, directoryPersonPlaces } from "@/server/directory-people/schema"
import { readPeopleSettings } from "@/server/directory-people/settings"

/**
 * Every place people show beyond their own pages (task people/01, Parts 8, 9,
 * 38, 41 and 42): the site's search, the search box, the sitemap, the feed, a
 * listing's box and write-up, and a category's row.
 *
 * Search, the sitemap and the feed are read by nobody signed in, so they hold
 * people only while everyone may see the People page.
 */

/** "Chef, 11:59 Bar": what a line about somebody says when they wrote none. */
function roleAndPlace(person: SitePerson, view: PeopleView): string {
  return [person.roles[0]?.name, visiblePlacesOf(person, view)[0]?.name].filter(Boolean).join(", ")
}

/** Listed people for the site's own search page, a name that matches first. */
export async function peopleSearchResults(
  siteId: string,
  rawQuery: string,
  limit: number,
  database: CustomShellDb = db
): Promise<SiteSearchResult[]> {
  const query = rawQuery.trim()
  const view = query && limit > 0 ? await publicPeopleView(siteId, database) : null
  if (!view) return []
  const rows = await readPeople(
    or(
      peopleMatching(siteId, { q: query }, view),
      and(listedPeopleOnSite(siteId), ilike(directoryPeople.tagline, siteSearchPattern(query)))
    ),
    database,
    { order: [desc(matchesPersonName(query)), ...BY_NAME, asc(directoryPeople.id)], limit }
  )
  return rows.map((person) => ({
    type: person.roles[0]?.name ?? "Person",
    title: personFullName(person),
    snippet: searchSnippet(person.tagline || roleAndPlace(person, view), query),
    path: `/people/${person.slug}`,
  }))
}

/** The people the search box offers as somebody types, by name only, each with their photo and main role. */
export async function readPeopleSuggestions(
  siteId: string,
  rawQuery: string,
  limit: number,
  database: CustomShellDb = db
): Promise<PersonSuggestion[]> {
  const query = rawQuery.trim()
  if (query.length < DIRECTORY_SUGGESTION_MIN_LENGTH) return []
  const rows = await readPeople(and(listedPeopleOnSite(siteId), matchesPersonName(query)), database, {
    order: [...BY_NAME, asc(directoryPeople.id)],
    limit,
  })
  return rows.map((person) => ({
    title: personFullName(person),
    slug: person.slug,
    role: person.roles[0]?.name ?? "",
    face: {
      firstName: person.firstName,
      lastName: person.lastName,
      photo: person.photo,
      photoFocus: person.photoFocus,
      color: person.roles[0]?.color ?? null,
    },
  }))
}

// ---------------------------------------------------------------------------
// The sitemap and the feed (Part 9)
// ---------------------------------------------------------------------------

/** Somebody off the lists keeps their page, so the sitemap keeps them too, as it does a closed listing. */
async function sitemapSource(siteId: string, database: CustomShellDb) {
  const open = await peopleArePublic(siteId, database)
  const source: NumberedSitemapSource = {
    table: directoryPeople,
    where: open ? peoplePagesOnSite(siteId) : sql`false`,
    order: [directoryPeople.createdAt, directoryPeople.id],
    slug: directoryPeople.slug,
    updatedAt: directoryPeople.updatedAt,
    folder: "/people-sitemaps",
    pagePath: (slug) => `/people/${slug}`,
  }
  return { source, key: { open } }
}

/** The numbered files this site's people come in, for the sitemap index. */
export async function peopleSitemapFiles(siteId: string, database: CustomShellDb = db): Promise<readonly SitemapChunkFile[]> {
  const { source, key } = await sitemapSource(siteId, database)
  return cachedPublicDirectoryRead(siteId, "people-sitemap-files", key, () => numberedSitemapFiles(source, database))
}

/** One numbered file's addresses, or null when that file does not exist. */
export async function peopleSitemapFile(
  siteId: string,
  chunk: number,
  database: CustomShellDb = db
): Promise<readonly SitemapEntry[] | null> {
  const { source, key } = await sitemapSource(siteId, database)
  return cachedPublicDirectoryRead(siteId, "people-sitemap-file", { ...key, chunk }, () => numberedSitemapChunk(source, chunk, database))
}

/** The pages of the roles with enough people for a search engine to be sent to (Part 28). */
export async function peopleRoleSitemapEntries(siteId: string, database: CustomShellDb = db): Promise<SitemapEntry[]> {
  if (!(await peopleArePublic(siteId, database))) return []
  const roles = await publicRoles(siteId, database)
  return roles
    .filter((role) => role.people >= ROLE_PAGE_LISTED_FROM)
    .map((role) => ({ path: `/people/role/${role.slug}`, updatedAt: role.updatedAt }))
}

/** The newest people for the feed, by the day each was first published. */
export async function newestPeopleForFeed(
  siteId: string,
  limit: number,
  database: CustomShellDb = db
): Promise<{ name: string; slug: string; publishedAt: Date; role: string | null; description: string }[]> {
  const view = await publicPeopleView(siteId, database)
  if (!view) return []
  const rows = await readPeople(and(listedPeopleOnSite(siteId), isNotNull(directoryPeople.firstPublishedAt)), database, {
    order: [desc(directoryPeople.firstPublishedAt), asc(directoryPeople.id)],
    limit,
  })
  return rows.map((person) => ({
    name: personFullName(person),
    slug: person.slug,
    publishedAt: person.firstPublishedAt!,
    role: person.roles[0]?.name ?? null,
    description: person.tagline || roleAndPlace(person, view),
  }))
}

// ---------------------------------------------------------------------------
// A listing's page and a category's page (Parts 8, 38 and 42)
// ---------------------------------------------------------------------------

export type PeopleRow = { people: PublicPersonCard[]; total: number }

/** A list of several roles is drawn the way Settings → Directory → People says (Part 20). */
export type StyledPeople = { people: PublicPersonCard[]; style: PersonCardStyle }

/** How many people a listing's box and a category's row show before their link to everybody. */
const PEOPLE_IN_A_BOX = 8

/** The people at one listing, in the order an admin dragged them into. */
export async function peopleAtListing(
  siteId: string,
  listingId: string,
  view: PeopleView,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<PeopleRow> {
  const there = (await peopleAtEachListing(siteId, [listingId], { limit: PEOPLE_IN_A_BOX }, database)).get(listingId)
  return { people: there ? await peopleCardsByIds(siteId, there.ids, view, database, at) : [], total: there?.total ?? 0 }
}

/** Everybody linked to a published listing in a category, and on a neighbourhood's page whoever serves it. Most viewed first. */
export async function peopleInCategory(
  siteId: string,
  categoryId: string,
  view: PeopleView,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<PeopleRow & StyledPeople> {
  const where = peopleMatching(siteId, { categoryId }, view)
  const [picks, total, { cardStyle }] = await Promise.all([
    pickPeople(siteId, where, { order: "popular", view, featuredFirst: false, limit: PEOPLE_IN_A_BOX }, database),
    countPeople(where, database),
    readPeopleSettings(siteId, database),
  ])
  return { people: await peopleCards(siteId, picks, view, database, at), total, style: cardStyle }
}

/** Every listed person at a listing with the names its write-up may call them by (Part 42). */
export async function namesAtListing(siteId: string, listingId: string, database: CustomShellDb = db): Promise<LinkedName[]> {
  const rows = await database
    .select({
      slug: directoryPeople.slug,
      firstName: directoryPeople.firstName,
      lastName: directoryPeople.lastName,
      otherNames: directoryPeople.otherNames,
    })
    .from(directoryPeople)
    .where(
      and(
        listedPeopleOnSite(siteId),
        inArray(
          directoryPeople.id,
          database
            .select({ id: directoryPersonPlaces.personId })
            .from(directoryPersonPlaces)
            .where(eq(directoryPersonPlaces.listingId, listingId))
        )
      )
    )
    .orderBy(...BY_NAME, asc(directoryPeople.id))
  return rows.map((row) => ({
    path: `/people/${row.slug}`,
    names: [...(row.firstName && row.lastName ? [personName(row)] : []), ...cleanOtherNames(row.otherNames).map((other) => other.name)],
  }))
}
