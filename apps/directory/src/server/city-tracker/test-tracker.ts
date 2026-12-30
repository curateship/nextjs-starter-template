import type { TrackerDetails } from "@/lib/city-tracker/tracker-fields"
import { uuid } from "@/server/auth/security"
import { createTrackerKind } from "@/server/city-tracker/kinds"
import { emptyTrackerDetails, writeNewTrackerPlace } from "@/server/city-tracker/places"
import type { StandingChange } from "@/server/city-tracker/steps"
import { createListing, updateListing } from "@/server/directory/listings"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { createTestDatabase, insertUser, insertWorkspace, type TestDatabase } from "@/server/test-support"

/** Two sites, each with a kind and a listing, for the City tracker tests. Nothing may cross from one to the other. */

/** Noon in Toronto. */
export const AT = new Date("2026-12-30T17:00:00Z")
export const DAY_MS = 24 * 60 * 60 * 1000
export const daysLater = (days: number, from: Date = AT) => new Date(from.getTime() + days * DAY_MS)

export type TrackerWorld = Awaited<ReturnType<typeof trackerWorld>>

export async function publishedListing(database: TestDatabase, workspaceId: string, title: string) {
  const { id } = await createListing(workspaceId, { title }, database)
  const contactLinks = { address: `${title}, Toronto`, menuLinks: [], socialLinks: [] }
  return updateListing(workspaceId, id, { status: "published", contactLinks }, database)
}

/** One database per test file. Every test gets two new sites in it. */
let shared: ReturnType<typeof createTestDatabase> | null = null

export async function closeTrackerWorld() {
  const open = shared
  shared = null
  if (open) await (await open).client.close()
}

export async function trackerWorld() {
  resetPublicDirectoryCacheForTests()
  shared ??= createTestDatabase()
  const { db: database } = await shared
  const a = await insertWorkspace(database, { name: "Alpha" })
  const b = await insertWorkspace(database, { name: "Beta" })
  const admin = await insertUser(database, { email: `admin-${uuid()}@alpha.test` })
  const kind = async (site: string, name: string) => (await createTrackerKind(site, { name, icon: "fork", color: "blue" }, database)).id
  return {
    database,
    alpha: a.id,
    beta: b.id,
    admin,
    restaurant: await kind(a.id, "Restaurant"),
    shop: await kind(a.id, "Shop"),
    betaRestaurant: await kind(b.id, "Restaurant"),
    bistro: await publishedListing(database, a.id, "Harbour Bistro"),
    betaPlace: await publishedListing(database, b.id, "Beta Clinic"),
  }
}

/** A place written straight in, on the site unless told otherwise. */
export async function addPlace(
  world: TrackerWorld,
  name: string,
  options: Partial<TrackerDetails> & {
    site?: string
    kindId?: string | null
    standing?: StandingChange
    listingId?: string
    published?: boolean
    at?: Date
  } = {}
) {
  const { site = world.alpha, kindId, standing = { status: "soon" }, listingId, published = true, at = AT, ...details } = options
  return world.database.transaction((tx) =>
    writeNewTrackerPlace(
      tx,
      site,
      { ...emptyTrackerDetails(), name, address: `${name}, Toronto`, ...details },
      {
        kindId: kindId === undefined ? (site === world.beta ? world.betaRestaurant : world.restaurant) : kindId,
        standing,
        listingId,
        published,
        userId: null,
      },
      at
    )
  )
}
