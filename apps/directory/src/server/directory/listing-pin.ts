import { and, eq, sql } from "drizzle-orm"

import type { ListingCoordinates } from "@/lib/directory/listing-details"
import { db, type CustomShellDb } from "@/server/db"
import { locateAddress } from "@/server/directory/geocode"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { directoryListings } from "@/server/directory/schema"

/** The listing's street address, as it is looked up and remembered. */
export const LISTING_ADDRESS_SQL = sql<string>`left(btrim(coalesce(${directoryListings.contactLinks}->>'address', '')), 300)`

/**
 * Moves a listing's map pin to its street address, after a save (Tyler, 21 Dec
 * 2026: "why not just have it add automatically from site address?").
 *
 * A pin placed by hand has no `locatedFor` and is never moved. An address
 * already looked up is not asked about again, whether Google found it, did not
 * find it, or the pin was then removed by hand. With no key, or no answer from
 * Google, nothing is remembered and the next save tries again.
 *
 * Run after the save has committed, so a slow answer never holds the database.
 * Gives back the new pin, or null when nothing moved.
 */
export async function pinListingFromAddress(
  workspaceId: string,
  id: string,
  database: CustomShellDb = db
): Promise<{ latitude: number | null; longitude: number | null } | null> {
  const thisListing = and(eq(directoryListings.id, id), eq(directoryListings.workspaceId, workspaceId))
  const [row] = await database
    .select({ address: LISTING_ADDRESS_SQL, latitude: directoryListings.latitude, locatedFor: directoryListings.locatedFor })
    .from(directoryListings)
    .where(thisListing)
    .limit(1)
  if (!row) return null
  const placedByHand = row.latitude !== null && row.locatedFor === null
  if (placedByHand || row.address === (row.locatedFor ?? "")) return null

  let pin: ListingCoordinates | null = null
  let locatedFor: string | null = null
  if (row.address) {
    const found = await locateAddress(workspaceId, row.address, database)
    if (found.found) pin = { latitude: found.latitude, longitude: found.longitude }
    if (found.found || found.reason === "not-found") locatedFor = row.address
  }
  // Nothing was there and nothing was learned, so there is nothing to write.
  if (!pin && !locatedFor && row.latitude === null && row.locatedFor === null) return null

  const moved = { latitude: pin?.latitude ?? null, longitude: pin?.longitude ?? null }
  const updated = await database
    .update(directoryListings)
    .set({ ...moved, locatedFor })
    // Somebody may have changed the address or placed the pin while Google was answering.
    .where(
      and(
        thisListing,
        sql`${LISTING_ADDRESS_SQL} = ${row.address}`,
        sql`${directoryListings.latitude} is not distinct from ${row.latitude}::numeric`,
        sql`${directoryListings.locatedFor} is not distinct from ${row.locatedFor}::varchar`
      )
    )
    .returning({ id: directoryListings.id })
  if (!updated.length) return null
  clearPublicDirectoryCache(workspaceId)
  return moved
}
