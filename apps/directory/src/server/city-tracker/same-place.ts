import { and, desc, eq, ne, or, sql } from "drizzle-orm"

import { duplicateAddressKey } from "@/lib/directory/listing-duplicates"
import { duplicateNameKey, duplicateWebsiteKey, namesAreClose } from "@/lib/directory/submission-duplicates"
import { cityTrackerPlaces } from "@/server/city-tracker/schema"
import { onSite } from "@/server/city-tracker/status-now"
import { db, type CustomShellDb } from "@/server/db"
import { directoryListings } from "@/server/directory/schema"

/**
 * Places that look like one the site has (task city-tracker/01, Part 13): the
 * same street address with a close name, or the same website. The same address
 * with another name is what may have been here before (Part 22). It only warns.
 */

export type SamePlace = { id: string; slug: string; name: string; address: string; state: string; matched: "address" | "website" }

const SHOWN = 3

export async function placesLike(
  workspaceId: string,
  typed: { name: string; address: string; website?: string },
  exceptId: string | null,
  database: CustomShellDb = db
): Promise<SamePlace[]> {
  const name = duplicateNameKey(typed.name)
  const address = duplicateAddressKey(typed.address)
  const website = duplicateWebsiteKey(typed.website ?? "")
  const byAddress = address && name ? eq(cityTrackerPlaces.addressKey, address) : undefined
  // The host is enough to narrow the site's places down; the key itself decides below.
  const byWebsite = website ? sql`strpos(lower(${cityTrackerPlaces.website}), ${website.split("/")[0]!}) > 0` : undefined
  if (!byAddress && !byWebsite) return []
  const rows = await database
    .select({
      id: cityTrackerPlaces.id,
      slug: cityTrackerPlaces.slug,
      name: cityTrackerPlaces.name,
      address: cityTrackerPlaces.address,
      addressKey: cityTrackerPlaces.addressKey,
      website: cityTrackerPlaces.website,
      state: cityTrackerPlaces.state,
    })
    .from(cityTrackerPlaces)
    .where(and(onSite(workspaceId), or(byAddress, byWebsite), exceptId ? ne(cityTrackerPlaces.id, exceptId) : undefined))
    .orderBy(desc(cityTrackerPlaces.updatedAt))
  return rows
    .flatMap(({ addressKey, website: held, ...row }): SamePlace[] => {
      if (address && addressKey === address && namesAreClose(name, duplicateNameKey(row.name))) return [{ ...row, matched: "address" }]
      return website && duplicateWebsiteKey(held) === website ? [{ ...row, matched: "website" }] : []
    })
    .slice(0, SHOWN)
}

/** Something at the same street address, newest first, for "Before this". */
export type BeforeSuggestion = { placeId: string | null; listingId: string | null; name: string; address: string }

const SUGGESTED = 5

export async function suggestBefore(
  workspaceId: string,
  place: { id: string; address: string; listingId: string | null },
  database: CustomShellDb = db
): Promise<BeforeSuggestion[]> {
  const key = duplicateAddressKey(place.address)
  if (!key) return []
  // The key's first piece is the street number, which narrows thousands of listings to a few.
  const number = /^\d+/.exec(key)?.[0]
  const listingAddress = sql<string>`coalesce(${directoryListings.contactLinks}->>'address', '')`
  const [places, listings] = await Promise.all([
    database
      .select({
        id: cityTrackerPlaces.id,
        name: cityTrackerPlaces.name,
        address: cityTrackerPlaces.address,
        listingId: cityTrackerPlaces.listingId,
        at: cityTrackerPlaces.createdAt,
      })
      .from(cityTrackerPlaces)
      .where(and(onSite(workspaceId), eq(cityTrackerPlaces.addressKey, key), ne(cityTrackerPlaces.id, place.id))),
    database
      .select({ id: directoryListings.id, name: directoryListings.title, address: listingAddress, at: directoryListings.createdAt })
      .from(directoryListings)
      .where(
        and(
          eq(directoryListings.workspaceId, workspaceId),
          sql`${listingAddress} <> ''`,
          number ? sql`strpos(${listingAddress}, ${number}) > 0` : undefined,
          place.listingId ? ne(directoryListings.id, place.listingId) : undefined
        )
      ),
  ])
  // A listing that has a place of its own is offered once, as the place.
  const taken = new Set(places.map((row) => row.listingId))
  return [
    ...places.map((row) => ({ placeId: row.id, listingId: null, name: row.name, address: row.address, at: row.at })),
    ...listings
      .filter((row) => !taken.has(row.id) && duplicateAddressKey(row.address) === key)
      .map((row) => ({ placeId: null, listingId: row.id, name: row.name, address: row.address, at: row.at })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, SUGGESTED)
    .map(({ at: _at, ...row }) => row)
}
