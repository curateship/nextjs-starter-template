import { and, eq, inArray } from "drizzle-orm"

import { readPageVisibility } from "@/server/content/pages"
import { db, type CustomShellDb } from "@/server/db"
import { directoryPeople } from "@/server/directory-people/schema"

/**
 * **The one rule on who may see people at all** (task people/01, Part 8). A
 * person shows anywhere on the site only while the People page is open to that
 * visitor: the People box and faces on listings, category pages, event and
 * festival cards, person cards in posts, search, suggestions, the sitemap, the
 * feed, share pictures, home page rows, saves, claims, the suggestion form and
 * the badge. Every one of those reads starts from this file.
 */

export type PeopleAccess = "everyone" | "members"

/**
 * "everyone", "members" for somebody signed in while the page is kept for
 * members, or null. `isSignedIn` is only asked while it matters.
 */
export async function peopleAccessFor(
  siteId: string,
  isSignedIn: () => Promise<boolean>,
  database: CustomShellDb = db
): Promise<PeopleAccess | null> {
  const visibility = await readPageVisibility(siteId, "/people", database)
  if (visibility === "everyone") return "everyone"
  return visibility === "members" && (await isSignedIn()) ? "members" : null
}

/**
 * What this visitor may see of people, or null for nothing at all. While the
 * Directory page is closed to them, no listing is named as a place either.
 */
export async function peopleViewFor(
  siteId: string,
  isSignedIn: () => Promise<boolean>,
  database: CustomShellDb = db
): Promise<{ directoryOpen: boolean } | null> {
  const [access, directory] = await Promise.all([
    peopleAccessFor(siteId, isSignedIn, database),
    readPageVisibility(siteId, "/directory", database),
  ])
  if (!access) return null
  return { directoryOpen: directory === "everyone" || (directory === "members" && (await isSignedIn())) }
}

/** The same for somebody nobody can sign in: site search, the sitemap, the feed and share pictures. */
export const publicPeopleView = (siteId: string, database: CustomShellDb = db) =>
  peopleViewFor(siteId, async () => false, database)

/** Whether people may be shown to somebody nobody can sign in: the sitemap, the feed and share pictures. */
export async function peopleArePublic(siteId: string, database: CustomShellDb = db): Promise<boolean> {
  return (await peopleAccessFor(siteId, async () => false, database)) === "everyone"
}

/** In the site's lists. A draft, and somebody off the lists, is in none. */
export function listedPeopleOnSite(siteId: string) {
  return and(eq(directoryPeople.workspaceId, siteId), eq(directoryPeople.status, "published"))
}

/** With a page that opens: everybody listed, and those off the lists, whose page says why. */
export function peoplePagesOnSite(siteId: string) {
  return and(eq(directoryPeople.workspaceId, siteId), inArray(directoryPeople.status, ["published", "left"]))
}

/** Which of these addresses open a person's page, for old addresses deciding where to forward. */
export async function personPagesThatExist(
  siteId: string,
  slugs: string[],
  database: CustomShellDb = db
): Promise<string[]> {
  const rows = await database
    .select({ slug: directoryPeople.slug })
    .from(directoryPeople)
    .where(and(peoplePagesOnSite(siteId), inArray(directoryPeople.slug, slugs)))
  return rows.map((row) => row.slug)
}
