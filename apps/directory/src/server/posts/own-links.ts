import { and, asc, eq, ilike, inArray } from "drizzle-orm"

import { siteSearchPattern } from "@/lib/pages/site-search"
import { ownPageOf, type LinkTarget, type OwnPageKind } from "@/lib/posts/own-links"
import { trackerSearchResults } from "@/server/city-tracker/public-lists"
import { readPageVisibility } from "@/server/content/pages"
import { db, type CustomShellDb } from "@/server/db"
import { addressesThatOpen } from "@/server/directory/old-addresses"
import { directorySearchResults, siteById } from "@/server/directory/public"
import { categories, directoryListings } from "@/server/directory/schema"
import { directorySiteUrl } from "@/server/directory/site-url"
import { peopleArePublic } from "@/server/directory-people/access"
import { readPeopleSuggestions } from "@/server/directory-people/public-lists"
import { eventSearchResults } from "@/server/events/public"
import { festivalSearchResults } from "@/server/events/public-festivals"
import { jobSearchResults } from "@/server/jobs/public"
import { postSearchResults } from "@/server/posts/public"
import { openDealsByName } from "@/server/promotions/public"
import { realEstateSearchResults } from "@/server/real-estate/public-lists"
import { customShellWorkspaces } from "@/server/schema"

/** The page whose switch each kind's own pages follow. */
const PAGE_OF: Record<OwnPageKind, string> = {
  listing: "/directory",
  category: "/directory",
  event: "/events",
  festival: "/festivals",
  post: "/posts",
  series: "/posts",
  "post-kind": "/posts",
  promotion: "/deals",
  job: "/jobs",
  property: "/real-estate",
  person: "/people",
  "person-role": "/people",
  "tracker-place": "/city-tracker",
  "tracker-kind": "/city-tracker",
}

async function readSiteAddress(workspaceId: string, database: CustomShellDb) {
  const [site] = await database
    .select({ subdomain: customShellWorkspaces.subdomain, customDomain: customShellWorkspaces.customDomain })
    .from(customShellWorkspaces)
    .where(eq(customShellWorkspaces.id, workspaceId))
    .limit(1)
  return site ?? null
}

/**
 * Where readers find this site, "https://eatdrinktoronto.com". Never the
 * address an admin works at, which is what a request made from there carries.
 */
export async function readerSiteUrl(workspaceId: string, database: CustomShellDb = db): Promise<string> {
  const site = await readSiteAddress(workspaceId, database)
  return site ? directorySiteUrl(site) : ""
}

/** The addresses this site answers at: its own domain, and its address under the platform. */
async function siteHosts(workspaceId: string, database: CustomShellDb): Promise<string[]> {
  const site = await readSiteAddress(workspaceId, database)
  if (!site) return []
  const under = new URL(directorySiteUrl({ subdomain: site.subdomain, customDomain: null })).host
  return [under, ...(site.customDomain ? [site.customDomain, `www.${site.customDomain}`] : [])]
}

/**
 * The links among these that lead to a page of this site that no longer opens:
 * deleted, taken down, or behind a page that is switched off. An old address
 * that forwards is fine, and links to other websites are never checked. One
 * read per kind of page, however many posts the links came from.
 */
export async function brokenOwnLinks(
  workspaceId: string,
  links: readonly string[],
  database: CustomShellDb = db
): Promise<Set<string>> {
  if (!links.length) return new Set()
  const hosts = await siteHosts(workspaceId, database)
  const byKind = new Map<OwnPageKind, { href: string; slug: string }[]>()
  for (const href of new Set(links)) {
    const page = ownPageOf(href, hosts)
    if (page) byKind.set(page.kind, [...(byKind.get(page.kind) ?? []), { href, slug: page.slug }])
  }
  const broken = new Set<string>()
  await Promise.all(
    [...byKind].map(async ([kind, found]) => {
      const off = (await readPageVisibility(workspaceId, PAGE_OF[kind], database)) === "off"
      const open = off
        ? new Set<string>()
        : await addressesThatOpen(workspaceId, kind, [...new Set(found.map((link) => link.slug))], database)
      for (const link of found) if (!open.has(link.slug)) broken.add(link.href)
    })
  )
  return broken
}

/** How many of each kind the Link box offers. */
const EACH = 4

/**
 * The pages of this site with these words in their name, for the Link box
 * (Part 10). Each kind is asked through the search visitors use, so a draft, a
 * closed page and a page that is switched off are never offered.
 */
export async function searchLinkTargets(
  workspaceId: string,
  rawQuery: string,
  database: CustomShellDb = db
): Promise<LinkTarget[]> {
  const query = rawQuery.trim()
  const site = query ? await siteById(workspaceId, database) : null
  if (!site) return []
  const directoryIsOpen = (await readPageVisibility(workspaceId, "/directory", database)) === "everyone"
  const [people, ...pages] = await Promise.all([
    peopleByName(workspaceId, query, database),
    directoryIsOpen ? directorySearchResults(workspaceId, query, EACH, database) : [],
    eventSearchResults(workspaceId, query, EACH, database),
    festivalSearchResults(workspaceId, query, EACH, database),
    postSearchResults(workspaceId, query, EACH, database),
    openDealsByName(workspaceId, query, EACH, database),
    jobSearchResults(workspaceId, query, EACH, database),
    realEstateSearchResults(workspaceId, query, EACH, database),
    trackerSearchResults(workspaceId, query, EACH, database),
    directoryIsOpen ? categoriesByName(workspaceId, query, database) : [],
  ])
  // The site's search also reads descriptions. Here a page is asked for by name.
  const words = query.toLowerCase()
  const named = pages.flat().filter((page) => page.title.toLowerCase().includes(words))
  // People are matched on every name they go by, which their title doesn't hold.
  return [...named.map(({ type, title, path }) => ({ type, title, path })), ...people]
}

/** Found by any of their names, as the search box on the directory finds them. */
async function peopleByName(workspaceId: string, query: string, database: CustomShellDb): Promise<LinkTarget[]> {
  if (!(await peopleArePublic(workspaceId, database))) return []
  const people = await readPeopleSuggestions(workspaceId, query, EACH, database)
  return people.map((person) => ({ type: person.role || "Person", title: person.title, path: `/people/${person.slug}` }))
}

async function categoriesByName(workspaceId: string, query: string, database: CustomShellDb): Promise<LinkTarget[]> {
  const rows = await database
    .select({ title: categories.name, slug: categories.slug })
    .from(categories)
    .where(and(eq(categories.workspaceId, workspaceId), ilike(categories.name, siteSearchPattern(query))))
    .orderBy(asc(categories.name), asc(categories.id))
    .limit(EACH)
  return rows.map((row) => ({ type: "Category", title: row.title, path: `/directory/category/${row.slug}` }))
}

/** Which of these listings visitors can see on a card: published ones on this site. */
export async function shownListingIds(workspaceId: string, ids: string[], database: CustomShellDb = db) {
  if (!ids.length) return new Set<string>()
  const rows = await database
    .select({ id: directoryListings.id })
    .from(directoryListings)
    .where(
      and(
        eq(directoryListings.workspaceId, workspaceId),
        eq(directoryListings.status, "published"),
        inArray(directoryListings.id, ids)
      )
    )
  return new Set(rows.map((row) => row.id))
}
