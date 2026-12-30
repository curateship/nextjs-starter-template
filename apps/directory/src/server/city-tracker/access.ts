import { and, eq, inArray } from "drizzle-orm"

import { cityTrackerPlaces } from "@/server/city-tracker/schema"
import { readPageVisibility } from "@/server/content/pages"
import { db, type CustomShellDb } from "@/server/db"
import { peopleAccessFor } from "@/server/directory-people/access"

/**
 * **The one rule on who may see City tracker at all** (task city-tracker/01,
 * Part 8). A place shows anywhere on the site only while the City tracker page
 * is open to that visitor: its own page, home page rows, listings, categories,
 * posts, search, the sitemap, the feed, share pictures and saves. Every one of
 * those reads starts from this file.
 */

export type TrackerAccess = "everyone" | "members"

/** `isSignedIn` is only asked while it matters. */
export async function trackerAccessFor(
  siteId: string,
  isSignedIn: () => Promise<boolean>,
  database: CustomShellDb = db
): Promise<TrackerAccess | null> {
  const visibility = await readPageVisibility(siteId, "/city-tracker", database)
  if (visibility === "everyone") return "everyone"
  return visibility === "members" && (await isSignedIn()) ? "members" : null
}

/** What else a place's page may name. While Directory or People is closed to a visitor, nothing from it shows here either. */
export type TrackerView = { directoryOpen: boolean; peopleOpen: boolean }

export async function trackerViewFor(
  siteId: string,
  isSignedIn: () => Promise<boolean>,
  database: CustomShellDb = db
): Promise<TrackerView | null> {
  const [access, directory, people] = await Promise.all([
    trackerAccessFor(siteId, isSignedIn, database),
    readPageVisibility(siteId, "/directory", database),
    peopleAccessFor(siteId, isSignedIn, database),
  ])
  if (!access) return null
  return {
    directoryOpen: directory === "everyone" || (directory === "members" && (await isSignedIn())),
    peopleOpen: people !== null,
  }
}

/** On the site. A draft is nowhere. */
export function placesOnSite(siteId: string) {
  return and(eq(cityTrackerPlaces.workspaceId, siteId), eq(cityTrackerPlaces.state, "published"))
}

/** Which of these addresses open a place's page, for old addresses deciding where to forward. */
export async function placePagesThatExist(
  siteId: string,
  slugs: string[],
  database: CustomShellDb = db
): Promise<string[]> {
  const rows = await database
    .select({ slug: cityTrackerPlaces.slug })
    .from(cityTrackerPlaces)
    .where(and(placesOnSite(siteId), inArray(cityTrackerPlaces.slug, slugs)))
  return rows.map((row) => row.slug)
}
